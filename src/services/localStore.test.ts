import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidCompanySettings,
  isValidQuotationList,
  isValidTariffConfig,
  localStore,
} from './localStore';
import { DEFAULT_COMPANY_SETTINGS, DEFAULT_TARIFF_CONFIG } from '../engine/pricing';

test('Response shape validators reject empty objects and HTML-fallback artifacts', () => {
  assert.equal(isValidTariffConfig({}), false);
  assert.equal(isValidTariffConfig(null), false);
  assert.equal(isValidTariffConfig(DEFAULT_TARIFF_CONFIG), true);

  assert.equal(isValidCompanySettings({}), false);
  assert.equal(isValidCompanySettings(DEFAULT_COMPANY_SETTINGS), true);

  assert.equal(isValidQuotationList({}), false);
  assert.equal(isValidQuotationList('<html></html>'), false);
  assert.equal(isValidQuotationList([]), true);
});

test('localStore provides full offline CRUD for Android APK without Express backend', () => {
  localStore.resetForTests();

  const tariffs = localStore.getTariffs();
  assert.equal(tariffs.sedan.local.baseFare, 80);
  assert.equal(tariffs.suv.outstationRoundTrip.baseFare, 500);

  const settings = localStore.getSettings();
  assert.equal(settings.companyName, 'get Quotes');

  const initialQuotes = localStore.getQuotations();
  assert.equal(initialQuotes.length, 3);

  const savedSettings = localStore.saveSettings({
    ...settings,
    contactNumber: '+91 90000 11111',
  });
  assert.equal(savedSettings.contactNumber, '+91 90000 11111');
  assert.equal(localStore.getSettings().contactNumber, '+91 90000 11111');

  const created = localStore.createQuotation({
    customerName: 'Offline Android Customer',
    customerMobile: '+91 98888 77777',
    pickup: initialQuotes[0].pickup,
    drop: initialQuotes[0].drop,
    pickupDate: '2026-12-20',
    pickupTime: '08:00',
    dropDate: '2026-12-20',
    dropTime: '16:00',
    vehicleCategory: 'SEDAN',
    tripType: 'LOCAL',
    route: initialQuotes[0].route,
    internalBreakdown: initialQuotes[0].internalBreakdown,
    tariffSnapshot: tariffs,
    finalQuotedAmount: 1450,
    manualAdjustment: 0,
    notes: '',
    status: 'SAVED',
  });

  assert.ok(created.quotationNumber.startsWith('GQ-'));
  assert.equal(localStore.getQuotations().length, 4);

  const updated = localStore.updateQuotation(created.id, { finalQuotedAmount: 1600 });
  assert.equal(updated.finalQuotedAmount, 1600);

  localStore.deleteQuotation(created.id);
  assert.equal(localStore.getQuotations().length, 3);
});
