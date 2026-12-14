import React, { useEffect, useState } from 'react';
import { Check, Clock, Loader2, RotateCcw, Save } from 'lucide-react';
import { DEFAULT_TARIFF_CONFIG } from '../engine/pricing';
import type { TariffConfig } from '../types/quotation';

interface TariffSettingsViewProps {
  tariffs: TariffConfig;
  currencySymbol: string;
  onSave: (next: TariffConfig) => Promise<void>;
}

function cloneTariffs(config: TariffConfig): TariffConfig {
  return JSON.parse(JSON.stringify(config)) as TariffConfig;
}

export function TariffSettingsView({
  tariffs,
  currencySymbol,
  onSave,
}: TariffSettingsViewProps) {
  const [draft, setDraft] = useState<TariffConfig>(() => cloneTariffs(tariffs));
  const [isSaving, setIsSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft(cloneTariffs(tariffs));
  }, [tariffs]);

  const updateVehicleField = (
    vehicle: 'sedan' | 'suv',
    trip: 'local' | 'outstationOneWay' | 'outstationRoundTrip',
    field: 'baseFare' | 'perKmRate' | 'driverBeta',
    rawValue: string
  ) => {
    const num = rawValue === '' ? 0 : Number(rawValue);
    if (!Number.isFinite(num) || num < 0) return;

    setDraft((prev) => {
      const next = cloneTariffs(prev);
      if (trip === 'outstationRoundTrip') {
        next[vehicle].outstationRoundTrip[field] = num;
      } else if (field !== 'driverBeta') {
        next[vehicle][trip][field] = num;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedBanner(false);
    setIsSaving(true);
    try {
      await onSave(draft);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 3500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save tariff configuration.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(cloneTariffs(DEFAULT_TARIFF_CONFIG));
    setSavedBanner(false);
  };

  const symbol = currencySymbol || '₹';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141517]">
            Tariff Settings
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Configure Sedan and SUV rates, internal Driver Beta, and dynamic round-trip waiting charges. All changes apply immediately to new quotations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] text-sm font-medium text-[#141517] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Defaults
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F5B800] hover:bg-[#E0A800] disabled:opacity-60 text-[#141517] font-semibold text-sm inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save Tariffs
          </button>
        </div>
      </div>

      {savedBanner && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-700" />
          <span>Tariff settings updated and active for all new quotations.</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm"
        >
          {errorMsg}
        </div>
      )}

      {/* Vehicle Tariffs Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {(
          [
            { key: 'sedan' as const, title: 'Sedan Tariffs', subtitle: '4-Seater Executive Sedan' },
            { key: 'suv' as const, title: 'SUV Tariffs', subtitle: '6–7 Seater Spacious SUV' },
          ] as const
        ).map((vehicle) => {
          const t = draft[vehicle.key];
          return (
            <section
              key={vehicle.key}
              className="bg-white border border-[#E5E5E0] rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 bg-[#141517] text-white flex items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-bold">{vehicle.title}</h2>
                  <p className="text-xs text-neutral-400">{vehicle.subtitle}</p>
                </div>
                <span className="text-xs font-semibold text-[#F5B800]">
                  Internal Engine
                </span>
              </div>

              <div className="p-6 space-y-6">
                {/* Local */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#141517]">Local</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-local-base`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Base Fare ({symbol})
                      </label>
                      <input
                        id={`${vehicle.key}-local-base`}
                        type="number"
                        min="0"
                        step="1"
                        value={t.local.baseFare}
                        onChange={(e) =>
                          updateVehicleField(vehicle.key, 'local', 'baseFare', e.target.value)
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-local-km`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Per Kilometre ({symbol}/km)
                      </label>
                      <input
                        id={`${vehicle.key}-local-km`}
                        type="number"
                        min="0"
                        step="0.5"
                        value={t.local.perKmRate}
                        onChange={(e) =>
                          updateVehicleField(vehicle.key, 'local', 'perKmRate', e.target.value)
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                  </div>
                </div>

                {/* Outstation One-Way */}
                <div className="space-y-3 pt-4 border-t border-[#EFEFEA]">
                  <h3 className="text-sm font-semibold text-[#141517]">
                    Outstation One-Way
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-oneway-base`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Base Fare ({symbol})
                      </label>
                      <input
                        id={`${vehicle.key}-oneway-base`}
                        type="number"
                        min="0"
                        step="1"
                        value={t.outstationOneWay.baseFare}
                        onChange={(e) =>
                          updateVehicleField(
                            vehicle.key,
                            'outstationOneWay',
                            'baseFare',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-oneway-km`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Per Kilometre ({symbol}/km)
                      </label>
                      <input
                        id={`${vehicle.key}-oneway-km`}
                        type="number"
                        min="0"
                        step="0.5"
                        value={t.outstationOneWay.perKmRate}
                        onChange={(e) =>
                          updateVehicleField(
                            vehicle.key,
                            'outstationOneWay',
                            'perKmRate',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                  </div>
                </div>

                {/* Outstation Round-Trip */}
                <div className="space-y-3 pt-4 border-t border-[#EFEFEA]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#141517]">
                      Outstation Round-Trip
                    </h3>
                    <span className="text-xs text-neutral-500">
                      Driver Beta kept internal
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-rt-base`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Base Fare ({symbol})
                      </label>
                      <input
                        id={`${vehicle.key}-rt-base`}
                        type="number"
                        min="0"
                        step="1"
                        value={t.outstationRoundTrip.baseFare}
                        onChange={(e) =>
                          updateVehicleField(
                            vehicle.key,
                            'outstationRoundTrip',
                            'baseFare',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-rt-km`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Per KM ({symbol}/km)
                      </label>
                      <input
                        id={`${vehicle.key}-rt-km`}
                        type="number"
                        min="0"
                        step="0.5"
                        value={t.outstationRoundTrip.perKmRate}
                        onChange={(e) =>
                          updateVehicleField(
                            vehicle.key,
                            'outstationRoundTrip',
                            'perKmRate',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`${vehicle.key}-rt-beta`}
                        className="block text-xs font-medium text-neutral-600 mb-1"
                      >
                        Driver Beta ({symbol})
                      </label>
                      <input
                        id={`${vehicle.key}-rt-beta`}
                        type="number"
                        min="0"
                        step="10"
                        value={t.outstationRoundTrip.driverBeta}
                        onChange={(e) =>
                          updateVehicleField(
                            vehicle.key,
                            'outstationRoundTrip',
                            'driverBeta',
                            e.target.value
                          )
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Round-Trip Dynamic Waiting Rules */}
      <section className="bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 text-base font-semibold text-[#141517]">
          <Clock className="w-4 h-4 text-neutral-500" />
          <h2>Dynamic Round-Trip Waiting Allowance (Internal)</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="qs-free-waiting"
              className="block text-sm font-medium text-[#141517] mb-1.5"
            >
              Additional Free Waiting Allowance (Hours)
            </label>
            <input
              id="qs-free-waiting"
              type="number"
              min="0"
              step="0.5"
              value={draft.freeWaitingAllowanceHours}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val) && val >= 0) {
                  setDraft((prev) => ({
                    ...prev,
                    freeWaitingAllowanceHours: val,
                  }));
                }
              }}
              className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
            />
            <p className="text-xs text-neutral-500 mt-1.5">
              Free Allowance = Google Maps Round-Trip Driving Duration +{' '}
              {draft.freeWaitingAllowanceHours} hours.
            </p>
          </div>

          <div>
            <label
              htmlFor="qs-extra-hour-charge"
              className="block text-sm font-medium text-[#141517] mb-1.5"
            >
              Extra Waiting-Time Charge ({symbol} per started hour)
            </label>
            <input
              id="qs-extra-hour-charge"
              type="number"
              min="0"
              step="10"
              value={draft.extraTimeChargePerHour}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val) && val >= 0) {
                  setDraft((prev) => ({
                    ...prev,
                    extraTimeChargePerHour: val,
                  }));
                }
              }}
              className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
            />
            <p className="text-xs text-neutral-500 mt-1.5">
              Applied strictly to Outstation Round-Trip bookings when booking duration exceeds the dynamic free allowance.
            </p>
          </div>
        </div>
      </section>
    </form>
  );
}
