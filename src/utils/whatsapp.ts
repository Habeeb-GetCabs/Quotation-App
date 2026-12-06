import {
  CUSTOMER_DISCLAIMER,
  formatDisplayDateTime,
  formatINR,
  formatTripTypeLabel,
  formatVehicleLabel,
  toCustomerFacingQuotation,
} from '../engine/pricing';
import type { CompanySettings, QuotationRecord } from '../types/quotation';

/**
 * Generates a strictly customer-safe WhatsApp quotation message.
 * Never includes base fare, per-km rates, driver beta, or extra-time charges.
 */
export function buildWhatsAppMessage(
  record: QuotationRecord,
  company: CompanySettings
): string {
  const safe = toCustomerFacingQuotation(
    record,
    company.disclaimerText || CUSTOMER_DISCLAIMER
  );
  const brand = (company.companyName || 'get Quotes').trim();
  const greeting = safe.customerName
    ? `Dear ${safe.customerName},`
    : 'Dear Customer,';
  const pickupDisplay = formatDisplayDateTime(safe.pickupDate, safe.pickupTime);
  const dropDisplay = formatDisplayDateTime(safe.dropDate, safe.dropTime);
  const amountDisplay = formatINR(
    safe.finalQuotedAmount,
    company.currencySymbol || '₹'
  );

  const lines = [
    `${brand} – TRAVEL QUOTATION`,
    `Quotation Ref: ${safe.quotationNumber}`,
    '',
    greeting,
    'Please find your travel quotation below.',
    '',
    `Pickup: ${safe.pickupAddress}`,
    `Destination: ${safe.dropAddress}`,
    `Pickup Date & Time: ${pickupDisplay}`,
    `Drop Date & Time: ${dropDisplay}`,
    `Vehicle: ${formatVehicleLabel(safe.vehicleCategory)}`,
    `Trip Type: ${formatTripTypeLabel(safe.tripType)}`,
    `Distance: ${safe.distanceKm.toFixed(1)} km`,
    `Total Quoted Fare: ${amountDisplay}`,
    '',
    `Note: ${safe.disclaimer}`,
    '',
    `Thank you for choosing ${brand}.`,
  ];

  if (company.contactNumber?.trim()) {
    lines.push(`Contact: ${company.contactNumber.trim()}`);
  }

  return lines.join('\n');
}

/**
 * Builds a direct WhatsApp share URL (https://wa.me/) pre-filled with the quotation message.
 */
export function buildWhatsAppShareUrl(
  record: QuotationRecord,
  company: CompanySettings
): string {
  const message = buildWhatsAppMessage(record, company);
  const digitsOnly = (record.customerMobile || '').replace(/[^\d]/g, '');
  const phonePrefix = digitsOnly.length >= 10 ? digitsOnly : '';
  const encoded = encodeURIComponent(message);
  return phonePrefix
    ? `https://wa.me/${phonePrefix}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
