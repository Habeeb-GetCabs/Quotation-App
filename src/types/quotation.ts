export type VehicleCategory = 'SEDAN' | 'SUV';

export type TripType = 'LOCAL' | 'OUTSTATION_ONE_WAY' | 'OUTSTATION_ROUND_TRIP';

export interface VehicleTripTariff {
  baseFare: number;
  perKmRate: number;
}

export interface RoundTripTariff extends VehicleTripTariff {
  driverBeta: number;
}

export interface VehicleTariffSet {
  local: VehicleTripTariff;
  outstationOneWay: VehicleTripTariff;
  outstationRoundTrip: RoundTripTariff;
}

export interface TariffConfig {
  sedan: VehicleTariffSet;
  suv: VehicleTariffSet;
  extraTimeChargePerHour: number;
  freeWaitingAllowanceHours: number;
  updatedAt: string;
}

export interface CompanySettings {
  companyName: string;
  tagline: string;
  contactNumber: string;
  secondaryPhone: string;
  email: string;
  address: string;
  logoDataUrl: string | null;
  pdfHeaderNote: string;
  pdfFooterNote: string;
  allowManualAdjustment: boolean;
  currencySymbol: string;
  disclaimerText: string;
  updatedAt: string;
}

export interface PlaceSelection {
  placeId?: string;
  address: string;
  mainText?: string;
  lat?: number;
  lng?: number;
}

export interface TollEstimate {
  currencyCode: string;
  amount: number;
  formatted: string;
  available: boolean;
}

export interface RouteMetrics {
  distanceMeters: number;
  distanceKm: number;
  durationSeconds: number;
  durationMinutes: number;
  encodedPolyline: string;
  viewport?: {
    low: { latitude: number; longitude: number };
    high: { latitude: number; longitude: number };
  };
  originLatLng?: { lat: number; lng: number };
  destinationLatLng?: { lat: number; lng: number };
  isCompleteRoundTripRoute: boolean;
  tollEstimate: TollEstimate | null;
  source: 'google_routes_api' | 'ola_maps_directions' | 'manual_distance';
}

export interface QuotationFormInput {
  customerName: string;
  customerMobile: string;
  pickup: PlaceSelection;
  drop: PlaceSelection;
  pickupDate: string; // YYYY-MM-DD
  pickupTime: string; // HH:mm
  dropDate: string;   // YYYY-MM-DD
  dropTime: string;   // HH:mm
  vehicleCategory: VehicleCategory;
  tripType: TripType;
  /** Optional operator-entered approximate distance in km (bypasses live route API when provided). */
  approxDistanceKm?: string;
  /** Optional operator-entered estimated driving duration in hours (used with approxDistanceKm on round trips). */
  approxDrivingHours?: string;
}

export interface InternalFareBreakdown {
  baseFare: number;
  perKmRate: number;
  billableDistanceKm: number;
  distanceFare: number;
  driverBeta: number;
  drivingDurationHours: number;
  freeAllowanceHours: number;
  bookingDurationHours: number;
  extraHours: number;
  extraTimeCharge: number;
  computedSubtotal: number;
  manualAdjustment: number;
  finalQuotedAmount: number;
}

export interface CustomerFacingQuotation {
  quotationNumber: string;
  quotationDate: string;
  customerName: string;
  customerMobile: string;
  pickupAddress: string;
  dropAddress: string;
  pickupDate: string;
  pickupTime: string;
  dropDate: string;
  dropTime: string;
  vehicleCategory: VehicleCategory;
  tripType: TripType;
  distanceKm: number;
  drivingDurationMinutes: number;
  finalQuotedAmount: number;
  disclaimer: string;
}

export interface QuotationRecord {
  id: string;
  quotationNumber: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  customerMobile: string;
  pickup: PlaceSelection;
  drop: PlaceSelection;
  pickupDate: string;
  pickupTime: string;
  dropDate: string;
  dropTime: string;
  vehicleCategory: VehicleCategory;
  tripType: TripType;
  route: RouteMetrics;
  internalBreakdown: InternalFareBreakdown;
  tariffSnapshot: TariffConfig;
  finalQuotedAmount: number;
  manualAdjustment: number;
  notes: string;
  status: 'DRAFT' | 'SAVED' | 'SHARED';
}
