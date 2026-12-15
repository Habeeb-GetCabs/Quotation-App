import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOMER_DISCLAIMER,
  DEFAULT_TARIFF_CONFIG,
  buildApproximateRouteMetrics,
  calculateBookingDurationHours,
  calculateInternalFare,
  calculateRoundTripExtraTime,
  toCustomerFacingQuotation,
} from './pricing';
import type { QuotationRecord } from '../types/quotation';

test('1. Sedan Local calculation (base ₹80 + ₹28/km, no driver beta, no extra time)', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'LOCAL',
    distanceKm: 25,
    drivingDurationMinutes: 60,
    pickupDate: '2026-12-10',
    pickupTime: '09:00',
    dropDate: '2026-12-10',
    dropTime: '18:00', // 9 hours booking — extra time MUST NOT apply to Local
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 80);
  assert.equal(res.perKmRate, 28);
  assert.equal(res.distanceFare, 700);
  assert.equal(res.driverBeta, 0);
  assert.equal(res.extraHours, 0);
  assert.equal(res.extraTimeCharge, 0);
  assert.equal(res.finalQuotedAmount, 780);
});

test('2. Sedan Outstation One-Way calculation (base ₹300 + ₹28/km, no driver beta, no extra time)', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ONE_WAY',
    distanceKm: 150,
    drivingDurationMinutes: 180,
    pickupDate: '2026-12-10',
    pickupTime: '06:00',
    dropDate: '2026-12-10',
    dropTime: '16:00', // 10 hours booking — extra time MUST NOT apply to One-Way
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 300);
  assert.equal(res.perKmRate, 28);
  assert.equal(res.distanceFare, 4200);
  assert.equal(res.driverBeta, 0);
  assert.equal(res.extraTimeCharge, 0);
  assert.equal(res.finalQuotedAmount, 4500);
});

test('3. Sedan Outstation Round-Trip calculation (base ₹500 + ₹14/km + driver beta + extra time)', () => {
  // Matches exact business example from spec:
  // Base ₹500 + 200km * ₹14 (₹2800) + Driver Beta ₹500 + 1 extra hr (₹150) = ₹3,950
  const res = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 200,
    drivingDurationMinutes: 240, // 4 hours driving -> 6 hours free allowance
    pickupDate: '2026-12-10',
    pickupTime: '08:00',
    dropDate: '2026-12-10',
    dropTime: '15:00', // 7 hours booking -> 1 extra hour -> ₹150
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 500);
  assert.equal(res.perKmRate, 14);
  assert.equal(res.distanceFare, 2800);
  assert.equal(res.driverBeta, 500);
  assert.equal(res.freeAllowanceHours, 6);
  assert.equal(res.extraHours, 1);
  assert.equal(res.extraTimeCharge, 150);
  assert.equal(res.finalQuotedAmount, 3950);
});

test('4. SUV Local calculation (base ₹100 + ₹45/km)', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SUV',
    tripType: 'LOCAL',
    distanceKm: 20,
    drivingDurationMinutes: 45,
    pickupDate: '2026-12-10',
    pickupTime: '10:00',
    dropDate: '2026-12-10',
    dropTime: '14:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 100);
  assert.equal(res.perKmRate, 45);
  assert.equal(res.distanceFare, 900);
  assert.equal(res.driverBeta, 0);
  assert.equal(res.extraTimeCharge, 0);
  assert.equal(res.finalQuotedAmount, 1000);
});

test('5. SUV Outstation One-Way calculation (base ₹340 + ₹45/km)', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SUV',
    tripType: 'OUTSTATION_ONE_WAY',
    distanceKm: 120,
    drivingDurationMinutes: 150,
    pickupDate: '2026-12-10',
    pickupTime: '07:00',
    dropDate: '2026-12-10',
    dropTime: '13:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 340);
  assert.equal(res.perKmRate, 45);
  assert.equal(res.distanceFare, 5400);
  assert.equal(res.driverBeta, 0);
  assert.equal(res.extraTimeCharge, 0);
  assert.equal(res.finalQuotedAmount, 5740);
});

test('6. SUV Outstation Round-Trip calculation (base ₹500 common + ₹20/km + driver beta)', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SUV',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 300,
    drivingDurationMinutes: 360, // 6h driving -> 8h free
    pickupDate: '2026-12-10',
    pickupTime: '06:00',
    dropDate: '2026-12-10',
    dropTime: '14:00', // 8h booking -> 0 extra
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.baseFare, 500);
  assert.equal(res.perKmRate, 20);
  assert.equal(res.distanceFare, 6000);
  assert.equal(res.driverBeta, 600);
  assert.equal(res.extraTimeCharge, 0);
  assert.equal(res.finalQuotedAmount, 7100);
});

test('7. Round-Trip Dynamic Free-Time Examples 1 to 4 from specification', () => {
  // Example 1: Driving 4h -> Free 6h -> Booking 7h -> ₹150
  const ex1 = calculateRoundTripExtraTime({
    tripType: 'OUTSTATION_ROUND_TRIP',
    drivingDurationHours: 4,
    bookingDurationHours: 7,
    freeWaitingAllowanceHours: 2,
    extraTimeChargePerHour: 150,
  });
  assert.equal(ex1.freeAllowanceHours, 6);
  assert.equal(ex1.extraHours, 1);
  assert.equal(ex1.extraTimeCharge, 150);

  // Example 2: Driving 8h -> Free 10h -> Booking 10h -> ₹0
  const ex2 = calculateRoundTripExtraTime({
    tripType: 'OUTSTATION_ROUND_TRIP',
    drivingDurationHours: 8,
    bookingDurationHours: 10,
    freeWaitingAllowanceHours: 2,
    extraTimeChargePerHour: 150,
  });
  assert.equal(ex2.freeAllowanceHours, 10);
  assert.equal(ex2.extraHours, 0);
  assert.equal(ex2.extraTimeCharge, 0);

  // Example 3: Driving 8h -> Free 10h -> Booking 11h -> ₹150
  const ex3 = calculateRoundTripExtraTime({
    tripType: 'OUTSTATION_ROUND_TRIP',
    drivingDurationHours: 8,
    bookingDurationHours: 11,
    freeWaitingAllowanceHours: 2,
    extraTimeChargePerHour: 150,
  });
  assert.equal(ex3.freeAllowanceHours, 10);
  assert.equal(ex3.extraHours, 1);
  assert.equal(ex3.extraTimeCharge, 150);

  // Example 4: Driving 3h -> Free 5h -> Booking 8h -> ₹450
  const ex4 = calculateRoundTripExtraTime({
    tripType: 'OUTSTATION_ROUND_TRIP',
    drivingDurationHours: 3,
    bookingDurationHours: 8,
    freeWaitingAllowanceHours: 2,
    extraTimeChargePerHour: 150,
  });
  assert.equal(ex4.freeAllowanceHours, 5);
  assert.equal(ex4.extraHours, 3);
  assert.equal(ex4.extraTimeCharge, 450);
});

test('8. Started-hour ceiling behavior (e.g., 15 minutes over free allowance bills 1 full hour)', () => {
  const res = calculateRoundTripExtraTime({
    tripType: 'OUTSTATION_ROUND_TRIP',
    drivingDurationHours: 4, // Free = 6h
    bookingDurationHours: 6.25, // 15 mins over
    freeWaitingAllowanceHours: 2,
    extraTimeChargePerHour: 150,
  });
  assert.equal(res.extraHours, 1);
  assert.equal(res.extraTimeCharge, 150);
});

test('9. Overnight & multi-day booking duration calculation', () => {
  // 22:00 Dec 10 to 09:30 Dec 11 = 11.5 hours
  const hours = calculateBookingDurationHours(
    '2026-12-10',
    '22:00',
    '2026-12-11',
    '09:30'
  );
  assert.equal(hours, 11.5);

  const res = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 280,
    drivingDurationMinutes: 360, // 6h driving -> 8h free
    pickupDate: '2026-12-10',
    pickupTime: '22:00',
    dropDate: '2026-12-11',
    dropTime: '09:30', // 11.5h -> 3.5h excess -> ceil = 4h -> ₹600
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  assert.equal(res.bookingDurationHours, 11.5);
  assert.equal(res.extraHours, 4);
  assert.equal(res.extraTimeCharge, 600);
});

test('10. Manual quotation adjustment modifies final amount without altering computed subtotal', () => {
  const res = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'LOCAL',
    distanceKm: 10,
    drivingDurationMinutes: 30,
    pickupDate: '2026-12-10',
    pickupTime: '09:00',
    dropDate: '2026-12-10',
    dropTime: '10:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
    manualAdjustment: -60,
  });

  assert.equal(res.computedSubtotal, 360);
  assert.equal(res.manualAdjustment, -60);
  assert.equal(res.finalQuotedAmount, 300);
});

test('11. Rejects drop date/time earlier than pickup date/time', () => {
  assert.throws(() => {
    calculateBookingDurationHours('2026-12-11', '10:00', '2026-12-10', '09:00');
  }, /Drop date and time must be after pickup date and time/);
});

test('12. Customer-facing quotation sanitizer NEVER exposes internal pricing fields', () => {
  const breakdown = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 200,
    drivingDurationMinutes: 240,
    pickupDate: '2026-12-10',
    pickupTime: '08:00',
    dropDate: '2026-12-10',
    dropTime: '15:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  const record: QuotationRecord = {
    id: 'q-1',
    quotationNumber: 'QS-20261210-001',
    createdAt: '2026-12-10T08:00:00.000Z',
    updatedAt: '2026-12-10T08:00:00.000Z',
    customerName: 'Ananya Rao',
    customerMobile: '+91 98765 43210',
    pickup: { address: 'Bengaluru, Karnataka' },
    drop: { address: 'Mysuru, Karnataka' },
    pickupDate: '2026-12-10',
    pickupTime: '08:00',
    dropDate: '2026-12-10',
    dropTime: '15:00',
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    route: {
      distanceMeters: 200000,
      distanceKm: 200,
      durationSeconds: 14400,
      durationMinutes: 240,
      encodedPolyline: '',
      isCompleteRoundTripRoute: true,
      tollEstimate: {
        currencyCode: 'INR',
        amount: 340,
        formatted: '₹340',
        available: true,
      },
      source: 'google_routes_api',
    },
    internalBreakdown: breakdown,
    tariffSnapshot: DEFAULT_TARIFF_CONFIG,
    finalQuotedAmount: breakdown.finalQuotedAmount,
    manualAdjustment: 0,
    notes: '',
    status: 'SAVED',
  };

  const customerView = toCustomerFacingQuotation(record);
  const serialized = JSON.stringify(customerView);

  assert.equal(customerView.finalQuotedAmount, 3950);
  assert.equal(customerView.disclaimer, CUSTOMER_DISCLAIMER);
  assert.equal(serialized.includes('driverBeta'), false);
  assert.equal(serialized.includes('baseFare'), false);
  assert.equal(serialized.includes('perKmRate'), false);
  assert.equal(serialized.includes('extraTimeCharge'), false);
  assert.equal(serialized.includes('tariffSnapshot'), false);
  // Toll must NEVER be added into finalQuotedAmount
  assert.equal(customerView.finalQuotedAmount, 3950);
});

test('13. Optional Approx. Distance (km) calculates exact per-km fare and supports round-trip duration', () => {
  const localRoute = buildApproximateRouteMetrics({
    approxDistanceKm: 50,
    tripType: 'LOCAL',
  });
  assert.equal(localRoute.distanceKm, 50);
  assert.equal(localRoute.source, 'manual_distance');

  const localFare = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'LOCAL',
    distanceKm: localRoute.distanceKm,
    drivingDurationMinutes: localRoute.durationMinutes,
    pickupDate: '2026-12-16',
    pickupTime: '09:00',
    dropDate: '2026-12-16',
    dropTime: '12:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
  });
  // Sedan Local: ₹80 + (50 * ₹28) = ₹1,480
  assert.equal(localFare.finalQuotedAmount, 1480);

  const rtRoute = buildApproximateRouteMetrics({
    approxDistanceKm: 200,
    estDrivingHours: 4,
    tripType: 'OUTSTATION_ROUND_TRIP',
  });
  assert.equal(rtRoute.durationMinutes, 240);
  assert.equal(rtRoute.isCompleteRoundTripRoute, true);

  const rtFare = calculateInternalFare({
    vehicleCategory: 'SUV',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: rtRoute.distanceKm,
    drivingDurationMinutes: rtRoute.durationMinutes,
    pickupDate: '2026-12-16',
    pickupTime: '08:00',
    dropDate: '2026-12-16',
    dropTime: '15:00', // 7h booking vs 6h free allowance => 1 extra hr (₹150)
    tariffs: DEFAULT_TARIFF_CONFIG,
  });
  // SUV Round-Trip: ₹500 base + (200 * ₹20 = ₹4,000) + ₹600 beta + ₹150 extra = ₹5,250
  assert.equal(rtFare.finalQuotedAmount, 5250);
});
