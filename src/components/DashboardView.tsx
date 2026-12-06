import React, { useMemo } from 'react';
import {
  ArrowRight,
  Car,
  Download,
  FileText,
  IndianRupee,
  Plus,
  Route,
} from 'lucide-react';
import {
  formatDisplayDateTime,
  formatINR,
  formatTripTypeLabel,
  formatVehicleLabel,
} from '../engine/pricing';
import { downloadQuotationPdf } from '../utils/pdfGenerator';
import type { CompanySettings, QuotationRecord } from '../types/quotation';

interface DashboardViewProps {
  quotations: QuotationRecord[];
  company: CompanySettings;
  onNewQuotation: () => void;
  onViewQuotation: (record: QuotationRecord) => void;
  onOpenHistory: () => void;
  onOpenTariffs: () => void;
}

export function DashboardView({
  quotations,
  company,
  onNewQuotation,
  onViewQuotation,
  onOpenHistory,
  onOpenTariffs,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const totalCount = quotations.length;
    const totalValue = quotations.reduce((sum, q) => sum + q.finalQuotedAmount, 0);
    const totalDistance = quotations.reduce((sum, q) => sum + q.route.distanceKm, 0);
    const sedanCount = quotations.filter((q) => q.vehicleCategory === 'SEDAN').length;
    const suvCount = quotations.filter((q) => q.vehicleCategory === 'SUV').length;
    const roundTripCount = quotations.filter(
      (q) => q.tripType === 'OUTSTATION_ROUND_TRIP'
    ).length;
    return {
      totalCount,
      totalValue,
      totalDistance,
      sedanCount,
      suvCount,
      roundTripCount,
    };
  }, [quotations]);

  const recentQuotations = quotations.slice(0, 6);
  const symbol = company.currencySymbol || '₹';

  return (
    <div className="space-y-8">
      {/* Top Executive Dispatch Banner */}
      <section className="bg-[#141517] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#F5B800] tracking-wide mb-2">
            {company.companyName} Dispatch Console
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white [text-wrap:balance]">
            Accurate road-distance taxi quotations in seconds
          </h1>
          <p className="text-sm sm:text-base text-neutral-300 mt-2.5 leading-relaxed">
            Compute live Google Maps road distance, dynamic round-trip free-time allowances, and consolidated customer quotes ready for PDF or WhatsApp delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onNewQuotation}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#141517] font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Quotation
          </button>
          <button
            type="button"
            onClick={onOpenTariffs}
            className="min-h-[48px] px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage Tariffs
          </button>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="Quotation metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5">
          <div className="flex items-center justify-between text-neutral-500 text-xs font-medium mb-3">
            <span>Total Quotations</span>
            <FileText className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="tabular-nums-mono text-2xl sm:text-3xl font-bold text-[#141517]">
            {stats.totalCount}
          </p>
          <p className="text-xs text-neutral-500 mt-1.5">
            {stats.roundTripCount} round-trip bookings
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5">
          <div className="flex items-center justify-between text-neutral-500 text-xs font-medium mb-3">
            <span>Quoted Value</span>
            <IndianRupee className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="tabular-nums-mono text-2xl sm:text-3xl font-bold text-[#141517]">
            {formatINR(stats.totalValue, symbol)}
          </p>
          <p className="text-xs text-neutral-500 mt-1.5">
            Consolidated customer totals
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5">
          <div className="flex items-center justify-between text-neutral-500 text-xs font-medium mb-3">
            <span>Quoted Distance</span>
            <Route className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="tabular-nums-mono text-2xl sm:text-3xl font-bold text-[#141517]">
            {stats.totalDistance.toFixed(0)}{' '}
            <span className="text-sm font-normal text-neutral-500">km</span>
          </p>
          <p className="text-xs text-neutral-500 mt-1.5">
            Google Maps road routes
          </p>
        </div>

        <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5">
          <div className="flex items-center justify-between text-neutral-500 text-xs font-medium mb-3">
            <span>Fleet Split</span>
            <Car className="w-4 h-4 text-neutral-400" />
          </div>
          <p className="tabular-nums-mono text-2xl sm:text-3xl font-bold text-[#141517]">
            {stats.sedanCount} / {stats.suvCount}
          </p>
          <p className="text-xs text-neutral-500 mt-1.5">
            Sedan · SUV quotations
          </p>
        </div>
      </section>

      {/* Recent Quotations Table */}
      <section className="bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[#141517]">
              Recent Quotations
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Select any record to inspect, edit, or export a customer PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-sm font-medium text-[#141517] hover:text-neutral-600 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {recentQuotations.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#141517]">
              No quotations saved yet
            </p>
            <p className="text-xs text-neutral-500 mt-1 mb-5">
              Create your first quotation to calculate road distance and generate a shareable PDF.
            </p>
            <button
              type="button"
              onClick={onNewQuotation}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#141517] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Quotation
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E5E0] text-xs font-medium text-neutral-500 bg-[#FAFAF8]">
                  <th className="py-3 px-5">Ref & Customer</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4 hidden md:table-cell">Schedule</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Category</th>
                  <th className="py-3 px-4 text-right">Quoted Fare</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEFEA] text-sm">
                {recentQuotations.map((q) => (
                  <tr
                    key={q.id}
                    className="hover:bg-[#FAFAF8] transition-colors"
                  >
                    <td className="py-3.5 px-5 align-top">
                      <button
                        type="button"
                        onClick={() => onViewQuotation(q)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-semibold text-[#141517] group-hover:underline">
                          {q.customerName}
                        </div>
                        <div className="tabular-nums-mono text-xs text-neutral-500 mt-0.5">
                          {q.quotationNumber}
                        </div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-[260px]">
                      <div className="font-medium text-[#141517] truncate">
                        {q.pickup.mainText || q.pickup.address}
                      </div>
                      <div className="text-xs text-neutral-500 truncate mt-0.5">
                        to {q.drop.mainText || q.drop.address}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top hidden md:table-cell text-xs text-neutral-600 whitespace-nowrap">
                      <div>{formatDisplayDateTime(q.pickupDate, q.pickupTime)}</div>
                      <div className="text-neutral-400 mt-0.5">
                        {q.route.distanceKm.toFixed(1)} km
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top hidden sm:table-cell text-xs text-neutral-600 whitespace-nowrap">
                      <span className="font-medium text-[#141517]">
                        {formatVehicleLabel(q.vehicleCategory)}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-neutral-300">
                        ·
                      </span>
                      <span>{formatTripTypeLabel(q.tripType)}</span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right tabular-nums-mono font-bold text-[#141517] whitespace-nowrap">
                      {formatINR(q.finalQuotedAmount, symbol)}
                    </td>
                    <td className="py-3.5 px-5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewQuotation(q)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#141517] transition-colors cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadQuotationPdf(q, company)}
                          aria-label={`Download PDF for ${q.quotationNumber}`}
                          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-neutral-600 hover:text-[#141517] transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
