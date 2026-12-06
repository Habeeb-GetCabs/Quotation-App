import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  formatDisplayDateTime,
  formatINR,
  formatTripTypeLabel,
  formatVehicleLabel,
} from '../engine/pricing';
import { downloadQuotationPdf } from '../utils/pdfGenerator';
import type {
  CompanySettings,
  QuotationRecord,
  TripType,
  VehicleCategory,
} from '../types/quotation';

interface QuotationHistoryViewProps {
  quotations: QuotationRecord[];
  company: CompanySettings;
  onView: (record: QuotationRecord) => void;
  onEdit: (record: QuotationRecord) => void;
  onDuplicate: (record: QuotationRecord) => void;
  onRecalculateWithCurrentTariffs: (record: QuotationRecord) => void;
  onDelete: (id: string) => Promise<void>;
  onNewQuotation: () => void;
}

export function QuotationHistoryView({
  quotations,
  company,
  onView,
  onEdit,
  onDuplicate,
  onRecalculateWithCurrentTariffs,
  onDelete,
  onNewQuotation,
}: QuotationHistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<'ALL' | VehicleCategory>('ALL');
  const [tripFilter, setTripFilter] = useState<'ALL' | TripType>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const symbol = company.currencySymbol || '₹';

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations.filter((item) => {
      if (vehicleFilter !== 'ALL' && item.vehicleCategory !== vehicleFilter) {
        return false;
      }
      if (tripFilter !== 'ALL' && item.tripType !== tripFilter) {
        return false;
      }
      if (dateFilter && item.pickupDate !== dateFilter && item.dropDate !== dateFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.quotationNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.customerMobile.toLowerCase().includes(q) ||
        item.pickup.address.toLowerCase().includes(q) ||
        item.drop.address.toLowerCase().includes(q) ||
        item.pickupDate.includes(q)
      );
    });
  }, [quotations, searchQuery, vehicleFilter, tripFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141517]">
            Quotation History
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Search saved quotations by reference ID, customer, phone, route, or travel date. Historical tariff snapshots are preserved.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewQuotation}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] text-[#141517] font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Quotation
        </button>
      </div>

      {/* Search & Filters */}
      <section className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <label htmlFor="qs-history-search" className="sr-only">
              Search quotations
            </label>
            <Search
              className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="qs-history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Ref ID, customer name, mobile, pickup or drop..."
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-[#FAFAF8] border border-[#D9D9D2] rounded-xl text-sm text-[#141517] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="qs-history-date" className="sr-only">
              Filter by travel date
            </label>
            <input
              id="qs-history-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by travel date"
              className="w-full min-h-[44px] px-3 py-2 bg-[#FAFAF8] border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <label htmlFor="qs-trip-filter" className="sr-only">
              Filter by trip type
            </label>
            <select
              id="qs-trip-filter"
              value={tripFilter}
              onChange={(e) => setTripFilter(e.target.value as 'ALL' | TripType)}
              className="w-full min-h-[44px] px-3 py-2 bg-[#FAFAF8] border border-[#D9D9D2] rounded-xl text-sm text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:bg-white"
            >
              <option value="ALL">All Trip Types</option>
              <option value="LOCAL">Local</option>
              <option value="OUTSTATION_ONE_WAY">Outstation One-Way</option>
              <option value="OUTSTATION_ROUND_TRIP">Outstation Round-Trip</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F2F2EE] rounded-xl">
            {(
              [
                { id: 'ALL', label: 'All Vehicles' },
                { id: 'SEDAN', label: 'Sedan' },
                { id: 'SUV', label: 'SUV' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setVehicleFilter(tab.id)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vehicleFilter === tab.id
                    ? 'bg-white text-[#141517] shadow-xs'
                    : 'text-neutral-600 hover:text-[#141517]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-neutral-500">
            <span className="tabular-nums-mono">
              Showing {filtered.length} of {quotations.length}
            </span>
            {(searchQuery || vehicleFilter !== 'ALL' || tripFilter !== 'ALL' || dateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setVehicleFilter('ALL');
                  setTripFilter('ALL');
                  setDateFilter('');
                }}
                className="font-semibold text-[#141517] underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Results List */}
      {filtered.length === 0 ? (
        <section className="bg-white border border-[#E5E5E0] rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-[#141517]">
            No matching quotations found
          </p>
          <p className="text-xs text-neutral-500 mt-1">
            Try clearing your search terms or create a new quotation.
          </p>
        </section>
      ) : (
        <div className="space-y-3" data-testid="quotation-history-list">
          {filtered.map((q) => (
            <article
              key={q.id}
              className="bg-white border border-[#E5E5E0] rounded-2xl p-5 hover:border-neutral-300 transition-colors"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-500">
                    <span className="tabular-nums-mono font-semibold text-[#141517]">
                      {q.quotationNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatVehicleLabel(q.vehicleCategory)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTripTypeLabel(q.tripType)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums-mono">
                      {q.route.distanceKm.toFixed(1)} km
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="font-display text-base font-bold text-[#141517]">
                      {q.customerName}
                    </h2>
                    {q.customerMobile && (
                      <span className="tabular-nums-mono text-xs text-neutral-500">
                        {q.customerMobile}
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-neutral-700 truncate">
                    {q.pickup.mainText || q.pickup.address}{' '}
                    <span className="text-neutral-400">→</span>{' '}
                    {q.drop.mainText || q.drop.address}
                  </p>

                  <p className="text-xs text-neutral-500 tabular-nums-mono">
                    Pickup: {formatDisplayDateTime(q.pickupDate, q.pickupTime)} · Drop:{' '}
                    {formatDisplayDateTime(q.dropDate, q.dropTime)}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#EFEFEA]">
                  <div className="text-left lg:text-right">
                    <div className="text-[11px] text-neutral-500">Quoted Price</div>
                    <div className="tabular-nums-mono text-2xl font-extrabold text-[#141517]">
                      {formatINR(q.finalQuotedAmount, symbol)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onView(q)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#141517] hover:bg-[#26282D] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      View
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(q)}
                      aria-label={`Edit ${q.quotationNumber}`}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#141517] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(q)}
                      aria-label={`Duplicate ${q.quotationNumber}`}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#141517] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => onRecalculateWithCurrentTariffs(q)}
                      title="Recalculate using latest active tariff settings"
                      aria-label={`Recalculate ${q.quotationNumber} with current tariffs`}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-xs font-medium text-[#141517] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reprice
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadQuotationPdf(q, company)}
                      aria-label={`Download PDF for ${q.quotationNumber}`}
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F7F7F5] text-neutral-700 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === q.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDelete(q.id);
                        }}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(q.id)}
                        aria-label={`Delete ${q.quotationNumber}`}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-xl border border-[#E5E5E0] bg-white hover:bg-red-50 hover:text-red-600 text-neutral-500 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
