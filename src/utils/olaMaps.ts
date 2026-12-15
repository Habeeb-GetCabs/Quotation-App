import type { PlaceSelection, RouteMetrics } from '../types/quotation';

export type PlacesProvider = 'ola' | 'google';

export interface AutocompletePrediction {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  lat?: number;
  lng?: number;
  provider?: PlacesProvider;
}

/**
 * Validates Ola Maps place_id values (e.g. "ola-platform:e45b16dfc56c38a2944b2fa13e3146d1")
 * while rejecting path traversal or control characters.
 */
export function isValidOlaPlaceId(placeId: string): boolean {
  const trimmed = placeId.trim();
  if (trimmed.length < 4 || trimmed.length > 256) return false;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    return false;
  }
  return /^[A-Za-z0-9_.:-]+$/.test(trimmed);
}

/**
 * Returns true when a placeId is a genuine Google Place ID (never an Ola Maps ID).
 */
export function isGooglePlaceId(placeId?: string): boolean {
  if (!placeId) return false;
  const trimmed = placeId.trim();
  if (trimmed.toLowerCase().startsWith('ola')) return false;
  return /^[A-Za-z0-9_-]{8,256}$/.test(trimmed);
}

/**
 * Builds a Google Routes API waypoint from a PlaceSelection.
 * Always prefers exact lat/lng coordinates (universal across Ola Maps & Google Places),
 * only passes Google placeId when coordinates are absent, and falls back to address.
 */
export function buildRouteWaypoint(loc: {
  placeId?: string;
  address?: string;
  lat?: number;
  lng?: number;
}): Record<string, unknown> {
  if (
    typeof loc.lat === 'number' &&
    Number.isFinite(loc.lat) &&
    typeof loc.lng === 'number' &&
    Number.isFinite(loc.lng)
  ) {
    return {
      location: {
        latLng: {
          latitude: loc.lat,
          longitude: loc.lng,
        },
      },
    };
  }
  if (isGooglePlaceId(loc.placeId)) {
    return { placeId: loc.placeId!.trim() };
  }
  return { address: String(loc.address || '').trim() };
}

interface OlaRawPrediction {
  place_id?: string;
  reference?: string;
  description?: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
  geometry?: {
    location?: {
      lat?: number | string;
      lng?: number | string;
    };
  };
}

function toFiniteCoord(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Normalizes Ola Maps Places Autocomplete JSON (`https://api.olamaps.io/places/v1/autocomplete`)
 * into unified AutocompletePrediction items.
 */
export function parseOlaAutocompleteResponse(data: unknown): AutocompletePrediction[] {
  if (!data || typeof data !== 'object') return [];
  const raw = data as { predictions?: OlaRawPrediction[] };
  if (!Array.isArray(raw.predictions)) return [];

  const results: AutocompletePrediction[] = [];
  for (const item of raw.predictions) {
    const placeId = String(item.place_id || item.reference || '').trim();
    const description = String(item.description || '').trim();
    if (!placeId || !description) continue;

    let mainText = String(item.structured_formatting?.main_text || '').trim();
    let secondaryText = String(item.structured_formatting?.secondary_text || '').trim();
    if (!mainText) {
      const parts = description.split(',');
      mainText = parts[0]?.trim() || description;
      if (!secondaryText && parts.length > 1) {
        secondaryText = parts.slice(1).join(',').trim();
      }
    }

    const lat = toFiniteCoord(item.geometry?.location?.lat);
    const lng = toFiniteCoord(item.geometry?.location?.lng);

    results.push({
      placeId,
      description,
      mainText,
      secondaryText,
      ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
      provider: 'ola',
    });
  }

  return results;
}

interface OlaRawDetailsResponse {
  result?: {
    place_id?: string;
    name?: string;
    formatted_address?: string;
    geometry?: {
      location?: {
        lat?: number | string;
        lng?: number | string;
      };
    };
  };
}

/**
 * Normalizes Ola Maps Place Details JSON (`https://api.olamaps.io/places/v1/details`)
 * into a unified PlaceSelection object.
 */
export function parseOlaPlaceDetailsResponse(
  data: unknown,
  fallbackPlaceId: string
): PlaceSelection {
  const result =
    data && typeof data === 'object'
      ? (data as OlaRawDetailsResponse).result
      : undefined;

  const lat = toFiniteCoord(result?.geometry?.location?.lat);
  const lng = toFiniteCoord(result?.geometry?.location?.lng);
  const name = String(result?.name || '').trim();
  const formattedAddress = String(result?.formatted_address || '').trim();

  return {
    placeId: String(result?.place_id || fallbackPlaceId).trim(),
    address: formattedAddress || name,
    mainText: name || formattedAddress,
    ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
  };
}

/**
 * Builds the Ola Maps Directions API URL when both pickup and drop have finite coordinates.
 * For round trips, computes the full pickup -> drop -> pickup route using `waypoints`.
 */
export function buildOlaDirectionsUrl(
  pickup: { lat?: number; lng?: number },
  drop: { lat?: number; lng?: number },
  isRoundTrip: boolean,
  apiKey: string
): string | null {
  if (
    typeof pickup.lat !== 'number' ||
    !Number.isFinite(pickup.lat) ||
    typeof pickup.lng !== 'number' ||
    !Number.isFinite(pickup.lng) ||
    typeof drop.lat !== 'number' ||
    !Number.isFinite(drop.lat) ||
    typeof drop.lng !== 'number' ||
    !Number.isFinite(drop.lng)
  ) {
    return null;
  }

  const url = new URL('https://api.olamaps.io/routing/v1/directions');
  const originStr = `${pickup.lat},${pickup.lng}`;
  const dropStr = `${drop.lat},${drop.lng}`;
  url.searchParams.set('origin', originStr);
  url.searchParams.set('destination', isRoundTrip ? originStr : dropStr);
  if (isRoundTrip) {
    url.searchParams.set('waypoints', dropStr);
  }
  url.searchParams.set('api_key', apiKey);
  return url.toString();
}

interface OlaRawLeg {
  distance?: number | { value?: number };
  duration?: number | { value?: number };
}

interface OlaRawRoute {
  distance?: number;
  duration?: number;
  overview_polyline?: string | { points?: string };
  legs?: OlaRawLeg[];
}

function readMetricNumber(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'value' in val) {
    const nested = (val as { value?: unknown }).value;
    if (typeof nested === 'number' && Number.isFinite(nested)) return nested;
  }
  return 0;
}

/**
 * Normalizes Ola Maps Directions API JSON into unified RouteMetrics.
 */
export function parseOlaDirectionsResponse(
  data: unknown,
  pickup: { lat?: number; lng?: number },
  drop: { lat?: number; lng?: number },
  isRoundTrip: boolean
): RouteMetrics | null {
  if (!data || typeof data !== 'object') return null;
  const routes = (data as { routes?: OlaRawRoute[] }).routes;
  if (!Array.isArray(routes) || routes.length === 0) return null;

  const route = routes[0];
  let distanceMeters =
    typeof route.distance === 'number' && Number.isFinite(route.distance)
      ? route.distance
      : 0;
  let durationSeconds =
    typeof route.duration === 'number' && Number.isFinite(route.duration)
      ? route.duration
      : 0;

  if (Array.isArray(route.legs) && route.legs.length > 0) {
    const legDist = route.legs.reduce((sum, leg) => sum + readMetricNumber(leg.distance), 0);
    const legDur = route.legs.reduce((sum, leg) => sum + readMetricNumber(leg.duration), 0);
    if (legDist > 0) distanceMeters = legDist;
    if (legDur > 0) durationSeconds = legDur;
  }

  if (distanceMeters <= 0) return null;

  const rawPoly = route.overview_polyline;
  const encodedPolyline =
    typeof rawPoly === 'string'
      ? rawPoly
      : rawPoly && typeof rawPoly === 'object' && typeof rawPoly.points === 'string'
        ? rawPoly.points
        : '';

  return {
    distanceMeters: Math.round(distanceMeters),
    distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
    durationSeconds: Math.round(durationSeconds),
    durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
    encodedPolyline,
    originLatLng:
      typeof pickup.lat === 'number' && typeof pickup.lng === 'number'
        ? { lat: pickup.lat, lng: pickup.lng }
        : undefined,
    destinationLatLng:
      typeof drop.lat === 'number' && typeof drop.lng === 'number'
        ? { lat: drop.lat, lng: drop.lng }
        : undefined,
    isCompleteRoundTripRoute: isRoundTrip,
    tollEstimate: null,
    source: 'ola_maps_directions',
  };
}
