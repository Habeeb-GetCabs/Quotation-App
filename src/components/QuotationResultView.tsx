import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  EyeOff,
  Loader2,
  MessageCircle,
  RefreshCw,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CUSTOMER_DISCLAIMER,
  formatDisplayDateTime,
  formatDurationMinutes,
  formatINR,
  formatTripTypeLabel,
  formatVehicleLabel,
  toCustomerFacingQuotation,
} from '../engine/pricing';
import { createQuotationPdfBlob, downloadQuotationPdf } from '../utils/pdfGenerator';
import { buildWhatsAppMessage, buildWhatsAppShareUrl } from '../utils/whatsapp';
import { RouteMapPreview } from './RouteMapPreview';
import type { CompanySettings, QuotationRecord } from '../types/quotation';

interface QuotationResultViewProps {
  record: QuotationRecord;
  isUnsavedDraft: boolean;
  company: CompanySettings;
  isSaving: boolean;
  isRecalculating: boolean;
  onSave: (updated: QuotationRecord) => Promise<void>;
  onEdit: () => void;
  onRecalculate: () => Promise<void>;
  onManualAdjustChange: (adjustment: number) => void;
  onBack: () => void;
}

export function QuotationResultView({
  record,
  isUnsavedDraft,
  company,
  isSaving,
  isRecalculating,
  onSave,
  onEdit,
  onRecalculate,
  onManualAdjustChange,
  onBack,
}: QuotationResultViewProps) {
  const [showInternalPanel, setShowInternalPanel] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [adjustInput, setAdjustInput] = useState<string>(
    String(record.manualAdjustment || 0)
  );
  const [overrideTotalInput, setOverrideTotalInput] = useState<string>(
    String(record.finalQuotedAmount)
  );

  // Strictly sanitized customer-facing projection
  const customerQuote = useMemo(
    () =>
      toCustomerFacingQuotation(
        record,
        company.disclaimerText || CUSTOMER_DISCLAIMER
      ),
    [record, company.disclaimerText]
  );

  const symbol = company.currencySymbol || '₹';
  const whatsappMessage = useMemo(
    () => buildWhatsAppMessage(record, company),
    [record, company]
  );
  const whatsappUrl = useMemo(
    () => buildWhatsAppShareUrl(record, company),
    [record, company]
  );

  const handleSaveClick = async () => {
    setSaveNotice(null);
    await onSave(record);
    setSaveNotice('Quotation saved to history.');
    window.setTimeout(() => setSaveNotice(null), 3500);
  };

  const handleDownloadPdf = () => {
    const filename = downloadQuotationPdf(record, company);
    setPdfNotice(`Downloaded ${filename}`);
    window.setTimeout(() => setPdfNotice(null), 3500);
  };

  const handleNativeSharePdf = async () => {
    try {
      const { blob, filename } = createQuotationPdfBlob(record, company);
      const file = new File([blob], filename, { type: 'application/pdf' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `${company.companyName} Quotation ${customerQuote.quotationNumber}`,
          text: whatsappMessage,
          files: [file],
        });
        return;
      }
    } catch {
      // Fall through to WhatsApp preview dialog
    }
    setShowWhatsAppModal(true);
  };

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleApplyAdjustment = (nextAdjustment: number) => {
    const clean = Math.round(Number.isFinite(nextAdjustment) ? nextAdjustment : 0);
    setAdjustInput(String(clean));
    setOverrideTotalInput(
      String(Math.max(0, record.internalBreakdown.computedSubtotal + clean))
    );
    onManualAdjustChange(clean);
  };

  const handleApplyOverrideTotal = () => {
    const target = Number(overrideTotalInput);
    if (!Number.isFinite(target) || target < 0) return;
    const diff = Math.round(target) - record.internalBreakdown.computedSubtotal;
    handleApplyAdjustment(diff);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-sm font-medium text-[#141517] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#141517]">
              Quotation Result
            </h1>
            <p className="text-xs text-neutral-500 tabular-nums-mono">
              {customerQuote.quotationNumber}
              {isUnsavedDraft ? ' · Unsaved Draft' : ' · Saved'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] text-sm font-medium text-[#141517] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => void onRecalculate()}
            disabled={isRecalculating}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] disabled:opacity-60 text-sm font-medium text-[#141517] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRecalculating ? 'animate-spin' : ''}`}
            />
            Recalculate
          </button>
        </div>
      </div>

      {(saveNotice || pdfNotice) && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{saveNotice || pdfNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Strictly Customer-Facing Consolidated Quotation */}
        <div className="lg:col-span-7 space-y-5">
          <article
            aria-label="Customer-facing quotation summary"
            data-testid="customer-quotation-card"
            className="bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden"
          >
            {/* Brand Header */}
            <div className="bg-[#141517] text-white px-6 py-5 border-b-4 border-[#F5B800] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {company.logoDataUrl && (
                  <img
                    src={company.logoDataUrl}
                    alt={`${company.companyName} logo`}
                    className="w-11 h-11 rounded-lg object-contain bg-white p-1"
                  />
                )}
                <div>
                  <div className="font-display text-lg font-extrabold tracking-tight">
                    {company.companyName}
                  </div>
                  <div className="text-xs text-neutral-300">
                    {company.pdfHeaderNote || 'Consolidated Travel Quotation'}
                  </div>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-[#F5B800] font-semibold">
                  Quotation Ref
                </div>
                <div className="tabular-nums-mono text-sm font-bold">
                  {customerQuote.quotationNumber}
                </div>
              </div>
            </div>

            {/* Consolidated Fare Hero (ONE Price Only) */}
            <div className="px-6 py-6 bg-[#FAFAF8] border-b border-[#E5E5E0] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-neutral-500">
                  Final Consolidated Quotation
                </p>
                <p
                  data-testid="customer-final-price"
                  className="tabular-nums-mono text-4xl sm:text-5xl font-extrabold text-[#141517] tracking-tight mt-1"
                >
                  {formatINR(customerQuote.finalQuotedAmount, symbol)}
                </p>
              </div>
              <div className="text-xs text-neutral-600 sm:text-right space-y-0.5">
                <div className="font-semibold text-[#141517]">
                  {formatVehicleLabel(customerQuote.vehicleCategory)} ·{' '}
                  {formatTripTypeLabel(customerQuote.tripType)}
                </div>
                <div className="tabular-nums-mono text-neutral-500">
                  {customerQuote.distanceKm.toFixed(1)} km ·{' '}
                  {formatDurationMinutes(customerQuote.drivingDurationMinutes)} est. drive
                </div>
              </div>
            </div>

            {/* Customer & Journey Details */}
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-[#EFEFEA]">
                <div>
                  <div className="text-xs text-neutral-500">Customer Name</div>
                  <div className="text-base font-semibold text-[#141517] mt-0.5">
                    {customerQuote.customerName}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Mobile Number</div>
                  <div className="text-sm font-medium text-[#141517] tabular-nums-mono mt-0.5">
                    {customerQuote.customerMobile || 'Not provided'}
                  </div>
                </div>
              </div>

              <div className="space-y-4 pb-5 border-b border-[#EFEFEA]">
                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-md bg-[#141517] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    A
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs text-neutral-500">Pickup Location</div>
                    <div className="text-sm font-semibold text-[#141517] mt-0.5">
                      {customerQuote.pickupAddress}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-md bg-[#F5B800] text-[#141517] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    B
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs text-neutral-500">Drop Location</div>
                    <div className="text-sm font-semibold text-[#141517] mt-0.5">
                      {customerQuote.dropAddress}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-[#EFEFEA]">
                <div>
                  <div className="text-xs text-neutral-500">Pickup Date & Time</div>
                  <div className="text-sm font-semibold text-[#141517] tabular-nums-mono mt-0.5">
                    {formatDisplayDateTime(
                      customerQuote.pickupDate,
                      customerQuote.pickupTime
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-neutral-500">Drop Date & Time</div>
                  <div className="text-sm font-semibold text-[#141517] tabular-nums-mono mt-0.5">
                    {formatDisplayDateTime(
                      customerQuote.dropDate,
                      customerQuote.dropTime
                    )}
                  </div>
                </div>
              </div>

              {/* Additional Charges Disclaimer */}
              <div className="rounded-xl bg-[#FEF9E7] border border-[#F5D673] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#7A4F00]">
                  Additional Charges (Payable Separately)
                </div>
                <p className="text-xs text-[#4D3408] leading-relaxed">
                  {customerQuote.disclaimer}
                </p>
                <p className="text-xs text-[#6B4B10] font-medium">
                  Toll: Extra · Parking: Extra · State Permit: Extra
                </p>
              </div>
            </div>
          </article>

          {/* Primary Actions Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => void handleSaveClick()}
              disabled={isSaving}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-[#141517] hover:bg-[#26282D] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isUnsavedDraft ? 'Save Quotation' : 'Update Quotation'}
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#141517] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>

            <button
              type="button"
              onClick={() => void handleNativeSharePdf()}
              className="min-h-[48px] px-4 py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              Share on WhatsApp
            </button>
          </div>
        </div>

        {/* Right: Map, Separate Toll Notice, Manual Adjustment, and Collapsed Internal Verification */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Route Map */}
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <h2 className="font-display font-semibold text-[#141517]">
                Route Overview
              </h2>
              <span className="tabular-nums-mono text-xs text-neutral-500">
                {record.route.isCompleteRoundTripRoute
                  ? 'Complete Round-Trip Route'
                  : 'One-Way Road Route'}
              </span>
            </div>
            <RouteMapPreview
              pickup={record.pickup}
              drop={record.drop}
              route={record.route}
              heightClass="h-[240px]"
            />

            {record.route.tollEstimate?.available && (
              <div className="rounded-xl bg-[#F7F7F5] border border-[#E5E5E0] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-neutral-600">
                  Approx. Google Maps Toll (Extra, not added)
                </span>
                <span className="tabular-nums-mono font-semibold text-[#141517]">
                  {record.route.tollEstimate.formatted}
                </span>
              </div>
            )}
          </div>

          {/* Operator Manual Quotation Adjustment */}
          {company.allowManualAdjustment && (
            <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141517]">
                <SlidersHorizontal className="w-4 h-4 text-neutral-500" />
                <h2>Manual Quotation Adjustment</h2>
              </div>
              <p className="text-xs text-neutral-500">
                Adjust the final quoted amount before saving or sharing. Only the final revised total is shown to the customer.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="qs-adjust-delta"
                    className="block text-xs font-medium text-neutral-600 mb-1"
                  >
                    Adjustment ({symbol})
                  </label>
                  <input
                    id="qs-adjust-delta"
                    type="number"
                    step="10"
                    value={adjustInput}
                    onChange={(e) => {
                      setAdjustInput(e.target.value);
                      const num = Number(e.target.value);
                      if (Number.isFinite(num)) {
                        handleApplyAdjustment(num);
                      }
                    }}
                    className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qs-override-total"
                    className="block text-xs font-medium text-neutral-600 mb-1"
                  >
                    Set Final Price ({symbol})
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="qs-override-total"
                      type="number"
                      min="0"
                      step="10"
                      value={overrideTotalInput}
                      onChange={(e) => setOverrideTotalInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono"
                    />
                    <button
                      type="button"
                      onClick={handleApplyOverrideTotal}
                      className="min-h-[42px] px-3 rounded-xl bg-[#141517] text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Operator-Only Collapsible Internal Audit Drawer (Default Hidden) */}
          <div className="bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowInternalPanel((prev) => !prev)}
              aria-expanded={showInternalPanel}
              className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#FAFAF8] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-neutral-500" />
                <div>
                  <div className="text-sm font-semibold text-[#141517]">
                    Internal Operator Calculation
                  </div>
                  <div className="text-xs text-neutral-500">
                    Hidden from customer PDF & WhatsApp
                  </div>
                </div>
              </div>
              {showInternalPanel ? (
                <ChevronUp className="w-4 h-4 text-neutral-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-neutral-500" />
              )}
            </button>

            {showInternalPanel && (
              <div className="px-5 pb-5 pt-2 border-t border-[#EFEFEA] space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Base Fare</span>
                  <span className="tabular-nums-mono font-medium text-[#141517]">
                    {formatINR(record.internalBreakdown.baseFare, symbol)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">
                    Distance ({record.internalBreakdown.billableDistanceKm.toFixed(1)} km ×{' '}
                    {symbol}
                    {record.internalBreakdown.perKmRate}/km)
                  </span>
                  <span className="tabular-nums-mono font-medium text-[#141517]">
                    {formatINR(record.internalBreakdown.distanceFare, symbol)}
                  </span>
                </div>
                {record.tripType === 'OUTSTATION_ROUND_TRIP' && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-neutral-600">Internal Driver Beta</span>
                      <span className="tabular-nums-mono font-medium text-[#141517]">
                        {formatINR(record.internalBreakdown.driverBeta, symbol)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-[#EFEFEA] space-y-1.5 text-neutral-500">
                      <div className="flex justify-between">
                        <span>Google Maps Drive Duration</span>
                        <span className="tabular-nums-mono">
                          {record.internalBreakdown.drivingDurationHours.toFixed(2)} hrs
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          Dynamic Free Allowance (Drive +{' '}
                          {record.tariffSnapshot.freeWaitingAllowanceHours}h)
                        </span>
                        <span className="tabular-nums-mono">
                          {record.internalBreakdown.freeAllowanceHours.toFixed(2)} hrs
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Manual Booking Duration</span>
                        <span className="tabular-nums-mono">
                          {record.internalBreakdown.bookingDurationHours.toFixed(2)} hrs
                        </span>
                      </div>
                      <div className="flex justify-between text-[#141517] font-medium">
                        <span>
                          Extra-Time Charge ({record.internalBreakdown.extraHours} hr ×{' '}
                          {symbol}
                          {record.tariffSnapshot.extraTimeChargePerHour})
                        </span>
                        <span className="tabular-nums-mono">
                          {formatINR(record.internalBreakdown.extraTimeCharge, symbol)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
                {record.internalBreakdown.manualAdjustment !== 0 && (
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Manual Adjustment</span>
                    <span className="tabular-nums-mono font-medium text-[#141517]">
                      {record.internalBreakdown.manualAdjustment > 0 ? '+' : ''}
                      {formatINR(record.internalBreakdown.manualAdjustment, symbol)}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-[#E5E5E0] flex justify-between text-sm font-bold text-[#141517]">
                  <span>Consolidated Quote</span>
                  <span className="tabular-nums-mono">
                    {formatINR(record.finalQuotedAmount, symbol)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* WhatsApp Share Dialog */}
      {showWhatsAppModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-modal-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E5E0] overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between">
              <h3
                id="wa-modal-title"
                className="font-display font-bold text-base text-[#141517]"
              >
                Share Quotation on WhatsApp
              </h3>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-neutral-500">
                Customer-safe message preview (internal fare components are automatically excluded):
              </p>
              <pre
                data-testid="whatsapp-message-preview"
                className="bg-[#F7F7F5] border border-[#E5E5E0] rounded-xl p-4 text-xs text-[#141517] whitespace-pre-wrap font-sans leading-relaxed max-h-64 overflow-y-auto"
              >
                {whatsappMessage}
              </pre>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyWhatsApp()}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] text-sm font-semibold text-[#141517] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {copiedMsg ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      Copied Message
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Message
                    </>
                  )}
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open WhatsApp
                </a>
              </div>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141517] hover:bg-[#26282D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download PDF Attachment to Send in WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
