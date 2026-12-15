import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOlaDirectionsUrl,
  buildRouteWaypoint,
  isGooglePlaceId,
  isValidOlaPlaceId,
  parseOlaAutocompleteResponse,
  parseOlaDirectionsResponse,
  parseOlaPlaceDetailsResponse,
} from './olaMaps';

test('parseOlaAutocompleteResponse extracts predictions, structured text, and coordinates', () => {
  const payload = {
    predictions: [
      {
        description: 'Kempegowda International Airport Bengaluru, Devanahalli, Bengaluru, Karnataka, India',
        place_id: 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1',
        structured_formatting: {
          main_text: 'Kempegowda International Airport Bengaluru',
          secondary_text: 'Devanahalli, Bengaluru, Karnataka, India',
        },
        geometry: {
          location: { lat: 13.1986, lng: 77.7066 },
        },
      },
      {
        description: 'Mysuru Palace, Mysuru, Karnataka',
        place_id: 'ola-platform:abc123456',
      },
    ],
    status: 'ok',
  };

  const results = parseOlaAutocompleteResponse(payload);
  assert.equal(results.length, 2);
  assert.equal(results[0].placeId, 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1');
  assert.equal(results[0].mainText, 'Kempegowda International Airport Bengaluru');
  assert.equal(results[0].secondaryText, 'Devanahalli, Bengaluru, Karnataka, India');
  assert.equal(results[0].lat, 13.1986);
  assert.equal(results[0].lng, 77.7066);
  assert.equal(results[0].provider, 'ola');

  // Fallback main/secondary text splitting when structured_formatting is absent
  assert.equal(results[1].mainText, 'Mysuru Palace');
  assert.equal(results[1].secondaryText, 'Mysuru, Karnataka');
});

test('parseOlaPlaceDetailsResponse extracts formatted address and lat/lng', () => {
  const payload = {
    result: {
      place_id: 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1',
      name: 'Kempegowda International Airport',
      formatted_address: 'KIAL Rd, Devanahalli, Bengaluru, Karnataka 560300',
      geometry: {
        location: { lat: 13.198635, lng: 77.706593 },
      },
    },
    status: 'ok',
  };

  const place = parseOlaPlaceDetailsResponse(payload, 'fallback-id');
  assert.equal(place.placeId, 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1');
  assert.equal(place.mainText, 'Kempegowda International Airport');
  assert.equal(place.address, 'KIAL Rd, Devanahalli, Bengaluru, Karnataka 560300');
  assert.equal(place.lat, 13.198635);
  assert.equal(place.lng, 77.706593);
});

test('buildRouteWaypoint uses lat/lng for Ola Maps selections and never sends Ola IDs as Google placeId', () => {
  assert.equal(isValidOlaPlaceId('ola-platform:e45b16dfc56c38a2944b2fa13e3146d1'), true);
  assert.equal(isValidOlaPlaceId('../etc/passwd'), false);
  assert.equal(isGooglePlaceId('ola-platform:e45b16dfc56c38a2944b2fa13e3146d1'), false);
  assert.equal(isGooglePlaceId('ChIJbU60yXAWrjsR4E9-UejD3_g'), true);

  // With coordinates -> always latLng
  const olaWithCoords = buildRouteWaypoint({
    placeId: 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1',
    address: 'Bengaluru Airport',
    lat: 13.1986,
    lng: 77.7066,
  });
  assert.deepEqual(olaWithCoords, {
    location: { latLng: { latitude: 13.1986, longitude: 77.7066 } },
  });

  // Ola placeId without coordinates -> falls back to address, NEVER invalid Google placeId
  const olaNoCoords = buildRouteWaypoint({
    placeId: 'ola-platform:e45b16dfc56c38a2944b2fa13e3146d1',
    address: 'Bengaluru Airport, Karnataka',
  });
  assert.deepEqual(olaNoCoords, { address: 'Bengaluru Airport, Karnataka' });

  // Genuine Google placeId without coordinates -> Google placeId
  const googleOnly = buildRouteWaypoint({
    placeId: 'ChIJbU60yXAWrjsR4E9-UejD3_g',
    address: 'Bengaluru',
  });
  assert.deepEqual(googleOnly, { placeId: 'ChIJbU60yXAWrjsR4E9-UejD3_g' });
});

test('buildOlaDirectionsUrl & parseOlaDirectionsResponse handle one-way and complete round-trip routes', () => {
  const pickup = { address: 'Indiranagar, Bengaluru', lat: 12.9824, lng: 77.638 };
  const drop = { address: 'Mysuru Palace', lat: 12.3052, lng: 76.6552 };

  const oneWayUrl = new URL(buildOlaDirectionsUrl(pickup, drop, false, 'test-key')!);
  assert.equal(oneWayUrl.searchParams.get('origin'), '12.9824,77.638');
  assert.equal(oneWayUrl.searchParams.get('destination'), '12.3052,76.6552');
  assert.equal(oneWayUrl.searchParams.get('waypoints'), null);

  const roundTripUrl = new URL(buildOlaDirectionsUrl(pickup, drop, true, 'test-key')!);
  assert.equal(roundTripUrl.searchParams.get('origin'), '12.9824,77.638');
  assert.equal(roundTripUrl.searchParams.get('destination'), '12.9824,77.638');
  assert.equal(roundTripUrl.searchParams.get('waypoints'), '12.3052,76.6552');

  const parsed = parseOlaDirectionsResponse(
    {
      status: 'SUCCESS',
      routes: [
        {
          overview_polyline: '_p~iF~ps|U_ulLnnqC',
          legs: [
            { distance: 145200, duration: 10200 },
            { distance: 146800, duration: 10500 },
          ],
        },
      ],
    },
    pickup,
    drop,
    true
  );

  assert.ok(parsed);
  assert.equal(parsed.distanceMeters, 292000);
  assert.equal(parsed.distanceKm, 292);
  assert.equal(parsed.durationSeconds, 20700);
  assert.equal(parsed.durationMinutes, 345);
  assert.equal(parsed.encodedPolyline, '_p~iF~ps|U_ulLnnqC');
  assert.equal(parsed.isCompleteRoundTripRoute, true);
  assert.equal(parsed.source, 'ola_maps_directions');
});

