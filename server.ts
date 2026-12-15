import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_TARIFF_CONFIG,
  calculateInternalFare,
} from './src/engine/pricing.ts';
import {
  buildOlaDirectionsUrl,
  buildRouteWaypoint,
  isGooglePlaceId,
  isValidOlaPlaceId,
  parseOlaAutocompleteResponse,
  parseOlaDirectionsResponse,
  parseOlaPlaceDetailsResponse,
} from './src/utils/olaMaps.ts';
import type {
  CompanySettings,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
  TripType,
} from './src/types/quotation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'quick_service_store.json');
const GMP_SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

interface StoreState {
  tariffs: TariffConfig;
  settings: CompanySettings;
  quotations: QuotationRecord[];
  sequence: number;
}

function createSeedQuotations(tariffs: TariffConfig): QuotationRecord[] {
  const q1Breakdown = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 286.4,
    drivingDurationMinutes: 330, // 5.5h driving -> 7.5h free
    pickupDate: '2026-12-09',
    pickupTime: '06:30',
    dropDate: '2026-12-09',
    dropTime: '17:00', // 10.5h booking -> 3h extra -> ₹450
    tariffs,
  });

  const q2Breakdown = calculateInternalFare({
    vehicleCategory: 'SUV',
    tripType: 'OUTSTATION_ONE_WAY',
    distanceKm: 146.2,
    drivingDurationMinutes: 175,
    pickupDate: '2026-12-10',
    pickupTime: '09:00',
    dropDate: '2026-12-10',
    dropTime: '12:30',
    tariffs,
  });

  const q3Breakdown = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'LOCAL',
    distanceKm: 34.8,
    drivingDurationMinutes: 68,
    pickupDate: '2026-12-08',
    pickupTime: '10:15',
    dropDate: '2026-12-08',
    dropTime: '12:30',
    tariffs,
  });

  return [
    {
      id: 'qs-seed-001',
      quotationNumber: 'QS-202612-001',
      createdAt: '2026-12-06T07:20:00.000Z',
      updatedAt: '2026-12-06T07:20:00.000Z',
      customerName: 'Arvind Subramanian',
      customerMobile: '+91 98451 22410',
      pickup: {
        address: 'Indiranagar, Bengaluru, Karnataka, India',
        mainText: 'Indiranagar, Bengaluru',
        lat: 12.9784,
        lng: 77.6408,
      },
      drop: {
        address: 'Mysuru Palace, Sayyaji Rao Rd, Mysuru, Karnataka, India',
        mainText: 'Mysuru Palace, Mysuru',
        lat: 12.3052,
        lng: 76.6552,
      },
      pickupDate: '2026-12-09',
      pickupTime: '06:30',
      dropDate: '2026-12-09',
      dropTime: '17:00',
      vehicleCategory: 'SEDAN',
      tripType: 'OUTSTATION_ROUND_TRIP',
      route: {
        distanceMeters: 286400,
        distanceKm: 286.4,
        durationSeconds: 19800,
        durationMinutes: 330,
        encodedPolyline: '',
        originLatLng: { lat: 12.9784, lng: 77.6408 },
        destinationLatLng: { lat: 12.3052, lng: 76.6552 },
        isCompleteRoundTripRoute: true,
        tollEstimate: {
          currencyCode: 'INR',
          amount: 340,
          formatted: '₹340',
          available: true,
        },
        source: 'google_routes_api',
      },
      internalBreakdown: q1Breakdown,
      tariffSnapshot: structuredClone(tariffs),
      finalQuotedAmount: q1Breakdown.finalQuotedAmount,
      manualAdjustment: 0,
      notes: 'Executive day trip with return to Indiranagar.',
      status: 'SHARED',
    },
    {
      id: 'qs-seed-002',
      quotationNumber: 'QS-202612-002',
      createdAt: '2026-12-06T08:05:00.000Z',
      updatedAt: '2026-12-06T08:05:00.000Z',
      customerName: 'Meera Deshmukh',
      customerMobile: '+91 99002 78114',
      pickup: {
        address: 'Kempegowda International Airport, Bengaluru, Karnataka, India',
        mainText: 'Bengaluru Airport (BLR)',
        lat: 13.1986,
        lng: 77.7066,
      },
      drop: {
        address: 'Coimbatore Junction, Tamil Nadu, India',
        mainText: 'Coimbatore Junction',
        lat: 10.9974,
        lng: 76.9669,
      },
      pickupDate: '2026-12-10',
      pickupTime: '09:00',
      dropDate: '2026-12-10',
      dropTime: '12:30',
      vehicleCategory: 'SUV',
      tripType: 'OUTSTATION_ONE_WAY',
      route: {
        distanceMeters: 146200,
        distanceKm: 146.2,
        durationSeconds: 10500,
        durationMinutes: 175,
        encodedPolyline: '',
        originLatLng: { lat: 13.1986, lng: 77.7066 },
        destinationLatLng: { lat: 10.9974, lng: 76.9669 },
        isCompleteRoundTripRoute: false,
        tollEstimate: {
          currencyCode: 'INR',
          amount: 215,
          formatted: '₹215',
          available: true,
        },
        source: 'google_routes_api',
      },
      internalBreakdown: q2Breakdown,
      tariffSnapshot: structuredClone(tariffs),
      finalQuotedAmount: q2Breakdown.finalQuotedAmount,
      manualAdjustment: 0,
      notes: 'Family airport transfer with extra luggage.',
      status: 'SAVED',
    },
    {
      id: 'qs-seed-003',
      quotationNumber: 'QS-202612-003',
      createdAt: '2026-12-05T16:40:00.000Z',
      updatedAt: '2026-12-05T16:40:00.000Z',
      customerName: 'Karthik Nair',
      customerMobile: '+91 97410 55890',
      pickup: {
        address: 'Whitefield, Bengaluru, Karnataka, India',
        mainText: 'Whitefield, Bengaluru',
        lat: 12.9698,
        lng: 77.75,
      },
      drop: {
        address: 'Kempegowda International Airport, Bengaluru, Karnataka, India',
        mainText: 'Bengaluru Airport (BLR)',
        lat: 13.1986,
        lng: 77.7066,
      },
      pickupDate: '2026-12-08',
      pickupTime: '10:15',
      dropDate: '2026-12-08',
      dropTime: '12:30',
      vehicleCategory: 'SEDAN',
      tripType: 'LOCAL',
      route: {
        distanceMeters: 34800,
        distanceKm: 34.8,
        durationSeconds: 4080,
        durationMinutes: 68,
        encodedPolyline: '',
        originLatLng: { lat: 12.9698, lng: 77.75 },
        destinationLatLng: { lat: 13.1986, lng: 77.7066 },
        isCompleteRoundTripRoute: false,
        tollEstimate: {
          currencyCode: 'INR',
          amount: 115,
          formatted: '₹115',
          available: true,
        },
        source: 'google_routes_api',
      },
      internalBreakdown: q3Breakdown,
      tariffSnapshot: structuredClone(tariffs),
      finalQuotedAmount: q3Breakdown.finalQuotedAmount,
      manualAdjustment: 0,
      notes: '',
      status: 'SHARED',
    },
  ];
}

function loadStore(): StoreState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as StoreState;
      if (parsed && parsed.tariffs && parsed.settings && Array.isArray(parsed.quotations)) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load persisted store, initializing defaults:', err);
  }

  const initial: StoreState = {
    tariffs: structuredClone(DEFAULT_TARIFF_CONFIG),
    settings: structuredClone(DEFAULT_COMPANY_SETTINGS),
    quotations: createSeedQuotations(DEFAULT_TARIFF_CONFIG),
    sequence: 4,
  };
  saveStore(initial);
  return initial;
}

function saveStore(state: StoreState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist store:', err);
  }
}

function getMapsServerKey(): string {
  return (
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

function getOlaMapsServerKey(): string {
  const direct =
    process.env.OLA_MAPS_API_KEY?.trim() ||
    process.env.VITE_OLA_MAPS_API_KEY?.trim() ||
    process.env['(OLA_MAPS_API_KEY)']?.trim() ||
    process.env['(VITE_OLA_MAPS_API_KEY)']?.trim();
  if (direct) return direct;

  for (const [key, val] of Object.entries(process.env)) {
    const normalized = key.replace(/[^a-zA-Z0-9_]/g, '').toUpperCase();
    if (
      (normalized === 'OLA_MAPS_API_KEY' ||
        normalized === 'VITE_OLA_MAPS_API_KEY' ||
        normalized === 'OLAMAPS_API_KEY' ||
        normalized === 'OLA_API_KEY') &&
      val?.trim()
    ) {
      return val.trim();
    }
  }
  return '';
}

function parseDurationSeconds(durationStr: unknown): number {
  if (typeof durationStr !== 'string') return 0;
  const match = durationStr.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.round(Number(match[1])) : 0;
}

function parseTollInfo(tollInfo: unknown): RouteMetrics['tollEstimate'] {
  if (!tollInfo || typeof tollInfo !== 'object') return null;
  const info = tollInfo as {
    estimatedPrice?: Array<{
      currencyCode?: string;
      units?: string | number;
      nanos?: number;
    }>;
  };
  if (!Array.isArray(info.estimatedPrice) || info.estimatedPrice.length === 0) {
    return null;
  }
  const price = info.estimatedPrice[0];
  const currencyCode = price.currencyCode || 'INR';
  const amount =
    Number(price.units || 0) + Number(price.nanos || 0) / 1_000_000_000;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const symbol = currencyCode === 'INR' ? '₹' : `${currencyCode} `;
  return {
    currencyCode,
    amount: Math.round(amount),
    formatted: `${symbol}${Math.round(amount).toLocaleString('en-IN')}`,
    available: true,
  };
}

function buildWaypointPayload(loc: {
  placeId?: string;
  address?: string;
  lat?: number;
  lng?: number;
}) {
  return buildRouteWaypoint(loc);
}

function generateQuotationNumber(seq: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const padded = String(seq).padStart(3, '0');
  return `QS-${y}${m}-${padded}`;
}

function isNonNegativeNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const store = loadStore();

  // --- Health check ---
  app.get('/api/health', (_req, res) => {
    const hasOlaMapsKey = Boolean(getOlaMapsServerKey());
    res.json({
      ok: true,
      hasMapsKey: Boolean(getMapsServerKey()),
      hasOlaMapsKey,
      locationProvider: hasOlaMapsKey ? 'ola_maps' : 'google_places',
    });
  });

  // --- Location Autocomplete Proxy (Ola Maps primary when OLA_MAPS_API_KEY is set, else Google Places New) ---
  app.post('/api/maps/autocomplete', async (req, res) => {
    const olaKey = getOlaMapsServerKey();
    const googleKey = getMapsServerKey();
    const input = typeof req.body?.input === 'string' ? req.body.input.trim() : '';
    const sessionToken =
      typeof req.body?.sessionToken === 'string'
        ? req.body.sessionToken.slice(0, 128)
        : undefined;

    if (!input || input.length < 2) {
      return res.json({ suggestions: [] });
    }

    // 1. Prefer Ola Maps Places Autocomplete when user configured OLA_MAPS_API_KEY
    if (olaKey) {
      try {
        const olaUrl = new URL('https://api.olamaps.io/places/v1/autocomplete');
        olaUrl.searchParams.set('input', input);
        olaUrl.searchParams.set('api_key', olaKey);

        const olaRes = await fetch(olaUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'X-Request-Id': sessionToken || `gq-${Date.now()}`,
          },
        });

        const olaData = await olaRes.json().catch(() => ({}));
        if (olaRes.ok) {
          const suggestions = parseOlaAutocompleteResponse(olaData);
          return res.json({ suggestions, provider: 'ola' });
        }

        // If Ola Maps returned an error and no Google key is available, surface the error
        if (!googleKey) {
          const msg =
            (olaData as { message?: string; error_message?: string })?.message ||
            (olaData as { error_message?: string })?.error_message ||
            `Ola Maps autocomplete failed (${olaRes.status}).`;
          return res.status(olaRes.status).json({ error: msg, suggestions: [] });
        }
        console.warn('Ola Maps autocomplete non-OK, falling back to Google Places:', olaRes.status);
      } catch (err) {
        if (!googleKey) {
          console.error('Ola Maps autocomplete proxy error:', err);
          return res.status(502).json({
            error: 'Unable to reach Ola Maps Places API.',
            suggestions: [],
          });
        }
        console.warn('Ola Maps autocomplete network error, falling back to Google Places:', err);
      }
    }

    if (!googleKey) {
      return res.status(503).json({
        error: 'Location search API key (OLA_MAPS_API_KEY or GOOGLE_MAPS_API_KEY) is not configured.',
        suggestions: [],
      });
    }

    try {
      const response = await fetch(
        'https://places.googleapis.com/v1/places:autocomplete',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': googleKey,
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
            'X-Goog-FieldMask':
              'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
          },
          body: JSON.stringify({
            input,
            ...(sessionToken ? { sessionToken } : {}),
            includedRegionCodes: ['in'],
            languageCode: 'en',
          }),
        }
      );

      const data = (await response.json()) as {
        suggestions?: Array<{
          placePrediction?: {
            placeId?: string;
            text?: { text?: string };
            structuredFormat?: {
              mainText?: { text?: string };
              secondaryText?: { text?: string };
            };
          };
        }>;
        error?: { message?: string; status?: string };
      };

      if (!response.ok) {
        return res.status(response.status).json({
          error: data.error?.message || 'Places autocomplete request failed.',
          suggestions: [],
        });
      }

      const suggestions = (data.suggestions || [])
        .map((item) => item.placePrediction)
        .filter((p): p is NonNullable<typeof p> => Boolean(p?.placeId && p?.text?.text))
        .map((p) => ({
          placeId: p.placeId!,
          description: p.text!.text!,
          mainText: p.structuredFormat?.mainText?.text || p.text!.text!,
          secondaryText: p.structuredFormat?.secondaryText?.text || '',
          provider: 'google' as const,
        }));

      return res.json({ suggestions, provider: 'google' });
    } catch (err) {
      console.error('Autocomplete proxy error:', err);
      return res.status(502).json({
        error: 'Unable to reach Google Places API.',
        suggestions: [],
      });
    }
  });

  // --- Place Details Proxy (supports both Ola Maps and Google Places New) ---
  app.post('/api/maps/place-details', async (req, res) => {
    const olaKey = getOlaMapsServerKey();
    const googleKey = getMapsServerKey();
    const placeId = typeof req.body?.placeId === 'string' ? req.body.placeId.trim() : '';
    const requestedProvider =
      req.body?.provider === 'ola' || req.body?.provider === 'google'
        ? req.body.provider
        : undefined;
    const sessionToken =
      typeof req.body?.sessionToken === 'string'
        ? req.body.sessionToken.slice(0, 128)
        : undefined;

    const useOla =
      Boolean(olaKey) &&
      (requestedProvider === 'ola' ||
        placeId.toLowerCase().startsWith('ola') ||
        !googleKey);

    if (useOla) {
      if (!isValidOlaPlaceId(placeId)) {
        return res.status(400).json({ error: 'Invalid Ola Maps placeId.' });
      }
      try {
        const olaUrl = new URL('https://api.olamaps.io/places/v1/details');
        olaUrl.searchParams.set('place_id', placeId);
        olaUrl.searchParams.set('api_key', olaKey);

        const olaRes = await fetch(olaUrl.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'X-Request-Id': sessionToken || `gq-${Date.now()}`,
          },
        });

        const olaData = await olaRes.json().catch(() => ({}));
        if (!olaRes.ok) {
          const msg =
            (olaData as { message?: string; error_message?: string })?.message ||
            (olaData as { error_message?: string })?.error_message ||
            'Failed to fetch Ola Maps place details.';
          return res.status(olaRes.status).json({ error: msg });
        }

        return res.json(parseOlaPlaceDetailsResponse(olaData, placeId));
      } catch (err) {
        console.error('Ola Maps place details proxy error:', err);
        return res.status(502).json({ error: 'Unable to fetch Ola Maps place details.' });
      }
    }

    if (!isGooglePlaceId(placeId)) {
      return res.status(400).json({ error: 'Invalid placeId.' });
    }
    if (!googleKey) {
      return res.status(503).json({ error: 'Google Maps API key is not configured.' });
    }

    try {
      const url = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
      if (sessionToken) {
        url.searchParams.set('sessionToken', sessionToken);
      }

      const response = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'X-Goog-Api-Key': googleKey,
          'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
          'X-Goog-FieldMask': 'id,formattedAddress,displayName,location',
        },
      });

      const data = (await response.json()) as {
        id?: string;
        formattedAddress?: string;
        displayName?: { text?: string };
        location?: { latitude?: number; longitude?: number };
        error?: { message?: string };
      };

      if (!response.ok) {
        return res.status(response.status).json({
          error: data.error?.message || 'Failed to fetch place details.',
        });
      }

      return res.json({
        placeId: data.id || placeId,
        address: data.formattedAddress || data.displayName?.text || '',
        mainText: data.displayName?.text || data.formattedAddress || '',
        lat: data.location?.latitude,
        lng: data.location?.longitude,
      });
    } catch (err) {
      console.error('Place details proxy error:', err);
      return res.status(502).json({ error: 'Unable to fetch place details.' });
    }
  });

  // --- Driving Route Proxy (Ola Maps Directions primary when OLA_MAPS_API_KEY + coords available, else Google Routes API) ---
  app.post('/api/maps/route', async (req, res) => {
    const olaKey = getOlaMapsServerKey();
    const apiKey = getMapsServerKey();
    const pickup = req.body?.pickup;
    const drop = req.body?.drop;
    const tripType = req.body?.tripType as TripType;

    if (
      !pickup ||
      !drop ||
      (!pickup.address && !pickup.placeId && typeof pickup.lat !== 'number') ||
      (!drop.address && !drop.placeId && typeof drop.lat !== 'number')
    ) {
      return res.status(400).json({
        error: 'Valid pickup and drop locations are required.',
      });
    }

    const isRoundTrip = tripType === 'OUTSTATION_ROUND_TRIP';

    // 1. Prefer Ola Maps Directions API when OLA_MAPS_API_KEY is configured and lat/lng are available
    if (olaKey) {
      const olaDirectionsUrl = buildOlaDirectionsUrl(pickup, drop, isRoundTrip, olaKey);
      if (olaDirectionsUrl) {
        try {
          const olaRes = await fetch(olaDirectionsUrl, {
            method: 'POST',
            headers: {
              Accept: 'application/json',
              'X-Request-Id': `gq-route-${Date.now()}`,
            },
          });
          const olaData = await olaRes.json().catch(() => ({}));
          if (olaRes.ok) {
            const metrics = parseOlaDirectionsResponse(olaData, pickup, drop, isRoundTrip);
            if (metrics) {
              return res.json(metrics);
            }
          }
          if (!apiKey) {
            const msg =
              (olaData as { message?: string; error_message?: string })?.message ||
              (olaData as { error_message?: string })?.error_message ||
              `Ola Maps Directions request failed (${olaRes.status}).`;
            return res.status(olaRes.ok ? 404 : olaRes.status).json({ error: msg });
          }
          console.warn('Ola Maps Directions non-OK, falling back to Google Routes:', olaRes.status);
        } catch (err) {
          if (!apiKey) {
            console.error('Ola Maps Directions proxy error:', err);
            return res.status(502).json({
              error: 'Unable to reach Ola Maps Directions API.',
            });
          }
          console.warn('Ola Maps Directions network error, falling back to Google Routes:', err);
        }
      }
    }

    if (!apiKey) {
      return res.status(503).json({
        error: 'Route API key (OLA_MAPS_API_KEY or GOOGLE_MAPS_API_KEY) is not configured on the server.',
      });
    }

    const originWaypoint = buildWaypointPayload(pickup);
    const dropWaypoint = buildWaypointPayload(drop);

    // For round trips, request the COMPLETE round-trip route (pickup -> drop -> pickup)
    // so Google returns actual full road distance and duration without manual doubling.
    const requestBody: Record<string, unknown> = {
      origin: originWaypoint,
      destination: isRoundTrip ? originWaypoint : dropWaypoint,
      ...(isRoundTrip ? { intermediates: [dropWaypoint] } : {}),
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      extraComputations: ['TOLLS'],
      computeAlternativeRoutes: false,
      units: 'METRIC',
      languageCode: 'en-IN',
      regionCode: 'IN',
    };

    try {
      const response = await fetch(
        'https://routes.googleapis.com/directions/v2:computeRoutes',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': apiKey,
            'X-Goog-Maps-Solution-ID': GMP_SOLUTION_ID,
            'X-Goog-FieldMask':
              'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.viewport,routes.travelAdvisory.tollInfo,routes.legs.startLocation,routes.legs.endLocation,routes.legs.distanceMeters,routes.legs.duration,routes.legs.travelAdvisory.tollInfo',
          },
          body: JSON.stringify(requestBody),
        }
      );

      const data = (await response.json()) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          polyline?: { encodedPolyline?: string };
          viewport?: {
            low: { latitude: number; longitude: number };
            high: { latitude: number; longitude: number };
          };
          travelAdvisory?: { tollInfo?: unknown };
          legs?: Array<{
            startLocation?: { latLng?: { latitude: number; longitude: number } };
            endLocation?: { latLng?: { latitude: number; longitude: number } };
          }>;
        }>;
        error?: { message?: string; status?: string };
      };

      if (!response.ok) {
        return res.status(response.status).json({
          error:
            data.error?.message ||
            'Unable to compute driving route from Google Maps Routes API.',
        });
      }

      const route = data.routes?.[0];
      if (!route || typeof route.distanceMeters !== 'number') {
        return res.status(404).json({
          error:
            'No drivable road route was found between the selected pickup and drop locations.',
        });
      }

      const durationSeconds = parseDurationSeconds(route.duration);
      const distanceMeters = route.distanceMeters;
      const firstLegStart = route.legs?.[0]?.startLocation?.latLng;
      const targetLegEnd = isRoundTrip
        ? route.legs?.[0]?.endLocation?.latLng
        : route.legs?.[route.legs.length - 1]?.endLocation?.latLng;

      const metrics: RouteMetrics = {
        distanceMeters,
        distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
        durationSeconds,
        durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
        encodedPolyline: route.polyline?.encodedPolyline || '',
        viewport: route.viewport,
        originLatLng: firstLegStart
          ? { lat: firstLegStart.latitude, lng: firstLegStart.longitude }
          : typeof pickup.lat === 'number' && typeof pickup.lng === 'number'
            ? { lat: pickup.lat, lng: pickup.lng }
            : undefined,
        destinationLatLng: targetLegEnd
          ? { lat: targetLegEnd.latitude, lng: targetLegEnd.longitude }
          : typeof drop.lat === 'number' && typeof drop.lng === 'number'
            ? { lat: drop.lat, lng: drop.lng }
            : undefined,
        isCompleteRoundTripRoute: isRoundTrip,
        tollEstimate: parseTollInfo(route.travelAdvisory?.tollInfo),
        source: 'google_routes_api',
      };

      return res.json(metrics);
    } catch (err) {
      console.error('Routes API proxy error:', err);
      return res.status(502).json({
        error: 'Unable to reach Google Routes API. Please check your connection.',
      });
    }
  });

  // --- Tariff Configuration CRUD ---
  app.get('/api/tariffs', (_req, res) => {
    res.json(store.tariffs);
  });

  app.put('/api/tariffs', (req, res) => {
    const body = req.body as Partial<TariffConfig>;
    if (
      !body?.sedan ||
      !body?.suv ||
      !isNonNegativeNumber(body.sedan.local?.baseFare) ||
      !isNonNegativeNumber(body.sedan.local?.perKmRate) ||
      !isNonNegativeNumber(body.sedan.outstationOneWay?.baseFare) ||
      !isNonNegativeNumber(body.sedan.outstationOneWay?.perKmRate) ||
      !isNonNegativeNumber(body.sedan.outstationRoundTrip?.baseFare) ||
      !isNonNegativeNumber(body.sedan.outstationRoundTrip?.perKmRate) ||
      !isNonNegativeNumber(body.sedan.outstationRoundTrip?.driverBeta) ||
      !isNonNegativeNumber(body.suv.local?.baseFare) ||
      !isNonNegativeNumber(body.suv.local?.perKmRate) ||
      !isNonNegativeNumber(body.suv.outstationOneWay?.baseFare) ||
      !isNonNegativeNumber(body.suv.outstationOneWay?.perKmRate) ||
      !isNonNegativeNumber(body.suv.outstationRoundTrip?.baseFare) ||
      !isNonNegativeNumber(body.suv.outstationRoundTrip?.perKmRate) ||
      !isNonNegativeNumber(body.suv.outstationRoundTrip?.driverBeta) ||
      !isNonNegativeNumber(body.extraTimeChargePerHour) ||
      !isNonNegativeNumber(body.freeWaitingAllowanceHours)
    ) {
      return res.status(400).json({ error: 'All tariff fields must be valid non-negative numbers.' });
    }

    store.tariffs = {
      sedan: {
        local: {
          baseFare: body.sedan.local.baseFare,
          perKmRate: body.sedan.local.perKmRate,
        },
        outstationOneWay: {
          baseFare: body.sedan.outstationOneWay.baseFare,
          perKmRate: body.sedan.outstationOneWay.perKmRate,
        },
        outstationRoundTrip: {
          baseFare: body.sedan.outstationRoundTrip.baseFare,
          perKmRate: body.sedan.outstationRoundTrip.perKmRate,
          driverBeta: body.sedan.outstationRoundTrip.driverBeta,
        },
      },
      suv: {
        local: {
          baseFare: body.suv.local.baseFare,
          perKmRate: body.suv.local.perKmRate,
        },
        outstationOneWay: {
          baseFare: body.suv.outstationOneWay.baseFare,
          perKmRate: body.suv.outstationOneWay.perKmRate,
        },
        outstationRoundTrip: {
          baseFare: body.suv.outstationRoundTrip.baseFare,
          perKmRate: body.suv.outstationRoundTrip.perKmRate,
          driverBeta: body.suv.outstationRoundTrip.driverBeta,
        },
      },
      extraTimeChargePerHour: body.extraTimeChargePerHour,
      freeWaitingAllowanceHours: body.freeWaitingAllowanceHours,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return res.json(store.tariffs);
  });

  // --- Company & Admin Settings CRUD ---
  app.get('/api/settings', (_req, res) => {
    res.json(store.settings);
  });

  app.put('/api/settings', (req, res) => {
    const body = req.body as Partial<CompanySettings>;
    if (!body?.companyName || typeof body.companyName !== 'string') {
      return res.status(400).json({ error: 'Company name is required.' });
    }

    const safeLogo =
      typeof body.logoDataUrl === 'string' &&
      (body.logoDataUrl === '' || body.logoDataUrl.startsWith('data:image/'))
        ? body.logoDataUrl || null
        : store.settings.logoDataUrl;

    store.settings = {
      companyName: body.companyName.trim().slice(0, 120),
      tagline: String(body.tagline || '').trim().slice(0, 160),
      contactNumber: String(body.contactNumber || '').trim().slice(0, 40),
      secondaryPhone: String(body.secondaryPhone || '').trim().slice(0, 40),
      email: String(body.email || '').trim().slice(0, 120),
      address: String(body.address || '').trim().slice(0, 300),
      logoDataUrl: safeLogo,
      pdfHeaderNote: String(body.pdfHeaderNote || '').trim().slice(0, 160),
      pdfFooterNote: String(body.pdfFooterNote || '').trim().slice(0, 240),
      allowManualAdjustment: Boolean(body.allowManualAdjustment),
      currencySymbol: String(body.currencySymbol || '₹').trim().slice(0, 5) || '₹',
      disclaimerText:
        String(body.disclaimerText || '').trim().slice(0, 400) ||
        DEFAULT_COMPANY_SETTINGS.disclaimerText,
      updatedAt: new Date().toISOString(),
    };
    saveStore(store);
    return res.json(store.settings);
  });

  // --- Quotations CRUD ---
  app.get('/api/quotations', (_req, res) => {
    const sorted = [...store.quotations].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json(sorted);
  });

  app.post('/api/quotations', (req, res) => {
    const body = req.body as Partial<QuotationRecord>;
    if (
      !body?.customerName?.trim() ||
      !body?.pickup?.address?.trim() ||
      !body?.drop?.address?.trim() ||
      !body?.pickupDate ||
      !body?.pickupTime ||
      !body?.dropDate ||
      !body?.dropTime ||
      !body?.vehicleCategory ||
      !body?.tripType ||
      !body?.route ||
      !body?.internalBreakdown
    ) {
      return res.status(400).json({ error: 'Incomplete quotation payload.' });
    }

    const now = new Date().toISOString();
    const quotationNumber = generateQuotationNumber(store.sequence++);
    const newRecord: QuotationRecord = {
      id: `qs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quotationNumber,
      createdAt: now,
      updatedAt: now,
      customerName: body.customerName.trim().slice(0, 120),
      customerMobile: String(body.customerMobile || '').trim().slice(0, 30),
      pickup: body.pickup,
      drop: body.drop,
      pickupDate: body.pickupDate,
      pickupTime: body.pickupTime,
      dropDate: body.dropDate,
      dropTime: body.dropTime,
      vehicleCategory: body.vehicleCategory,
      tripType: body.tripType,
      route: body.route,
      internalBreakdown: body.internalBreakdown,
      tariffSnapshot: body.tariffSnapshot || structuredClone(store.tariffs),
      finalQuotedAmount: Math.max(0, Math.round(Number(body.finalQuotedAmount || 0))),
      manualAdjustment: Math.round(Number(body.manualAdjustment || 0)),
      notes: String(body.notes || '').slice(0, 500),
      status: body.status || 'SAVED',
    };

    store.quotations.unshift(newRecord);
    saveStore(store);
    return res.status(201).json(newRecord);
  });

  app.put('/api/quotations/:id', (req, res) => {
    const { id } = req.params;
    const idx = store.quotations.findIndex((q) => q.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }

    const existing = store.quotations[idx];
    const body = req.body as Partial<QuotationRecord>;
    const updated: QuotationRecord = {
      ...existing,
      ...body,
      id: existing.id,
      quotationNumber: existing.quotationNumber,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    store.quotations[idx] = updated;
    saveStore(store);
    return res.json(updated);
  });

  app.delete('/api/quotations/:id', (req, res) => {
    const { id } = req.params;
    const before = store.quotations.length;
    store.quotations = store.quotations.filter((q) => q.id !== id);
    if (store.quotations.length === before) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }
    saveStore(store);
    return res.json({ deleted: true });
  });

  // --- Vite dev middleware or production static files ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`get Quotes server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
