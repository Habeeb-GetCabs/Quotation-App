import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Calculator,
  Calendar,
  Car,
  Clock,
  Loader2,
  MapPin,
  User,
} from 'lucide-react';
import {
  buildApproximateRouteMetrics,
  calculateBookingDurationHours,
  calculateInternalFare,
  formatTripTypeLabel,
} from '../engine/pricing';
import { api } from '../services/api';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';
import { RouteMapPreview } from './RouteMapPreview';
import type {
  QuotationFormInput,
  QuotationRecord,
  RouteMetrics,
  TariffConfig,
  TripType,
  VehicleCategory,
} from '../types/quotation';

const SEDAN_IMAGE = '/src/assets/images/vehicle_sedan_1796577637852.jpg';
const SUV_IMAGE = '/src/assets/images/vehicle_suv_1796577638398.jpg';

interface NewQuotationFormProps {
  tariffs: TariffConfig;
  initialInput?: QuotationFormInput;
  editingRecordId?: string | null;
  onCalculated: (draft: {
    form: QuotationFormInput;
    route: RouteMetrics;
    editingRecordId?: string | null;
  }) => void;
  onCancelEdit?: () => void;
}

const TRIP_TYPES: Array<{ value: TripType; label: string; hint: string }> = [
  { value: 'LOCAL', label: 'Local', hint: 'City pickup & drop' },
  { value: 'OUTSTATION_ONE_WAY', label: 'Outstation One-Way', hint: 'Intercity single drop' },
  { value: 'OUTSTATION_ROUND_TRIP', label: 'Outstation Round-Trip', hint: 'Return journey with dynamic free time' },
];

export function createDefaultFormInput(): QuotationFormInput {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const today = `${yyyy}-${mm}-${dd}`;
  return {
    customerName: '',
    customerMobile: '',
    pickup: { address: '' },
    drop: { address: '' },
    pickupDate: today,
    pickupTime: '09:00',
    dropDate: today,
    dropTime: '17:00',
    vehicleCategory: 'SEDAN',
    tripType: 'OUTSTATION_ROUND_TRIP',
    approxDistanceKm: '',
    approxDrivingHours: '',
  };
}

export function NewQuotationForm({
  tariffs,
  initialInput,
  editingRecordId,
  onCalculated,
  onCancelEdit,
}: NewQuotationFormProps) {
  const [form, setForm] = useState<QuotationFormInput>(
    () => initialInput || createDefaultFormInput()
  );
  const [routePreview, setRoutePreview] = useState<RouteMetrics | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [routeError, setRouteError] = useState<string | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [sedanImgErr, setSedanImgErr] = useState(false);
  const [suvImgErr, setSuvImgErr] = useState(false);

  // Manual distance fallback state (shown ONLY if Google Routes API is unreachable)
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualDistanceKm, setManualDistanceKm] = useState('');
  const [manualDurationHours, setManualDurationHours] = useState('');

  const bookingDurationSummary = useMemo(() => {
    try {
      const hrs = calculateBookingDurationHours(
        form.pickupDate,
        form.pickupTime,
        form.dropDate,
        form.dropTime
      );
      const wholeHrs = Math.floor(hrs);
      const mins = Math.round((hrs - wholeHrs) * 60);
      if (wholeHrs === 0 && mins === 0) return '0 min';
      if (mins === 0) return `${wholeHrs} hr${wholeHrs === 1 ? '' : 's'}`;
      return `${wholeHrs} hr${wholeHrs === 1 ? '' : 's'} ${mins} min`;
    } catch {
      return null;
    }
  }, [form.pickupDate, form.pickupTime, form.dropDate, form.dropTime]);

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!form.customerName.trim()) {
      errors.customerName = 'Customer name is required.';
    }
    if (!form.pickup.address.trim()) {
      errors.pickup = 'Pickup location is required.';
    }
    if (!form.drop.address.trim()) {
      errors.drop = 'Drop location is required.';
    }
    if (!form.pickupDate || !form.pickupTime) {
      errors.pickupDateTime = 'Pickup date and time are required.';
    }
    if (!form.dropDate || !form.dropTime) {
      errors.dropDateTime = 'Drop date and time are required.';
    }
    if (form.pickupDate && form.pickupTime && form.dropDate && form.dropTime) {
      try {
        calculateBookingDurationHours(
          form.pickupDate,
          form.pickupTime,
          form.dropDate,
          form.dropTime
        );
      } catch (err) {
        errors.dropDateTime =
          err instanceof Error
            ? err.message
            : 'Drop date and time must be after pickup date and time.';
      }
    }
    if (form.approxDistanceKm && form.approxDistanceKm.trim() !== '') {
      const parsedKm = Number(form.approxDistanceKm);
      if (!Number.isFinite(parsedKm) || parsedKm <= 0) {
        errors.approxDistanceKm = 'Enter a valid approximate distance greater than 0 km.';
      }
    }
    if (form.approxDrivingHours && form.approxDrivingHours.trim() !== '') {
      const parsedHrs = Number(form.approxDrivingHours);
      if (!Number.isFinite(parsedHrs) || parsedHrs <= 0) {
        errors.approxDrivingHours = 'Enter a valid driving time greater than 0 hours.';
      }
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSwapLocations = () => {
    setForm((prev) => ({
      ...prev,
      pickup: prev.drop,
      drop: prev.pickup,
    }));
    setRoutePreview(null);
    setRouteError(null);
  };

  const handleFindPrice = async (e: React.FormEvent) => {
    e.preventDefault();
    setRouteError(null);
    if (!validateForm()) return;

    // If operator entered an optional Approximate Distance (km), calculate directly per km
    const trimmedApproxKm = (form.approxDistanceKm || '').trim();
    if (trimmedApproxKm !== '') {
      try {
        const approxKm = Number(trimmedApproxKm);
        const trimmedApproxHrs = (form.approxDrivingHours || '').trim();
        const estDrivingHours =
          trimmedApproxHrs !== '' ? Number(trimmedApproxHrs) : undefined;

        const approxRoute = buildApproximateRouteMetrics({
          approxDistanceKm: approxKm,
          estDrivingHours,
          tripType: form.tripType,
          pickup: form.pickup,
          drop: form.drop,
        });

        calculateInternalFare({
          vehicleCategory: form.vehicleCategory,
          tripType: form.tripType,
          distanceKm: approxRoute.distanceKm,
          drivingDurationMinutes: approxRoute.durationMinutes,
          pickupDate: form.pickupDate,
          pickupTime: form.pickupTime,
          dropDate: form.dropDate,
          dropTime: form.dropTime,
          tariffs,
        });

        setRoutePreview(approxRoute);
        setShowManualFallback(false);
        onCalculated({ form, route: approxRoute, editingRecordId });
        return;
      } catch (err) {
        setRouteError(
          err instanceof Error
            ? err.message
            : 'Unable to calculate fare with the entered approximate distance.'
        );
        return;
      }
    }

    setIsCalculating(true);
    try {
      const route = await api.computeRoute(form.pickup, form.drop, form.tripType);
      setRoutePreview(route);
      setShowManualFallback(false);

      // Verify internal fare calculation succeeds with exact operator dates before transitioning
      calculateInternalFare({
        vehicleCategory: form.vehicleCategory,
        tripType: form.tripType,
        distanceKm: route.distanceKm,
        drivingDurationMinutes: route.durationMinutes,
        pickupDate: form.pickupDate,
        pickupTime: form.pickupTime,
        dropDate: form.dropDate,
        dropTime: form.dropTime,
        tariffs,
      });

      onCalculated({ form, route, editingRecordId });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to calculate road distance via Google Maps.';
      setRouteError(message);
      setShowManualFallback(true);
    } finally {
      setIsCalculating(false);
    }
  };

  const handleManualFallbackSubmit = () => {
    if (!validateForm()) return;
    const dist = Number(manualDistanceKm);
    const durHrs = Number(manualDurationHours);
    if (!Number.isFinite(dist) || dist <= 0) {
      setRouteError('Enter a valid total road distance in kilometres.');
      return;
    }
    if (!Number.isFinite(durHrs) || durHrs <= 0) {
      setRouteError('Enter a valid estimated driving duration in hours.');
      return;
    }
    const route: RouteMetrics = {
      distanceMeters: Math.round(dist * 1000),
      distanceKm: Math.round(dist * 100) / 100,
      durationSeconds: Math.round(durHrs * 3600),
      durationMinutes: Math.max(1, Math.round(durHrs * 60)),
      encodedPolyline: '',
      originLatLng:
        typeof form.pickup.lat === 'number' && typeof form.pickup.lng === 'number'
          ? { lat: form.pickup.lat, lng: form.pickup.lng }
          : undefined,
      destinationLatLng:
        typeof form.drop.lat === 'number' && typeof form.drop.lng === 'number'
          ? { lat: form.drop.lat, lng: form.drop.lng }
          : undefined,
      isCompleteRoundTripRoute: form.tripType === 'OUTSTATION_ROUND_TRIP',
      tollEstimate: null,
      source: 'manual_distance',
    };
    onCalculated({ form, route, editingRecordId });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141517]">
            {editingRecordId ? 'Edit Quotation' : 'New Taxi Quotation'}
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Enter customer details, route locations, and manual travel schedule to calculate a consolidated quotation.
          </p>
        </div>
        {editingRecordId && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] text-sm font-medium text-[#141517] cursor-pointer"
          >
            Cancel Editing
          </button>
        )}
      </div>

      <form
        onSubmit={handleFindPrice}
        noValidate
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Primary Form Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Customer Information */}
          <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#141517]">
              <User className="w-4 h-4 text-neutral-500" />
              <h2>Customer Information</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="qs-customer-name"
                  className="block text-sm font-medium text-[#141517] mb-1.5"
                >
                  Customer Name<span className="text-red-600 ml-0.5">*</span>
                </label>
                <input
                  id="qs-customer-name"
                  type="text"
                  required
                  value={form.customerName}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, customerName: e.target.value }));
                    if (fieldErrors.customerName) {
                      setFieldErrors((prev) => ({ ...prev, customerName: '' }));
                    }
                  }}
                  placeholder="e.g. Rajesh Sharma"
                  className={`w-full min-h-[46px] px-3.5 py-2.5 bg-white border rounded-xl text-sm text-[#141517] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] ${
                    fieldErrors.customerName ? 'border-red-500' : 'border-[#D9D9D2]'
                  }`}
                />
                {fieldErrors.customerName && (
                  <p className="mt-1.5 text-xs text-red-600" role="alert">
                    {fieldErrors.customerName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="qs-customer-mobile"
                  className="block text-sm font-medium text-[#141517] mb-1.5"
                >
                  Mobile Number{' '}
                  <span className="text-neutral-400 font-normal">(Optional)</span>
                </label>
                <input
                  id="qs-customer-mobile"
                  type="tel"
                  value={form.customerMobile}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, customerMobile: e.target.value }))
                  }
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517]"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Journey Locations & Manual Schedule */}
          <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141517]">
                <MapPin className="w-4 h-4 text-neutral-500" />
                <h2>Journey Details</h2>
              </div>
              <button
                type="button"
                onClick={handleSwapLocations}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#E5E5E0] hover:bg-[#F7F7F5] text-xs font-medium text-neutral-600 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                Swap
              </button>
            </div>

            <div className="space-y-4">
              <PlaceAutocompleteInput
                label="Pickup Location"
                placeholder="Search pickup address, airport, or landmark"
                value={form.pickup}
                onChange={(pickup) => {
                  setForm((prev) => ({ ...prev, pickup }));
                  setRoutePreview(null);
                  if (fieldErrors.pickup) {
                    setFieldErrors((prev) => ({ ...prev, pickup: '' }));
                  }
                }}
                markerBadge="A"
                required
                errorText={fieldErrors.pickup}
              />

              <PlaceAutocompleteInput
                label="Drop Location"
                placeholder="Search destination address or city"
                value={form.drop}
                onChange={(drop) => {
                  setForm((prev) => ({ ...prev, drop }));
                  setRoutePreview(null);
                  if (fieldErrors.drop) {
                    setFieldErrors((prev) => ({ ...prev, drop: '' }));
                  }
                }}
                markerBadge="B"
                required
                errorText={fieldErrors.drop}
              />

              <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="qs-approx-km"
                    className="block text-sm font-medium text-[#141517] mb-1.5"
                  >
                    Approx. Distance (km){' '}
                    <span className="text-neutral-400 font-normal">(Optional)</span>
                  </label>
                  <input
                    id="qs-approx-km"
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    step="0.1"
                    value={form.approxDistanceKm || ''}
                    onChange={(e) => {
                      setForm((prev) => ({
                        ...prev,
                        approxDistanceKm: e.target.value,
                      }));
                      if (fieldErrors.approxDistanceKm) {
                        setFieldErrors((prev) => ({ ...prev, approxDistanceKm: '' }));
                      }
                    }}
                    placeholder={
                      form.tripType === 'OUTSTATION_ROUND_TRIP'
                        ? 'e.g. 280 (total round-trip km)'
                        : 'e.g. 45 (leave blank for live map)'
                    }
                    className={`w-full min-h-[46px] px-3.5 py-2.5 bg-white border rounded-xl text-sm text-[#141517] tabular-nums-mono placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] ${
                      fieldErrors.approxDistanceKm ? 'border-red-500' : 'border-[#D9D9D2]'
                    }`}
                  />
                  {fieldErrors.approxDistanceKm ? (
                    <p className="mt-1.5 text-xs text-red-600" role="alert">
                      {fieldErrors.approxDistanceKm}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-neutral-500">
                      When entered, fare is calculated directly using this km distance at the applicable per-km rate.
                    </p>
                  )}
                </div>

                {form.tripType === 'OUTSTATION_ROUND_TRIP' &&
                  (form.approxDistanceKm || '').trim() !== '' && (
                    <div>
                      <label
                        htmlFor="qs-approx-hours"
                        className="block text-sm font-medium text-[#141517] mb-1.5"
                      >
                        Est. Driving Time (hrs){' '}
                        <span className="text-neutral-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        id="qs-approx-hours"
                        type="number"
                        inputMode="decimal"
                        min="0.25"
                        step="0.25"
                        value={form.approxDrivingHours || ''}
                        onChange={(e) => {
                          setForm((prev) => ({
                            ...prev,
                            approxDrivingHours: e.target.value,
                          }));
                          if (fieldErrors.approxDrivingHours) {
                            setFieldErrors((prev) => ({
                              ...prev,
                              approxDrivingHours: '',
                            }));
                          }
                        }}
                        placeholder="Auto-estimated if left blank"
                        className={`w-full min-h-[46px] px-3.5 py-2.5 bg-white border rounded-xl text-sm text-[#141517] tabular-nums-mono placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] ${
                          fieldErrors.approxDrivingHours
                            ? 'border-red-500'
                            : 'border-[#D9D9D2]'
                        }`}
                      />
                      {fieldErrors.approxDrivingHours ? (
                        <p className="mt-1.5 text-xs text-red-600" role="alert">
                          {fieldErrors.approxDrivingHours}
                        </p>
                      ) : (
                        <p className="mt-1 text-[11px] text-neutral-500">
                          Used for round-trip free-time allowance (driving time + 2 hrs).
                        </p>
                      )}
                    </div>
                  )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#EFEFEA] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#141517]">
                  <Calendar className="w-4 h-4 text-neutral-500" />
                  <h3>Schedule (Manual Entry)</h3>
                </div>
                {bookingDurationSummary && (
                  <span className="text-xs text-neutral-500 tabular-nums-mono">
                    Booking span: {bookingDurationSummary}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="qs-pickup-date"
                      className="block text-xs font-medium text-neutral-600 mb-1.5"
                    >
                      Pickup Date<span className="text-red-600">*</span>
                    </label>
                    <input
                      id="qs-pickup-date"
                      type="date"
                      required
                      value={form.pickupDate}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, pickupDate: e.target.value }));
                        if (fieldErrors.pickupDateTime || fieldErrors.dropDateTime) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            pickupDateTime: '',
                            dropDateTime: '',
                          }));
                        }
                      }}
                      className="w-full min-h-[46px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qs-pickup-time"
                      className="block text-xs font-medium text-neutral-600 mb-1.5"
                    >
                      Pickup Time<span className="text-red-600">*</span>
                    </label>
                    <input
                      id="qs-pickup-time"
                      type="time"
                      required
                      value={form.pickupTime}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, pickupTime: e.target.value }));
                        if (fieldErrors.pickupDateTime || fieldErrors.dropDateTime) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            pickupDateTime: '',
                            dropDateTime: '',
                          }));
                        }
                      }}
                      className="w-full min-h-[46px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="qs-drop-date"
                      className="block text-xs font-medium text-neutral-600 mb-1.5"
                    >
                      Drop Date<span className="text-red-600">*</span>
                    </label>
                    <input
                      id="qs-drop-date"
                      type="date"
                      required
                      value={form.dropDate}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, dropDate: e.target.value }));
                        if (fieldErrors.dropDateTime) {
                          setFieldErrors((prev) => ({ ...prev, dropDateTime: '' }));
                        }
                      }}
                      className={`w-full min-h-[46px] px-3 py-2 bg-white border rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] ${
                        fieldErrors.dropDateTime ? 'border-red-500' : 'border-[#D9D9D2]'
                      }`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qs-drop-time"
                      className="block text-xs font-medium text-neutral-600 mb-1.5"
                    >
                      Drop Time<span className="text-red-600">*</span>
                    </label>
                    <input
                      id="qs-drop-time"
                      type="time"
                      required
                      value={form.dropTime}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, dropTime: e.target.value }));
                        if (fieldErrors.dropDateTime) {
                          setFieldErrors((prev) => ({ ...prev, dropDateTime: '' }));
                        }
                      }}
                      className={`w-full min-h-[46px] px-3 py-2 bg-white border rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] ${
                        fieldErrors.dropDateTime ? 'border-red-500' : 'border-[#D9D9D2]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {(fieldErrors.pickupDateTime || fieldErrors.dropDateTime) && (
                <p className="text-xs text-red-600" role="alert">
                  {fieldErrors.pickupDateTime || fieldErrors.dropDateTime}
                </p>
              )}
            </div>
          </section>

          {/* Section 3: Vehicle & Trip Type Selection */}
          <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#141517] mb-3">
                Select Vehicle Category
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    {
                      id: 'SEDAN' as VehicleCategory,
                      title: 'Sedan',
                      subtitle: '4 Passengers · Comfort AC',
                      image: SEDAN_IMAGE,
                      imgError: sedanImgErr,
                      onImgError: () => setSedanImgErr(true),
                    },
                    {
                      id: 'SUV' as VehicleCategory,
                      title: 'SUV',
                      subtitle: '6–7 Passengers · Spacious Luggage',
                      image: SUV_IMAGE,
                      imgError: suvImgErr,
                      onImgError: () => setSuvImgErr(true),
                    },
                  ] as const
                ).map((v) => {
                  const selected = form.vehicleCategory === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({ ...prev, vehicleCategory: v.id }))
                      }
                      aria-pressed={selected}
                      className={`text-left rounded-2xl border overflow-hidden transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800] ${
                        selected
                          ? 'border-[#141517] ring-2 ring-[#F5B800] bg-[#FFFEFA]'
                          : 'border-[#E5E5E0] bg-white hover:border-neutral-400'
                      }`}
                    >
                      <div className="aspect-[16/10] w-full bg-[#F2F2EE] overflow-hidden relative">
                        {!v.imgError ? (
                          <img
                            src={v.image}
                            alt={`${v.title} taxi vehicle`}
                            referrerPolicy="no-referrer"
                            onError={v.onImgError}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#F2F2EE] text-neutral-400">
                            <Car className="w-10 h-10" />
                          </div>
                        )}
                      </div>
                      <div className="p-4 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-display font-bold text-base text-[#141517]">
                            {v.title}
                          </div>
                          <div className="text-xs text-neutral-500 mt-0.5">
                            {v.subtitle}
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-[#141517] bg-[#F5B800]'
                              : 'border-neutral-300 bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {selected && (
                            <span className="w-2 h-2 rounded-full bg-[#141517]" />
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#EFEFEA]">
              <h2 className="text-sm font-semibold text-[#141517] mb-3">
                Select Trip Type
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {TRIP_TYPES.map((option) => {
                  const selected = form.tripType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setForm((prev) => ({ ...prev, tripType: option.value }));
                        setRoutePreview(null);
                      }}
                      aria-pressed={selected}
                      className={`min-h-[68px] p-3.5 rounded-xl border text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B800] ${
                        selected
                          ? 'bg-[#141517] text-white border-[#141517]'
                          : 'bg-white text-[#141517] border-[#E5E5E0] hover:border-neutral-400'
                      }`}
                    >
                      <div className="text-sm font-semibold leading-tight">
                        {option.label}
                      </div>
                      <div
                        className={`text-xs mt-1 leading-snug ${
                          selected ? 'text-neutral-300' : 'text-neutral-500'
                        }`}
                      >
                        {option.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {routeError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-red-800 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Route calculation failed</p>
                  <p className="text-xs text-red-700 mt-0.5">{routeError}</p>
                </div>
              </div>

              {showManualFallback && (
                <div className="pt-3 border-t border-red-200/80 space-y-3">
                  <p className="text-xs font-medium text-[#141517]">
                    Operator Manual Road-Distance Fallback (only when Google Routes API is unavailable):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="qs-manual-dist"
                        className="block text-xs font-medium text-neutral-700 mb-1"
                      >
                        Total Road Distance (km)
                        {form.tripType === 'OUTSTATION_ROUND_TRIP'
                          ? ' — Complete Round-Trip'
                          : ''}
                      </label>
                      <input
                        id="qs-manual-dist"
                        type="number"
                        min="1"
                        step="0.1"
                        value={manualDistanceKm}
                        onChange={(e) => setManualDistanceKm(e.target.value)}
                        placeholder="e.g. 285"
                        className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="qs-manual-dur"
                        className="block text-xs font-medium text-neutral-700 mb-1"
                      >
                        Est. Driving Duration (hours)
                      </label>
                      <input
                        id="qs-manual-dur"
                        type="number"
                        min="0.25"
                        step="0.25"
                        value={manualDurationHours}
                        onChange={(e) => setManualDurationHours(e.target.value)}
                        placeholder="e.g. 5.5"
                        className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleManualFallbackSubmit}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#141517] text-white text-xs font-semibold cursor-pointer"
                  >
                    Calculate with Entered Distance
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Primary CTA */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="submit"
              disabled={isCalculating}
              className="flex-1 min-h-[54px] px-6 py-3.5 rounded-2xl bg-[#F5B800] hover:bg-[#E0A800] disabled:opacity-60 text-[#141517] font-display font-bold text-base inline-flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer"
            >
              {isCalculating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Calculating Route & Price...
                </>
              ) : (
                <>
                  <Calculator className="w-5 h-5" />
                  Find Price
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Live Route Map Column */}
        <aside className="lg:col-span-5 space-y-4 lg:sticky lg:top-6">
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#141517]">
                Live Route Map
              </h2>
              <span className="text-xs text-neutral-500">
                {formatTripTypeLabel(form.tripType)}
              </span>
            </div>

            <RouteMapPreview
              pickup={form.pickup}
              drop={form.drop}
              route={routePreview}
              heightClass="h-[260px] sm:h-[340px]"
            />

            <div className="text-xs text-neutral-500 space-y-1.5 pt-1">
              <div className="flex items-start gap-2">
                <Clock className="w-3.5 h-3.5 text-neutral-400 mt-0.5 shrink-0" />
                <span>
                  {form.tripType === 'OUTSTATION_ROUND_TRIP'
                    ? 'Round-trip routes calculate the complete return road distance and apply dynamic driving-time + free waiting allowance internally.'
                    : 'Actual road driving distance and duration are retrieved directly from Google Maps Routes API.'}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">
                Toll, parking, and state permit charges remain separate extra items and are never merged into the automated quote.
              </p>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
