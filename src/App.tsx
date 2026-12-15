import React, { useCallback, useEffect, useState } from 'react';
import {
  Calculator,
  History,
  LayoutDashboard,
  Plus,
  Settings,
  Sliders,
} from 'lucide-react';
import {
  DEFAULT_COMPANY_SETTINGS,
  DEFAULT_TARIFF_CONFIG,
  calculateInternalFare,
} from './engine/pricing';
import { api } from './services/api';
import { AdminSettingsView } from './components/AdminSettingsView';
import { DashboardView } from './components/DashboardView';
import {
  NewQuotationForm,
  createDefaultFormInput,
} from './components/NewQuotationForm';
import { QuotationHistoryView } from './components/QuotationHistoryView';
import { QuotationResultView } from './components/QuotationResultView';
import { TariffSettingsView } from './components/TariffSettingsView';
import type {
  CompanySettings,
  QuotationFormInput,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
} from './types/quotation';

type NavSection = 'dashboard' | 'new' | 'result' | 'history' | 'tariffs' | 'admin';

const NAV_ITEMS: Array<{
  id: Exclude<NavSection, 'result'>;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
  { id: 'new', label: 'New Quotation', mobileLabel: 'Quote', icon: Calculator },
  { id: 'history', label: 'Quotation History', mobileLabel: 'History', icon: History },
  { id: 'tariffs', label: 'Tariff Settings', mobileLabel: 'Tariffs', icon: Sliders },
  { id: 'admin', label: 'Admin Settings', mobileLabel: 'Admin', icon: Settings },
];

function getBrandInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'GQ';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export default function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [tariffs, setTariffs] = useState<TariffConfig>(DEFAULT_TARIFF_CONFIG);
  const [company, setCompany] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(true);

  // Active form / result state
  const [formInitialInput, setFormInitialInput] = useState<QuotationFormInput>(
    () => createDefaultFormInput()
  );
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [activeResult, setActiveResult] = useState<QuotationRecord | null>(null);
  const [isUnsavedDraft, setIsUnsavedDraft] = useState(false);
  const [isSavingResult, setIsSavingResult] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setIsLoadingInitial(true);
    try {
      const [fetchedTariffs, fetchedSettings, fetchedQuotations] =
        await Promise.all([
          api.getTariffs(),
          api.getSettings(),
          api.getQuotations(),
        ]);
      setTariffs(fetchedTariffs || DEFAULT_TARIFF_CONFIG);
      setCompany(fetchedSettings || DEFAULT_COMPANY_SETTINGS);
      setQuotations(Array.isArray(fetchedQuotations) ? fetchedQuotations : []);
      setGlobalError(null);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Unable to load workspace data.'
      );
    } finally {
      setIsLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const brand = (company.companyName || 'get Quotes').trim();
    document.title = `${brand} – Taxi Quotation & Price Calculator`;
  }, [company.companyName]);

  const startFreshQuotation = () => {
    setEditingRecordId(null);
    setFormInitialInput(createDefaultFormInput());
    setSection('new');
  };

  const handleCalculated = ({
    form,
    route,
    editingRecordId: editId,
  }: {
    form: QuotationFormInput;
    route: RouteMetrics;
    editingRecordId?: string | null;
  }) => {
    const existing = editId
      ? quotations.find((q) => q.id === editId)
      : undefined;

    const breakdown = calculateInternalFare({
      vehicleCategory: form.vehicleCategory,
      tripType: form.tripType,
      distanceKm: route.distanceKm,
      drivingDurationMinutes: route.durationMinutes,
      pickupDate: form.pickupDate,
      pickupTime: form.pickupTime,
      dropDate: form.dropDate,
      dropTime: form.dropTime,
      tariffs,
      manualAdjustment: existing?.manualAdjustment ?? 0,
    });

    const now = new Date().toISOString();
    const draftRecord: QuotationRecord = {
      id: existing?.id || `draft-${Date.now()}`,
      quotationNumber: existing?.quotationNumber || 'DRAFT-PREVIEW',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      customerName: form.customerName.trim(),
      customerMobile: form.customerMobile.trim(),
      pickup: form.pickup,
      drop: form.drop,
      pickupDate: form.pickupDate,
      pickupTime: form.pickupTime,
      dropDate: form.dropDate,
      dropTime: form.dropTime,
      vehicleCategory: form.vehicleCategory,
      tripType: form.tripType,
      route,
      internalBreakdown: breakdown,
      tariffSnapshot: cloneValue(tariffs),
      finalQuotedAmount: breakdown.finalQuotedAmount,
      manualAdjustment: breakdown.manualAdjustment,
      notes: existing?.notes || '',
      status: existing?.status || 'DRAFT',
    };

    setActiveResult(draftRecord);
    setIsUnsavedDraft(!existing);
    setEditingRecordId(existing?.id || null);
    setSection('result');
  };

  const handleManualAdjustChange = (adjustment: number) => {
    setActiveResult((prev) => {
      if (!prev) return prev;
      const breakdown = calculateInternalFare({
        vehicleCategory: prev.vehicleCategory,
        tripType: prev.tripType,
        distanceKm: prev.route.distanceKm,
        drivingDurationMinutes: prev.route.durationMinutes,
        pickupDate: prev.pickupDate,
        pickupTime: prev.pickupTime,
        dropDate: prev.dropDate,
        dropTime: prev.dropTime,
        tariffs: prev.tariffSnapshot,
        manualAdjustment: adjustment,
      });
      return {
        ...prev,
        manualAdjustment: breakdown.manualAdjustment,
        internalBreakdown: breakdown,
        finalQuotedAmount: breakdown.finalQuotedAmount,
      };
    });
  };

  const handleSaveQuotation = async (record: QuotationRecord) => {
    setIsSavingResult(true);
    setGlobalError(null);
    try {
      let saved: QuotationRecord;
      if (isUnsavedDraft || record.id.startsWith('draft-')) {
        const {
          id: _id,
          quotationNumber: _num,
          createdAt: _c,
          updatedAt: _u,
          ...payload
        } = record;
        saved = await api.createQuotation({ ...payload, status: 'SAVED' });
        setQuotations((prev) => [saved, ...prev]);
      } else {
        saved = await api.updateQuotation(record.id, {
          ...record,
          status: 'SAVED',
        });
        setQuotations((prev) =>
          prev.map((q) => (q.id === saved.id ? saved : q))
        );
      }
      setActiveResult(saved);
      setIsUnsavedDraft(false);
      setEditingRecordId(saved.id);
    } catch (err) {
      setGlobalError(
        err instanceof Error ? err.message : 'Unable to save quotation.'
      );
      throw err;
    } finally {
      setIsSavingResult(false);
    }
  };

  const handleRecalculateActive = async () => {
    if (!activeResult) return;
    setIsRecalculating(true);
    setGlobalError(null);
    try {
      let latestRoute = activeResult.route;
      try {
        latestRoute = await api.computeRoute(
          activeResult.pickup,
          activeResult.drop,
          activeResult.tripType
        );
      } catch {
        // Keep existing verified route metrics if offline while still applying latest tariffs
      }

      const breakdown = calculateInternalFare({
        vehicleCategory: activeResult.vehicleCategory,
        tripType: activeResult.tripType,
        distanceKm: latestRoute.distanceKm,
        drivingDurationMinutes: latestRoute.durationMinutes,
        pickupDate: activeResult.pickupDate,
        pickupTime: activeResult.pickupTime,
        dropDate: activeResult.dropDate,
        dropTime: activeResult.dropTime,
        tariffs,
        manualAdjustment: activeResult.manualAdjustment,
      });

      setActiveResult({
        ...activeResult,
        route: latestRoute,
        tariffSnapshot: cloneValue(tariffs),
        internalBreakdown: breakdown,
        finalQuotedAmount: breakdown.finalQuotedAmount,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleEditRecord = (record: QuotationRecord) => {
    setEditingRecordId(record.id.startsWith('draft-') ? null : record.id);
    setFormInitialInput({
      customerName: record.customerName,
      customerMobile: record.customerMobile,
      pickup: record.pickup,
      drop: record.drop,
      pickupDate: record.pickupDate,
      pickupTime: record.pickupTime,
      dropDate: record.dropDate,
      dropTime: record.dropTime,
      vehicleCategory: record.vehicleCategory,
      tripType: record.tripType,
      approxDistanceKm:
        record.route.source === 'manual_distance'
          ? String(record.route.distanceKm)
          : '',
      approxDrivingHours:
        record.route.source === 'manual_distance' &&
        record.tripType === 'OUTSTATION_ROUND_TRIP'
          ? String(Math.round((record.route.durationMinutes / 60) * 100) / 100)
          : '',
    });
    setSection('new');
  };

  const handleDuplicateRecord = (record: QuotationRecord) => {
    setEditingRecordId(null);
    setFormInitialInput({
      customerName: record.customerName,
      customerMobile: record.customerMobile,
      pickup: record.pickup,
      drop: record.drop,
      pickupDate: record.pickupDate,
      pickupTime: record.pickupTime,
      dropDate: record.dropDate,
      dropTime: record.dropTime,
      vehicleCategory: record.vehicleCategory,
      tripType: record.tripType,
      approxDistanceKm:
        record.route.source === 'manual_distance'
          ? String(record.route.distanceKm)
          : '',
      approxDrivingHours:
        record.route.source === 'manual_distance' &&
        record.tripType === 'OUTSTATION_ROUND_TRIP'
          ? String(Math.round((record.route.durationMinutes / 60) * 100) / 100)
          : '',
    });
    setSection('new');
  };

  const handleRecalculateHistorical = (record: QuotationRecord) => {
    // Explicit recalculation opens a NEW unsaved draft using current tariffs,
    // preserving the original historical quotation snapshot untouched in history.
    const breakdown = calculateInternalFare({
      vehicleCategory: record.vehicleCategory,
      tripType: record.tripType,
      distanceKm: record.route.distanceKm,
      drivingDurationMinutes: record.route.durationMinutes,
      pickupDate: record.pickupDate,
      pickupTime: record.pickupTime,
      dropDate: record.dropDate,
      dropTime: record.dropTime,
      tariffs,
      manualAdjustment: 0,
    });

    const repricedDraft: QuotationRecord = {
      ...cloneValue(record),
      id: `draft-${Date.now()}`,
      quotationNumber: `${record.quotationNumber}-REPRICED`,
      tariffSnapshot: cloneValue(tariffs),
      internalBreakdown: breakdown,
      manualAdjustment: 0,
      finalQuotedAmount: breakdown.finalQuotedAmount,
      status: 'DRAFT',
      updatedAt: new Date().toISOString(),
    };

    setActiveResult(repricedDraft);
    setIsUnsavedDraft(true);
    setEditingRecordId(null);
    setSection('result');
  };

  const handleDeleteQuotation = async (id: string) => {
    await api.deleteQuotation(id);
    setQuotations((prev) => prev.filter((q) => q.id !== id));
    if (activeResult?.id === id) {
      setActiveResult(null);
      setSection('history');
    }
  };

  const handleSaveTariffs = async (next: TariffConfig) => {
    const saved = await api.saveTariffs(next);
    setTariffs(saved);
  };

  const handleSaveSettings = async (next: CompanySettings) => {
    const saved = await api.saveSettings(next);
    setCompany(saved);
  };

  const currentNavHighlight: Exclude<NavSection, 'result'> =
    section === 'result' ? 'new' : section;

  const sectionTitleMap: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    new: editingRecordId ? 'Edit Quotation' : 'New Quotation',
    result: 'Quotation Result',
    history: 'Quotation History',
    tariffs: 'Tariff Settings',
    admin: 'Admin Settings',
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141517] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:fixed lg:inset-y-0 bg-[#141517] text-white border-r border-neutral-800 z-30">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-white/10">
          <div className="w-8 h-8 rounded-lg bg-[#F5B800] text-[#141517] font-display font-extrabold text-sm flex items-center justify-center overflow-hidden shrink-0">
            {company.logoDataUrl ? (
              <img
                src={company.logoDataUrl}
                alt={`${company.companyName} logo`}
                className="w-full h-full object-contain bg-white p-0.5"
              />
            ) : (
              getBrandInitials(company.companyName)
            )}
          </div>
          <span className="font-display font-extrabold tracking-tight text-base whitespace-nowrap truncate">
            {company.companyName}
          </span>
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentNavHighlight === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'new') {
                    startFreshQuotation();
                  } else {
                    setSection(item.id);
                  }
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#F5B800] text-[#141517] font-semibold'
                    : 'text-neutral-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-5 py-4 border-t border-white/10 text-xs text-neutral-400 space-y-0.5">
          <div className="font-medium text-neutral-200 truncate">
            {company.companyName}
          </div>
          {company.contactNumber && (
            <div className="tabular-nums-mono truncate">{company.contactNumber}</div>
          )}
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[252px]">
        {/* Top Bar (3-zone compact header) */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur-xs border-b border-[#E5E5E0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden w-7 h-7 rounded-lg bg-[#141517] text-[#F5B800] font-display font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0">
              {company.logoDataUrl ? (
                <img
                  src={company.logoDataUrl}
                  alt={`${company.companyName} logo`}
                  className="w-full h-full object-contain bg-white p-0.5"
                />
              ) : (
                getBrandInitials(company.companyName)
              )}
            </span>
            <span className="font-display font-bold text-sm sm:text-base text-[#141517] truncate">
              <span className="lg:hidden">{company.companyName} · </span>
              {sectionTitleMap[section]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {section !== 'new' && (
              <button
                type="button"
                onClick={startFreshQuotation}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-[#141517] hover:bg-[#26282D] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#F5B800]" />
                New Quote
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {globalError && (
            <div
              role="alert"
              className="mb-5 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm"
            >
              {globalError}
            </div>
          )}

          {isLoadingInitial ? (
            <div className="space-y-4">
              <div className="h-36 rounded-2xl bg-neutral-200/70 animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-28 rounded-2xl bg-neutral-200/70 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {section === 'dashboard' && (
                <DashboardView
                  quotations={quotations}
                  company={company}
                  onNewQuotation={startFreshQuotation}
                  onViewQuotation={(q) => {
                    setActiveResult(q);
                    setIsUnsavedDraft(false);
                    setEditingRecordId(q.id);
                    setSection('result');
                  }}
                  onOpenHistory={() => setSection('history')}
                  onOpenTariffs={() => setSection('tariffs')}
                />
              )}

              {section === 'new' && (
                <NewQuotationForm
                  key={`${editingRecordId || 'new'}-${formInitialInput.customerName}-${formInitialInput.pickup.address}`}
                  tariffs={tariffs}
                  initialInput={formInitialInput}
                  editingRecordId={editingRecordId}
                  onCalculated={handleCalculated}
                  onCancelEdit={
                    editingRecordId ? () => setSection('history') : undefined
                  }
                />
              )}

              {section === 'result' && activeResult && (
                <QuotationResultView
                  record={activeResult}
                  isUnsavedDraft={isUnsavedDraft}
                  company={company}
                  isSaving={isSavingResult}
                  isRecalculating={isRecalculating}
                  onSave={handleSaveQuotation}
                  onEdit={() => handleEditRecord(activeResult)}
                  onRecalculate={handleRecalculateActive}
                  onManualAdjustChange={handleManualAdjustChange}
                  onBack={() =>
                    setSection(isUnsavedDraft ? 'new' : 'history')
                  }
                />
              )}

              {section === 'history' && (
                <QuotationHistoryView
                  quotations={quotations}
                  company={company}
                  onView={(q) => {
                    setActiveResult(q);
                    setIsUnsavedDraft(false);
                    setEditingRecordId(q.id);
                    setSection('result');
                  }}
                  onEdit={handleEditRecord}
                  onDuplicate={handleDuplicateRecord}
                  onRecalculateWithCurrentTariffs={handleRecalculateHistorical}
                  onDelete={handleDeleteQuotation}
                  onNewQuotation={startFreshQuotation}
                />
              )}

              {section === 'tariffs' && (
                <TariffSettingsView
                  tariffs={tariffs}
                  currencySymbol={company.currencySymbol}
                  onSave={handleSaveTariffs}
                />
              )}

              {section === 'admin' && (
                <AdminSettingsView
                  settings={company}
                  onSave={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (compact height <= 64px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#141517]/95 backdrop-blur-md border-t border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = currentNavHighlight === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'new') {
                    startFreshQuotation();
                  } else {
                    setSection(item.id);
                  }
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#F5B800]' : 'text-neutral-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
