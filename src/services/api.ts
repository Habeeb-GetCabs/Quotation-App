import type {
  CompanySettings,
  PlaceSelection,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
  TollEstimate,
  TripType,
} from '../types/quotation';
import {
  isValidCompanySettings,
  isValidQuotationList,
  isValidTariffConfig,
  localStore,
} from './localStore';
import {
  buildOlaDirectionsUrl,
  buildRouteWaypoint,
  parseOlaAutocompleteResponse,
  parseOlaDirectionsResponse,
  parseOlaPlaceDetailsResponse,
  type AutocompletePrediction,
  type PlacesProvider,
} from '../utils/olaMaps';

export type { AutocompletePrediction, PlacesProvider };

const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

const API_BASE_URL = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

const SUPABASE_URL = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SUPABASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

const SUPABASE_ANON_KEY = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SUPABASE_ANON_KEY || ''
).trim();

const BROWSER_MAPS_KEY = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

const BROWSER_OLA_MAPS_KEY = (
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_OLA_MAPS_API_KEY || ''
).trim();

class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

function buildApiUrl(path: string): string {
  return API_BASE_URL ? `${API_BASE_URL}${path}` : path;
}

/**
 * Performs a JSON request against the backend API.
 * Strictly checks Content-Type so Capacitor's WebViewLocalServer (which returns
 * 200 OK text/html index.html for unknown /api/* paths) is immediately detected
 * as BackendUnavailableError instead of corrupting app state with `{}`.
 */
async function requestJson<T>(
  path: string,
  init?: RequestInit,
  validator?: (data: unknown) => data is T
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
  } catch (err) {
    throw new BackendUnavailableError(
      err instanceof Error ? err.message : 'Backend API unreachable.'
    );
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new BackendUnavailableError(
      `Non-JSON response (${res.status}) from ${path}`
    );
  }

  let payload: unknown;
  try {
    payload = await res.json();
  } catch {
    throw new BackendUnavailableError(`Malformed JSON response from ${path}`);
  }

  if (!res.ok) {
    if (res.status === 404 || res.status === 502 || res.status === 503) {
      const errObj = payload as Record<string, unknown> | null;
      if (!errObj || typeof errObj.error !== 'string') {
        throw new BackendUnavailableError(`Backend unavailable (${res.status})`);
      }
    }
    const errObj = payload as Record<string, unknown> | null;
    const message =
      (errObj && typeof errObj.error === 'string' && errObj.error) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }

  if (validator && !validator(payload)) {
    throw new BackendUnavailableError(`Unexpected payload shape from ${path}`);
  }

  return payload as T;
}

async function withLocalFallback<T>(
  remoteCall: () => Promise<T>,
  localCall: () => T
): Promise<T> {
  try {
    return await remoteCall();
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      return localCall();
    }
    throw err;
  }
}

// --- Standalone APK Google Maps Helpers (used ONLY when Express /api/maps/* is absent) ---

function parseDurationSeconds(durationStr?: string): number {
  if (!durationStr) return 0;
  const match = durationStr.match(/^(\d+(?:\.\d+)?)s$/);
  return match ? Math.round(Number(match[1])) : 0;
}

function toWaypoint(place: PlaceSelection): Record<string, unknown> {
  return buildRouteWaypoint(place);
}

function parseTollEstimate(route: Record<string, unknown>): TollEstimate | null {
  const travelAdvisory = route.travelAdvisory as Record<string, unknown> | undefined;
  const tollInfo = travelAdvisory?.tollInfo as Record<string, unknown> | undefined;
  const estimatedPrice = tollInfo?.estimatedPrice as
    | Array<{ currencyCode?: string; units?: string; nanos?: number }>
    | undefined;
  if (!Array.isArray(estimatedPrice) || estimatedPrice.length === 0) {
    return null;
  }
  const first = estimatedPrice[0];
  const amount =
    Number(first.units || 0) + Math.round((Number(first.nanos || 0) / 1e9) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const currencyCode = first.currencyCode || 'INR';
  const rounded = Math.round(amount);
  return {
    currencyCode,
    amount: rounded,
    formatted:
      currencyCode === 'INR'
        ? `₹${rounded.toLocaleString('en-IN')}`
        : `${currencyCode} ${rounded.toLocaleString()}`,
    available: true,
  };
}

async function callSupabaseMapsProxy<T>(
  action: 'autocomplete' | 'place-details' | 'route',
  body: Record<string, unknown>
): Promise<T | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/google-maps-proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ action, ...body }),
  });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) return null;
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `Maps proxy error (${res.status})`);
  }
  return data as T;
}

async function directAutocompletePlaces(
  input: string,
  sessionToken: string
): Promise<{ suggestions: AutocompletePrediction[] }> {
  // 1. Prefer Ola Maps Places Autocomplete when VITE_OLA_MAPS_API_KEY is configured
  if (BROWSER_OLA_MAPS_KEY) {
    try {
      const olaUrl = new URL('https://api.olamaps.io/places/v1/autocomplete');
      olaUrl.searchParams.set('input', input.trim());
      olaUrl.searchParams.set('api_key', BROWSER_OLA_MAPS_KEY);

      const olaRes = await fetch(olaUrl.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Request-Id': sessionToken || `gq-${Date.now()}`,
        },
      });
      const olaData = await olaRes.json().catch(() => ({}));
      if (olaRes.ok) {
        return { suggestions: parseOlaAutocompleteResponse(olaData) };
      }
      if (!BROWSER_MAPS_KEY) {
        throw new Error(
          olaData?.message ||
            olaData?.error_message ||
            `Ola Maps autocomplete failed (${olaRes.status})`
        );
      }
    } catch (err) {
      if (!BROWSER_MAPS_KEY) throw err;
    }
  }

  const proxyResult = await callSupabaseMapsProxy<{
    suggestions: AutocompletePrediction[];
  }>('autocomplete', { input, sessionToken }).catch(() => null);
  if (proxyResult) return proxyResult;

  if (!BROWSER_MAPS_KEY) {
    throw new Error(
      'Location API key (VITE_OLA_MAPS_API_KEY or VITE_GOOGLE_MAPS_API_KEY) is not configured for this build. You can still type addresses and use manual distance fallback.'
    );
  }

  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': BROWSER_MAPS_KEY,
      'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
    },
    body: JSON.stringify({
      input: input.trim(),
      sessionToken: sessionToken || undefined,
      includedRegionCodes: ['in'],
      languageCode: 'en',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Places autocomplete failed (${res.status})`
    );
  }

  const suggestions: AutocompletePrediction[] = (data.suggestions || [])
    .filter((s: Record<string, unknown>) => Boolean(s.placePrediction))
    .map((s: Record<string, unknown>) => {
      const p = s.placePrediction as Record<string, unknown>;
      const structured = p.structuredFormat as Record<string, { text?: string }> | undefined;
      const textObj = p.text as { text?: string } | undefined;
      return {
        placeId: String(p.placeId || ''),
        description: textObj?.text || '',
        mainText: structured?.mainText?.text || textObj?.text || '',
        secondaryText: structured?.secondaryText?.text || '',
        provider: 'google' as const,
      };
    });

  return { suggestions };
}

async function directGetPlaceDetails(
  placeId: string,
  sessionToken: string,
  provider?: PlacesProvider
): Promise<PlaceSelection> {
  const useOla =
    Boolean(BROWSER_OLA_MAPS_KEY) &&
    (provider === 'ola' || placeId.toLowerCase().startsWith('ola') || !BROWSER_MAPS_KEY);

  if (useOla) {
    const olaUrl = new URL('https://api.olamaps.io/places/v1/details');
    olaUrl.searchParams.set('place_id', placeId);
    olaUrl.searchParams.set('api_key', BROWSER_OLA_MAPS_KEY);

    const olaRes = await fetch(olaUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Request-Id': sessionToken || `gq-${Date.now()}`,
      },
    });
    const olaData = await olaRes.json().catch(() => ({}));
    if (!olaRes.ok) {
      throw new Error(
        olaData?.message ||
          olaData?.error_message ||
          `Ola Maps place details failed (${olaRes.status})`
      );
    }
    return parseOlaPlaceDetailsResponse(olaData, placeId);
  }

  const proxyResult = await callSupabaseMapsProxy<PlaceSelection>('place-details', {
    placeId,
    sessionToken,
  }).catch(() => null);
  if (proxyResult) return proxyResult;

  if (!BROWSER_MAPS_KEY) {
    throw new Error('Location API key is not configured.');
  }

  const url = new URL(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`
  );
  if (sessionToken) {
    url.searchParams.set('sessionToken', sessionToken);
  }

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'X-Goog-Api-Key': BROWSER_MAPS_KEY,
      'X-Goog-FieldMask': 'id,displayName,formattedAddress,location',
      'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Place details lookup failed (${res.status})`
    );
  }

  return {
    placeId: data.id || placeId,
    address: data.formattedAddress || data.displayName?.text || '',
    mainText: data.displayName?.text || data.formattedAddress || '',
    lat: typeof data.location?.latitude === 'number' ? data.location.latitude : undefined,
    lng: typeof data.location?.longitude === 'number' ? data.location.longitude : undefined,
  };
}

async function directComputeRoute(
  pickup: PlaceSelection,
  drop: PlaceSelection,
  tripType: TripType
): Promise<RouteMetrics> {
  const isRoundTrip = tripType === 'OUTSTATION_ROUND_TRIP';

  // 1. Prefer Ola Maps Directions API when VITE_OLA_MAPS_API_KEY is configured and coordinates exist
  if (BROWSER_OLA_MAPS_KEY) {
    const olaDirectionsUrl = buildOlaDirectionsUrl(
      pickup,
      drop,
      isRoundTrip,
      BROWSER_OLA_MAPS_KEY
    );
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
          if (metrics) return metrics;
        }
        if (!BROWSER_MAPS_KEY) {
          throw new Error(
            olaData?.message ||
              olaData?.error_message ||
              `Ola Maps Directions error (${olaRes.status})`
          );
        }
      } catch (err) {
        if (!BROWSER_MAPS_KEY) throw err;
      }
    }
  }

  const proxyResult = await callSupabaseMapsProxy<RouteMetrics>('route', {
    pickup,
    drop,
    tripType,
  }).catch(() => null);
  if (proxyResult) return proxyResult;

  if (!BROWSER_MAPS_KEY) {
    throw new Error(
      'Route API key (VITE_OLA_MAPS_API_KEY or VITE_GOOGLE_MAPS_API_KEY) is not configured in this APK build. Use the Approx. Distance (km) field instead.'
    );
  }
  const body: Record<string, unknown> = {
    origin: toWaypoint(pickup),
    destination: isRoundTrip ? toWaypoint(pickup) : toWaypoint(drop),
    travelMode: 'DRIVE',
    routingPreference: 'TRAFFIC_UNAWARE',
    computeAlternativeRoutes: false,
    extraComputations: ['TOLLS'],
    languageCode: 'en-US',
    units: 'METRIC',
  };
  if (isRoundTrip) {
    body.intermediates = [toWaypoint(drop)];
  }

  const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': BROWSER_MAPS_KEY,
      'X-Goog-FieldMask':
        'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline,routes.viewport,routes.travelAdvisory.tollInfo,routes.legs.startLocation,routes.legs.endLocation',
      'X-Goog-Maps-Solution-ID': GMP_ATTRIBUTION_ID,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Google Routes API error (${res.status})`
    );
  }

  const route = data.routes?.[0];
  if (!route) {
    throw new Error('No drivable road route was found between the selected locations.');
  }

  const distanceMeters = Number(route.distanceMeters || 0);
  const durationSeconds = parseDurationSeconds(route.duration);
  const firstLeg = route.legs?.[0];
  const originLoc = firstLeg?.startLocation?.latLng;
  const destLoc = firstLeg?.endLocation?.latLng;

  return {
    distanceMeters,
    distanceKm: Math.round((distanceMeters / 1000) * 100) / 100,
    durationSeconds,
    durationMinutes: Math.max(1, Math.round(durationSeconds / 60)),
    encodedPolyline: route.polyline?.encodedPolyline || '',
    viewport: route.viewport || undefined,
    originLatLng:
      originLoc && typeof originLoc.latitude === 'number'
        ? { lat: originLoc.latitude, lng: originLoc.longitude }
        : typeof pickup.lat === 'number' && typeof pickup.lng === 'number'
        ? { lat: pickup.lat, lng: pickup.lng }
        : undefined,
    destinationLatLng:
      destLoc && typeof destLoc.latitude === 'number'
        ? { lat: destLoc.latitude, lng: destLoc.longitude }
        : typeof drop.lat === 'number' && typeof drop.lng === 'number'
        ? { lat: drop.lat, lng: drop.lng }
        : undefined,
    isCompleteRoundTripRoute: isRoundTrip,
    tollEstimate: parseTollEstimate(route),
    source: 'google_routes_api',
  };
}

export const api = {
  getTariffs: () =>
    withLocalFallback(
      () => requestJson<TariffConfig>('/api/tariffs', undefined, isValidTariffConfig),
      () => localStore.getTariffs()
    ),

  saveTariffs: (tariffs: TariffConfig) =>
    withLocalFallback(
      () =>
        requestJson<TariffConfig>(
          '/api/tariffs',
          { method: 'PUT', body: JSON.stringify(tariffs) },
          isValidTariffConfig
        ),
      () => localStore.saveTariffs(tariffs)
    ),

  getSettings: () =>
    withLocalFallback(
      () =>
        requestJson<CompanySettings>(
          '/api/settings',
          undefined,
          isValidCompanySettings
        ),
      () => localStore.getSettings()
    ),

  saveSettings: (settings: CompanySettings) =>
    withLocalFallback(
      () =>
        requestJson<CompanySettings>(
          '/api/settings',
          { method: 'PUT', body: JSON.stringify(settings) },
          isValidCompanySettings
        ),
      () => localStore.saveSettings(settings)
    ),

  getQuotations: () =>
    withLocalFallback(
      () =>
        requestJson<QuotationRecord[]>(
          '/api/quotations',
          undefined,
          isValidQuotationList
        ),
      () => localStore.getQuotations()
    ),

  createQuotation: (
    payload: Omit<QuotationRecord, 'id' | 'quotationNumber' | 'createdAt' | 'updatedAt'>
  ) =>
    withLocalFallback(
      () =>
        requestJson<QuotationRecord>('/api/quotations', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => localStore.createQuotation(payload)
    ),

  updateQuotation: (id: string, payload: Partial<QuotationRecord>) =>
    withLocalFallback(
      () =>
        requestJson<QuotationRecord>(`/api/quotations/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }),
      () => localStore.updateQuotation(id, payload)
    ),

  deleteQuotation: (id: string) =>
    withLocalFallback(
      () =>
        requestJson<{ deleted: boolean }>(`/api/quotations/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
      () => localStore.deleteQuotation(id)
    ),

  autocompletePlaces: async (input: string, sessionToken: string) => {
    try {
      return await requestJson<{ suggestions: AutocompletePrediction[] }>(
        '/api/maps/autocomplete',
        { method: 'POST', body: JSON.stringify({ input, sessionToken }) }
      );
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        return directAutocompletePlaces(input, sessionToken);
      }
      throw err;
    }
  },

  getPlaceDetails: async (
    placeId: string,
    sessionToken: string,
    provider?: PlacesProvider
  ) => {
    try {
      return await requestJson<PlaceSelection>('/api/maps/place-details', {
        method: 'POST',
        body: JSON.stringify({ placeId, sessionToken, provider }),
      });
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        return directGetPlaceDetails(placeId, sessionToken, provider);
      }
      throw err;
    }
  },

  computeRoute: async (
    pickup: PlaceSelection,
    drop: PlaceSelection,
    tripType: TripType
  ) => {
    try {
      return await requestJson<RouteMetrics>('/api/maps/route', {
        method: 'POST',
        body: JSON.stringify({ pickup, drop, tripType }),
      });
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        return directComputeRoute(pickup, drop, tripType);
      }
      throw err;
    }
  },
};
