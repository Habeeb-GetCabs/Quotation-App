import type {
  CompanySettings,
  CustomerFacingQuotation,
  InternalFareBreakdown,
  PlaceSelection,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
  TripType,
  VehicleCategory,
} from '../types/quotation';

export const CUSTOMER_DISCLAIMER =
  'Toll, parking and state permit charges are extra and payable separately as applicable.';

export const DEFAULT_TARIFF_CONFIG: TariffConfig = {
  sedan: {
    local: {
      baseFare: 80,
      perKmRate: 28,
    },
    outstationOneWay: {
      baseFare: 300,
      perKmRate: 28,
    },
    outstationRoundTrip: {
      baseFare: 500,
      perKmRate: 14,
      driverBeta: 500,
    },
  },
  suv: {
    local: {
      baseFare: 100,
      perKmRate: 45,
    },
    outstationOneWay: {
      baseFare: 340,
      perKmRate: 45,
    },
    outstationRoundTrip: {
      baseFare: 500,
      perKmRate: 20,
      driverBeta: 600,
    },
  },
  extraTimeChargePerHour: 150,
  freeWaitingAllowanceHours: 2,
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'get Quotes',
  tagline: 'Executive Taxi & Outstation Travel',
  contactNumber: '+91 98450 00000',
  secondaryPhone: '',
  email: 'bookings@getquotes.in',
  address: 'No. 42, MG Road, Bengaluru, Karnataka 560001',
  logoDataUrl: null,
  pdfHeaderNote: 'Consolidated Travel Quotation',
  pdfFooterNote: 'Thank you for choosing get Quotes. Safe and comfortable journeys.',
  allowManualAdjustment: true,
  currencySymbol: '₹',
  disclaimerText: CUSTOMER_DISCLAIMER,
  updatedAt: new Date().toISOString(),
};

export interface PricingCalculationParams {
  vehicleCategory: VehicleCategory;
  tripType: TripType;
  /**
   * Actual road driving distance in kilometers returned by Google Maps Routes API.
   * For OUTSTATION_ROUND_TRIP, this MUST already represent the complete round-trip
   * route distance (origin -> drop -> origin). Never doubled here.
   */
  distanceKm: number;
  /**
   * Actual driving duration in minutes returned by Google Maps Routes API.
   * For OUTSTATION_ROUND_TRIP, this MUST already represent the complete round-trip
   * driving duration.
   */
  drivingDurationMinutes: number;
  pickupDate: string; // YYYY-MM-DD
  pickupTime: string; // HH:mm
  dropDate: string;   // YYYY-MM-DD
  dropTime: string;   // HH:mm
  tariffs: TariffConfig;
  manualAdjustment?: number;
}

/**
 * Parses manually entered YYYY-MM-DD and HH:mm values into a local Date timestamp (ms).
 * Never mutates or shifts the operator-selected date or time.
 */
export function parseLocalDateTimeMs(dateStr: string, timeStr: string): number {
  const dateParts = dateStr.split('-').map(Number);
  const timeParts = timeStr.split(':').map(Number);
  if (
    dateParts.length !== 3 ||
    timeParts.length < 2 ||
    dateParts.some(Number.isNaN) ||
    timeParts.some(Number.isNaN)
  ) {
    return Number.NaN;
  }
  const [year, month, day] = dateParts;
  const [hours, minutes] = timeParts;
  // Use UTC constructor on the literal wall-clock components so DST transitions
  // cannot distort duration differences between operator-entered timestamps.
  return Date.UTC(year, month - 1, day, hours, minutes, 0, 0);
}

/**
 * Calculates booking duration in hours between manually entered pickup and drop date/time.
 * Supports overnight and multi-day journeys accurately.
 */
export function calculateBookingDurationHours(
  pickupDate: string,
  pickupTime: string,
  dropDate: string,
  dropTime: string
): number {
  const startMs = parseLocalDateTimeMs(pickupDate, pickupTime);
  const endMs = parseLocalDateTimeMs(dropDate, dropTime);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new Error('Invalid pickup or drop date/time.');
  }
  const diffMs = endMs - startMs;
  if (diffMs < 0) {
    throw new Error('Drop date and time must be after pickup date and time.');
  }
  return diffMs / (1000 * 60 * 60);
}

/**
 * Calculates dynamic extra-time charge strictly for Outstation Round-Trip.
 * Rule:
 *   Free Allowance = Google Maps Round-Trip Driving Duration + Free Waiting Allowance (default 2 hrs)
 *   If Booking Duration <= Free Allowance -> ₹0
 *   If Booking Duration > Free Allowance -> Ceiling(Booking Duration - Free Allowance) * ₹150
 */
export function calculateRoundTripExtraTime(params: {
  tripType: TripType;
  drivingDurationHours: number;
  bookingDurationHours: number;
  freeWaitingAllowanceHours: number;
  extraTimeChargePerHour: number;
}): {
  freeAllowanceHours: number;
  extraHours: number;
  extraTimeCharge: number;
} {
  const {
    tripType,
    drivingDurationHours,
    bookingDurationHours,
    freeWaitingAllowanceHours,
    extraTimeChargePerHour,
  } = params;

  if (tripType !== 'OUTSTATION_ROUND_TRIP') {
    return {
      freeAllowanceHours: 0,
      extraHours: 0,
      extraTimeCharge: 0,
    };
  }

  const safeDrivingHours = Math.max(0, drivingDurationHours);
  const safeFreeWaiting = Math.max(0, freeWaitingAllowanceHours);
  const freeAllowanceHours = safeDrivingHours + safeFreeWaiting;

  const excessHours = bookingDurationHours - freeAllowanceHours;
  // Floating-point epsilon guard (1e-9 hours ~ 0.0036 ms) so exact equality never bills an extra hour
  if (excessHours <= 1e-9) {
    return {
      freeAllowanceHours,
      extraHours: 0,
      extraTimeCharge: 0,
    };
  }

  const extraHours = Math.ceil(excessHours - 1e-9);
  const extraTimeCharge = extraHours * Math.max(0, extraTimeChargePerHour);

  return {
    freeAllowanceHours,
    extraHours,
    extraTimeCharge,
  };
}

/**
 * Core internal fare calculation engine.
 * Formula:
 *   Vehicle Base Fare
 * + (Google Maps Distance × Applicable Per-KM Rate)
 * + Internal Driver Beta (Round-Trip only)
 * + Internal Extra-Time Charge (Round-Trip only)
 * + Manual Adjustment (optional operator revision)
 *
 * Toll, parking, and state permit charges are NEVER added to this total.
 */
export function calculateInternalFare(
  params: PricingCalculationParams
): InternalFareBreakdown {
  const {
    vehicleCategory,
    tripType,
    distanceKm,
    drivingDurationMinutes,
    pickupDate,
    pickupTime,
    dropDate,
    dropTime,
    tariffs,
    manualAdjustment = 0,
  } = params;

  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    throw new Error('Route distance must be a non-negative number.');
  }
  if (!Number.isFinite(drivingDurationMinutes) || drivingDurationMinutes < 0) {
    throw new Error('Driving duration must be a non-negative number.');
  }

  const bookingDurationHours = calculateBookingDurationHours(
    pickupDate,
    pickupTime,
    dropDate,
    dropTime
  );

  const vehicleSet = vehicleCategory === 'SEDAN' ? tariffs.sedan : tariffs.suv;

  let baseFare = 0;
  let perKmRate = 0;
  let driverBeta = 0;

  if (tripType === 'LOCAL') {
    baseFare = vehicleSet.local.baseFare;
    perKmRate = vehicleSet.local.perKmRate;
    driverBeta = 0;
  } else if (tripType === 'OUTSTATION_ONE_WAY') {
    baseFare = vehicleSet.outstationOneWay.baseFare;
    perKmRate = vehicleSet.outstationOneWay.perKmRate;
    driverBeta = 0;
  } else {
    baseFare = vehicleSet.outstationRoundTrip.baseFare;
    perKmRate = vehicleSet.outstationRoundTrip.perKmRate;
    driverBeta = vehicleSet.outstationRoundTrip.driverBeta;
  }

  // Distance is already exact road distance (for round-trip, full origin->drop->origin route).
  // Never double distance here.
  const billableDistanceKm = Math.round(distanceKm * 100) / 100;
  const distanceFare = Math.round(billableDistanceKm * perKmRate);

  const drivingDurationHours = drivingDurationMinutes / 60;
  const { freeAllowanceHours, extraHours, extraTimeCharge } =
    calculateRoundTripExtraTime({
      tripType,
      drivingDurationHours,
      bookingDurationHours,
      freeWaitingAllowanceHours: tariffs.freeWaitingAllowanceHours,
      extraTimeChargePerHour: tariffs.extraTimeChargePerHour,
    });

  const computedSubtotal = Math.round(
    baseFare + distanceFare + driverBeta + extraTimeCharge
  );
  const cleanAdjustment = Math.round(Number.isFinite(manualAdjustment) ? manualAdjustment : 0);
  const finalQuotedAmount = Math.max(0, computedSubtotal + cleanAdjustment);

  return {
    baseFare,
    perKmRate,
    billableDistanceKm,
    distanceFare,
    driverBeta,
    drivingDurationHours: Math.round(drivingDurationHours * 100) / 100,
    freeAllowanceHours: Math.round(freeAllowanceHours * 100) / 100,
    bookingDurationHours: Math.round(bookingDurationHours * 100) / 100,
    extraHours,
    extraTimeCharge,
    computedSubtotal,
    manualAdjustment: cleanAdjustment,
    finalQuotedAmount,
  };
}

/**
 * Builds RouteMetrics from an operator-entered approximate distance (km)
 * so fares are calculated directly using the applicable per-km tariff without
 * requiring a live route API call.
 * If estDrivingHours is not provided, estimates driving duration at ~45 km/h
 * (minimum 30 minutes) so round-trip dynamic free-time rules remain accurate.
 */
export function buildApproximateRouteMetrics(params: {
  approxDistanceKm: number;
  estDrivingHours?: number;
  tripType: TripType;
  pickup?: PlaceSelection;
  drop?: PlaceSelection;
}): RouteMetrics {
  const { approxDistanceKm, estDrivingHours, tripType, pickup, drop } = params;
  if (!Number.isFinite(approxDistanceKm) || approxDistanceKm <= 0) {
    throw new Error('Approximate distance must be greater than 0 km.');
  }

  const roundedKm = Math.round(approxDistanceKm * 100) / 100;
  const resolvedHours =
    typeof estDrivingHours === 'number' &&
    Number.isFinite(estDrivingHours) &&
    estDrivingHours > 0
      ? estDrivingHours
      : Math.max(0.5, Math.round((roundedKm / 45) * 4) / 4);

  const durationMinutes = Math.max(1, Math.round(resolvedHours * 60));

  return {
    distanceMeters: Math.round(roundedKm * 1000),
    distanceKm: roundedKm,
    durationSeconds: durationMinutes * 60,
    durationMinutes,
    encodedPolyline: '',
    originLatLng:
      pickup && typeof pickup.lat === 'number' && typeof pickup.lng === 'number'
        ? { lat: pickup.lat, lng: pickup.lng }
        : undefined,
    destinationLatLng:
      drop && typeof drop.lat === 'number' && typeof drop.lng === 'number'
        ? { lat: drop.lat, lng: drop.lng }
        : undefined,
    isCompleteRoundTripRoute: tripType === 'OUTSTATION_ROUND_TRIP',
    tollEstimate: null,
    source: 'manual_distance',
  };
}

/**
 * Strips ALL internal pricing fields so customer-facing screens, PDF documents,
 * and WhatsApp messages strictly receive ONLY the consolidated quotation price.
 */
export function toCustomerFacingQuotation(
  record: QuotationRecord,
  disclaimer: string = CUSTOMER_DISCLAIMER
): CustomerFacingQuotation {
  return {
    quotationNumber: record.quotationNumber,
    quotationDate: record.createdAt,
    customerName: record.customerName,
    customerMobile: record.customerMobile,
    pickupAddress: record.pickup.address,
    dropAddress: record.drop.address,
    pickupDate: record.pickupDate,
    pickupTime: record.pickupTime,
    dropDate: record.dropDate,
    dropTime: record.dropTime,
    vehicleCategory: record.vehicleCategory,
    tripType: record.tripType,
    distanceKm: record.route.distanceKm,
    drivingDurationMinutes: record.route.durationMinutes,
    finalQuotedAmount: record.finalQuotedAmount,
    disclaimer,
  };
}

export function formatTripTypeLabel(tripType: TripType): string {
  switch (tripType) {
    case 'LOCAL':
      return 'Local';
    case 'OUTSTATION_ONE_WAY':
      return 'Outstation One-Way';
    case 'OUTSTATION_ROUND_TRIP':
      return 'Outstation Round-Trip';
  }
}

export function formatVehicleLabel(vehicle: VehicleCategory): string {
  return vehicle === 'SEDAN' ? 'Sedan' : 'SUV';
}

export function formatINR(amount: number, symbol = '₹'): string {
  return `${symbol}${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatDurationMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins} min`;
  if (mins === 0) return `${hrs} hr${hrs === 1 ? '' : 's'}`;
  return `${hrs} hr${hrs === 1 ? '' : 's'} ${mins} min`;
}

export function formatDisplayDateTime(dateStr: string, timeStr: string): string {
  if (!dateStr || !timeStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if ([y, m, d, hh, mm].some(Number.isNaN)) return `${dateStr} ${timeStr}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const minPad = String(mm).padStart(2, '0');
  const dayPad = String(d).padStart(2, '0');
  return `${dayPad} ${months[m - 1]} ${y}, ${h12}:${minPad} ${period}`;
}
