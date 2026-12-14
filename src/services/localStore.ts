import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_TARIFF_CONFIG,
  calculateInternalFare,
} from '../engine/pricing';
import type {
  CompanySettings,
  QuotationRecord,
  TariffConfig,
} from '../types/quotation';

const STORAGE_KEY = 'get_quotes_local_store_v1';

interface LocalStoreData {
  tariffs: TariffConfig;
  settings: CompanySettings;
  quotations: QuotationRecord[];
  sequence: number;
}

let memoryStore: LocalStoreData | null = null;

function safeClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function isValidTariffConfig(value: unknown): value is TariffConfig {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const sedan = v.sedan as Record<string, unknown> | undefined;
  const suv = v.suv as Record<string, unknown> | undefined;
  return Boolean(
    sedan &&
      typeof sedan === 'object' &&
      sedan.local &&
      sedan.outstationOneWay &&
      sedan.outstationRoundTrip &&
      suv &&
      typeof suv === 'object' &&
      suv.local &&
      suv.outstationOneWay &&
      suv.outstationRoundTrip &&
      typeof v.extraTimeChargePerHour === 'number' &&
      typeof v.freeWaitingAllowanceHours === 'number'
  );
}

export function isValidCompanySettings(value: unknown): value is CompanySettings {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.companyName === 'string' &&
    typeof v.currencySymbol === 'string' &&
    typeof v.allowManualAdjustment === 'boolean'
  );
}

export function isValidQuotationList(value: unknown): value is QuotationRecord[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof (item as QuotationRecord).id === 'string' &&
      typeof (item as QuotationRecord).quotationNumber === 'string' &&
      typeof (item as QuotationRecord).finalQuotedAmount === 'number'
  );
}

function createSeedStore(): LocalStoreData {
  const tariffs = safeClone(DEFAULT_TARIFF_CONFIG);
  const settings = safeClone(DEFAULT_COMPANY_SETTINGS);

  const seed1Breakdown = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 286.4,
    drivingDurationMinutes: 330,
    pickupDate: '2026-12-09',
    pickupTime: '06:30',
    dropDate: '2026-12-09',
    dropTime: '17:00',
    tariffs,
  });

  const seed2Breakdown = calculateInternalFare({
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

  const seed3Breakdown = calculateInternalFare({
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

  return {
    tariffs,
    settings,
    sequence: 4,
    quotations: [
      {
        id: 'gq-seed-001',
        quotationNumber: 'GQ-202612-001',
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
        internalBreakdown: seed1Breakdown,
        tariffSnapshot: safeClone(tariffs),
        finalQuotedAmount: seed1Breakdown.finalQuotedAmount,
        manualAdjustment: 0,
        notes: 'Executive day trip with return to Indiranagar.',
        status: 'SHARED',
      },
      {
        id: 'gq-seed-002',
        quotationNumber: 'GQ-202612-002',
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
        internalBreakdown: seed2Breakdown,
        tariffSnapshot: safeClone(tariffs),
        finalQuotedAmount: seed2Breakdown.finalQuotedAmount,
        manualAdjustment: 0,
        notes: 'Family airport transfer with extra luggage.',
        status: 'SAVED',
      },
      {
        id: 'gq-seed-003',
        quotationNumber: 'GQ-202612-003',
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
        internalBreakdown: seed3Breakdown,
        tariffSnapshot: safeClone(tariffs),
        finalQuotedAmount: seed3Breakdown.finalQuotedAmount,
        manualAdjustment: 0,
        notes: '',
        status: 'SHARED',
      },
    ],
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage access blocked (e.g. private mode); use in-memory store
  }
  return null;
}

function readStore(): LocalStoreData {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
        if (
          isValidTariffConfig(parsed.tariffs) &&
          isValidCompanySettings(parsed.settings) &&
          isValidQuotationList(parsed.quotations)
        ) {
          return {
            tariffs: parsed.tariffs,
            settings: parsed.settings,
            quotations: parsed.quotations,
            sequence:
              typeof parsed.sequence === 'number' && parsed.sequence >= 1
                ? parsed.sequence
                : parsed.quotations.length + 1,
          };
        }
      }
    } catch {
      // Corrupt local storage payload; recreate fresh seed
    }
  }

  if (memoryStore) {
    return safeClone(memoryStore);
  }

  const seeded = createSeedStore();
  writeStore(seeded);
  return seeded;
}

function writeStore(data: LocalStoreData): void {
  memoryStore = safeClone(data);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota exceeded; memoryStore still holds latest state
    }
  }
}

function generateQuotationNumber(seq: number): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const padded = String(seq).padStart(3, '0');
  return `GQ-${y}${m}-${padded}`;
}

export const localStore = {
  resetForTests(): void {
    memoryStore = null;
    const storage = getStorage();
    if (storage) {
      try {
        storage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  },

  getTariffs(): TariffConfig {
    return safeClone(readStore().tariffs);
  },

  saveTariffs(next: TariffConfig): TariffConfig {
    const store = readStore();
    const updated: TariffConfig = {
      ...safeClone(next),
      updatedAt: new Date().toISOString(),
    };
    store.tariffs = updated;
    writeStore(store);
    return safeClone(updated);
  },

  getSettings(): CompanySettings {
    return safeClone(readStore().settings);
  },

  saveSettings(next: CompanySettings): CompanySettings {
    const store = readStore();
    const updated: CompanySettings = {
      ...safeClone(next),
      updatedAt: new Date().toISOString(),
    };
    store.settings = updated;
    writeStore(store);
    return safeClone(updated);
  },

  getQuotations(): QuotationRecord[] {
    const store = readStore();
    return safeClone(
      [...store.quotations].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );
  },

  createQuotation(
    payload: Omit<QuotationRecord, 'id' | 'quotationNumber' | 'createdAt' | 'updatedAt'>
  ): QuotationRecord {
    const store = readStore();
    const now = new Date().toISOString();
    const record: QuotationRecord = {
      ...safeClone(payload),
      id: `gq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quotationNumber: generateQuotationNumber(store.sequence),
      createdAt: now,
      updatedAt: now,
    };
    store.sequence += 1;
    store.quotations.unshift(record);
    writeStore(store);
    return safeClone(record);
  },

  updateQuotation(id: string, patch: Partial<QuotationRecord>): QuotationRecord {
    const store = readStore();
    const idx = store.quotations.findIndex((q) => q.id === id);
    if (idx === -1) {
      throw new Error('Quotation not found.');
    }
    const existing = store.quotations[idx];
    const updated: QuotationRecord = {
      ...existing,
      ...safeClone(patch),
      id: existing.id,
      quotationNumber: existing.quotationNumber,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };
    store.quotations[idx] = updated;
    writeStore(store);
    return safeClone(updated);
  },

  deleteQuotation(id: string): { deleted: boolean } {
    const store = readStore();
    store.quotations = store.quotations.filter((q) => q.id !== id);
    writeStore(store);
    return { deleted: true };
  },
};
