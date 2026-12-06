import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_TARIFF_CONFIG,
  calculateInternalFare,
} from '../engine/pricing';
import { buildWhatsAppMessage, buildWhatsAppShareUrl } from './whatsapp';
import type { QuotationRecord } from '../types/quotation';

test('WhatsApp message contains required quotation fields and ZERO internal pricing details', () => {
  const breakdown = calculateInternalFare({
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    distanceKm: 200,
    drivingDurationMinutes: 240,
    pickupDate: '2026-12-15',
    pickupTime: '08:00',
    dropDate: '2026-12-15',
    dropTime: '15:00',
    tariffs: DEFAULT_TARIFF_CONFIG,
  });

  const record: QuotationRecord = {
    id: 'test-1',
    quotationNumber: 'QS-20261215-007',
    createdAt: '2026-12-15T07:00:00.000Z',
    updatedAt: '2026-12-15T07:00:00.000Z',
    customerName: 'Vikram Menon',
    customerMobile: '+91 98450 12345',
    pickup: { address: 'Indiranagar, Bengaluru' },
    drop: { address: 'Mysuru Palace, Mysuru' },
    pickupDate: '2026-12-15',
    pickupTime: '08:00',
    dropDate: '2026-12-15',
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
        amount: 320,
        formatted: '₹320',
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

  const msg = buildWhatsAppMessage(record, DEFAULT_COMPANY_SETTINGS);

  assert.ok(msg.includes('get Quotes – TRAVEL QUOTATION'));
  assert.ok(msg.includes('Dear Vikram Menon,'));
  assert.ok(msg.includes('Pickup: Indiranagar, Bengaluru'));
  assert.ok(msg.includes('Destination: Mysuru Palace, Mysuru'));
  assert.ok(msg.includes('Vehicle: Sedan'));
  assert.ok(msg.includes('Trip Type: Outstation Round-Trip'));
  assert.ok(msg.includes('Total Quoted Fare: ₹3,950'));
  assert.ok(
    msg.includes(
      'Toll, parking and state permit charges are extra and payable separately as applicable.'
    )
  );

  // Privacy assertions — internal charges MUST NEVER appear
  const lower = msg.toLowerCase();
  assert.equal(lower.includes('driver beta'), false);
  assert.equal(lower.includes('base fare'), false);
  assert.equal(lower.includes('per km'), false);
  assert.equal(lower.includes('extra-time'), false);
  assert.equal(lower.includes('waiting charge'), false);
  assert.equal(msg.includes('2,800'), false);
  assert.equal(msg.includes('₹500'), false);
  assert.equal(msg.includes('₹150'), false);

  const shareUrl = buildWhatsAppShareUrl(record, DEFAULT_COMPANY_SETTINGS);
  assert.ok(shareUrl.startsWith('https://wa.me/919845012345?text='));
});
