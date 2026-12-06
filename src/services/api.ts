import type {
  CompanySettings,
  PlaceSelection,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
  TripType,
} from '../types/quotation';

export interface AutocompletePrediction {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (payload && typeof payload.error === 'string' && payload.error) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload as T;
}

export const api = {
  getTariffs: () => requestJson<TariffConfig>('/api/tariffs'),
  saveTariffs: (tariffs: TariffConfig) =>
    requestJson<TariffConfig>('/api/tariffs', {
      method: 'PUT',
      body: JSON.stringify(tariffs),
    }),

  getSettings: () => requestJson<CompanySettings>('/api/settings'),
  saveSettings: (settings: CompanySettings) =>
    requestJson<CompanySettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  getQuotations: () => requestJson<QuotationRecord[]>('/api/quotations'),
  createQuotation: (payload: Omit<QuotationRecord, 'id' | 'quotationNumber' | 'createdAt' | 'updatedAt'>) =>
    requestJson<QuotationRecord>('/api/quotations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateQuotation: (id: string, payload: Partial<QuotationRecord>) =>
    requestJson<QuotationRecord>(`/api/quotations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteQuotation: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/quotations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  autocompletePlaces: (input: string, sessionToken: string) =>
    requestJson<{ suggestions: AutocompletePrediction[] }>('/api/maps/autocomplete', {
      method: 'POST',
      body: JSON.stringify({ input, sessionToken }),
    }),

  getPlaceDetails: (placeId: string, sessionToken: string) =>
    requestJson<PlaceSelection>('/api/maps/place-details', {
      method: 'POST',
      body: JSON.stringify({ placeId, sessionToken }),
    }),

  computeRoute: (pickup: PlaceSelection, drop: PlaceSelection, tripType: TripType) =>
    requestJson<RouteMetrics>('/api/maps/route', {
      method: 'POST',
      body: JSON.stringify({ pickup, drop, tripType }),
    }),
};
