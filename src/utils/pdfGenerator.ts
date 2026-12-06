import { jsPDF } from 'jspdf';
import {
  CUSTOMER_DISCLAIMER,
  formatDisplayDateTime,
  formatDurationMinutes,
  formatTripTypeLabel,
  formatVehicleLabel,
  toCustomerFacingQuotation,
} from '../engine/pricing';
import type { CompanySettings, QuotationRecord } from '../types/quotation';

function formatPdfCurrency(amount: number): string {
  // jsPDF Helvetica core font lacks the ₹ glyph; use "Rs." for crystal-clear rendering across all PDF viewers
  return `Rs. ${Math.round(amount).toLocaleString('en-IN')}`;
}

/**
 * Builds a clean, executive customer-facing PDF document for get Quotes.
 * Strictly strips all internal pricing calculations (base fare, per-km rate, driver beta, extra-time).
 */
export function createQuotationPdf(
  record: QuotationRecord,
  company: CompanySettings
): jsPDF {
  const safe = toCustomerFacingQuotation(
    record,
    company.disclaimerText || CUSTOMER_DISCLAIMER
  );
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // --- Header Band (Dark Charcoal + Signature Yellow Accent Rule) ---
  doc.setFillColor(20, 21, 23); // #141517
  doc.rect(0, 0, pageWidth, 42, 'F');

  doc.setFillColor(245, 184, 0); // #F5B800
  doc.rect(0, 42, pageWidth, 2.5, 'F');

  let titleStartX = margin;
  if (company.logoDataUrl && company.logoDataUrl.startsWith('data:image/')) {
    try {
      const format = company.logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(company.logoDataUrl, format, margin, 9, 22, 22);
      titleStartX = margin + 27;
    } catch {
      // Fallback to text wordmark if logo format is unsupported
    }
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(company.companyName || 'get Quotes', titleStartX, 19);

  doc.setTextColor(210, 214, 220);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(company.tagline || 'Executive Taxi & Outstation Travel', titleStartX, 26);

  if (company.contactNumber) {
    doc.text(`Phone: ${company.contactNumber}`, titleStartX, 33);
  }

  // Right header: Quotation Reference & Date
  doc.setTextColor(245, 184, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TRAVEL QUOTATION', pageWidth - margin, 16, { align: 'right' });

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(safe.quotationNumber, pageWidth - margin, 23, { align: 'right' });

  const dateObj = new Date(safe.quotationDate);
  const formattedQuoteDate = Number.isNaN(dateObj.getTime())
    ? safe.quotationDate.slice(0, 10)
    : dateObj.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
  doc.setTextColor(200, 204, 210);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Date: ${formattedQuoteDate}`, pageWidth - margin, 30, { align: 'right' });

  // --- Customer Details Section ---
  let y = 56;
  doc.setTextColor(100, 106, 115);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PREPARED FOR', margin, y);

  y += 6;
  doc.setTextColor(20, 21, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(safe.customerName || 'Valued Customer', margin, y);

  if (safe.customerMobile?.trim()) {
    y += 5.5;
    doc.setTextColor(75, 82, 92);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Mobile: ${safe.customerMobile.trim()}`, margin, y);
  }

  // Divider
  y += 7;
  doc.setDrawColor(229, 229, 224);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);

  // --- Journey Details Box ---
  y += 9;
  doc.setTextColor(100, 106, 115);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('JOURNEY SUMMARY', margin, y);

  y += 5;
  const boxStartY = y;
  const labelColWidth = 42;
  const valueColWidth = contentWidth - labelColWidth - 10;

  const rows: Array<[string, string]> = [
    ['Pickup Location', safe.pickupAddress],
    ['Drop Location', safe.dropAddress],
    ['Pickup Date & Time', formatDisplayDateTime(safe.pickupDate, safe.pickupTime)],
    ['Drop Date & Time', formatDisplayDateTime(safe.dropDate, safe.dropTime)],
    ['Vehicle Category', formatVehicleLabel(safe.vehicleCategory)],
    ['Trip Type', formatTripTypeLabel(safe.tripType)],
    ['Journey Distance', `${safe.distanceKm.toFixed(1)} km`],
    ['Estimated Drive Time', formatDurationMinutes(safe.drivingDurationMinutes)],
  ];

  // Measure height dynamically so multi-line addresses never clip
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  let totalRowsHeight = 6;
  const measuredRows = rows.map(([label, val]) => {
    const wrapped = doc.splitTextToSize(val || '—', valueColWidth) as string[];
    const rowHeight = Math.max(7.5, wrapped.length * 5.2 + 2.5);
    totalRowsHeight += rowHeight;
    return { label, wrapped, rowHeight };
  });

  doc.setFillColor(249, 249, 247);
  doc.setDrawColor(229, 229, 224);
  doc.roundedRect(margin, boxStartY, contentWidth, totalRowsHeight + 2, 3, 3, 'FD');

  let rowY = boxStartY + 7;
  measuredRows.forEach((row, idx) => {
    doc.setTextColor(95, 101, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(row.label, margin + 5, rowY);

    doc.setTextColor(20, 21, 23);
    doc.setFont('helvetica', idx < 2 ? 'bold' : 'normal');
    doc.setFontSize(10);
    doc.text(row.wrapped, margin + labelColWidth + 5, rowY);

    rowY += row.rowHeight;
    if (idx < measuredRows.length - 1) {
      doc.setDrawColor(238, 238, 233);
      doc.line(margin + 5, rowY - 4.2, pageWidth - margin - 5, rowY - 4.2);
    }
  });

  // --- Consolidated Quotation Price Card (SINGLE PRICE ONLY) ---
  y = boxStartY + totalRowsHeight + 12;
  doc.setFillColor(20, 21, 23);
  doc.roundedRect(margin, y, contentWidth, 30, 3.5, 3.5, 'F');

  doc.setTextColor(245, 184, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('CONSOLIDATED QUOTATION PRICE', margin + 8, y + 10.5);

  doc.setTextColor(205, 210, 218);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `${formatVehicleLabel(safe.vehicleCategory)}  |  ${formatTripTypeLabel(safe.tripType)}`,
    margin + 8,
    y + 18.5
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(formatPdfCurrency(safe.finalQuotedAmount), pageWidth - margin - 8, y + 19, {
    align: 'right',
  });

  // --- Additional Charges Disclaimer ---
  y += 38;
  doc.setFillColor(254, 249, 231);
  doc.setDrawColor(245, 214, 115);
  const disclaimerWrapped = doc.splitTextToSize(safe.disclaimer, contentWidth - 12) as string[];
  const disclaimerHeight = Math.max(22, disclaimerWrapped.length * 5 + 16);
  doc.roundedRect(margin, y, contentWidth, disclaimerHeight, 2.5, 2.5, 'FD');

  doc.setTextColor(138, 90, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ADDITIONAL CHARGES (EXTRA AS APPLICABLE)', margin + 6, y + 7.5);

  doc.setTextColor(70, 52, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(disclaimerWrapped, margin + 6, y + 13.5);
  doc.setFontSize(8.5);
  doc.text(
    'Toll: Extra   |   Parking: Extra   |   State Permit: Extra',
    margin + 6,
    y + disclaimerHeight - 4
  );

  // --- Footer / Company Contact Details ---
  const footerY = 266;
  doc.setDrawColor(229, 229, 224);
  doc.line(margin, footerY, pageWidth - margin, footerY);

  doc.setTextColor(20, 21, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(company.companyName || 'get Quotes', margin, footerY + 7);

  doc.setTextColor(95, 101, 110);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  if (company.address) {
    doc.text(company.address, margin, footerY + 12.5);
  }
  const contactBits = [company.contactNumber, company.secondaryPhone, company.email]
    .filter(Boolean)
    .join('  |  ');
  if (contactBits) {
    doc.text(contactBits, margin, footerY + 17.5);
  }
  if (company.pdfFooterNote) {
    doc.setFont('helvetica', 'italic');
    doc.text(company.pdfFooterNote, pageWidth - margin, footerY + 17.5, {
      align: 'right',
    });
  }

  return doc;
}

export function downloadQuotationPdf(
  record: QuotationRecord,
  company: CompanySettings
): string {
  const doc = createQuotationPdf(record, company);
  const safeName = (record.customerName || 'Customer')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 24);
  const filename = `${record.quotationNumber}_${safeName}.pdf`;
  doc.save(filename);
  return filename;
}

export function createQuotationPdfBlob(
  record: QuotationRecord,
  company: CompanySettings
): { blob: Blob; filename: string } {
  const doc = createQuotationPdf(record, company);
  const safeName = (record.customerName || 'Customer')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .slice(0, 24);
  const filename = `${record.quotationNumber}_${safeName}.pdf`;
  const blob = doc.output('blob');
  return { blob, filename };
}
