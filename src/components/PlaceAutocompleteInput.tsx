import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin, RotateCcw, X } from 'lucide-react';
import { api, type AutocompletePrediction } from '../services/api';
import type { PlaceSelection } from '../types/quotation';

interface PlaceAutocompleteInputProps {
  label: string;
  placeholder: string;
  value: PlaceSelection;
  onChange: (place: PlaceSelection) => void;
  markerBadge: 'A' | 'B';
  required?: boolean;
  errorText?: string;
}

function createSessionToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `qs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PlaceAutocompleteInput({
  label,
  placeholder,
  value,
  onChange,
  markerBadge,
  required = false,
  errorText,
}: PlaceAutocompleteInputProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState(value.address || '');
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [predictions, setPredictions] = useState<AutocompletePrediction[]>([]);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [retryCount, setRetryCount] = useState(0);

  const sessionTokenRef = useRef<string>(createSessionToken());
  const lastFetchedKeyRef = useRef<string | null>(null);
  const skipNextFetchRef = useRef<boolean>(false);

  useEffect(() => {
    if (value.address !== query) {
      skipNextFetchRef.current = true;
      setQuery(value.address || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.address]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setPredictions([]);
      setFetchError(null);
      setIsLoading(false);
      lastFetchedKeyRef.current = null;
      return;
    }

    const requestKey = `${trimmed}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      setIsLoading(true);
      setFetchError(null);

      try {
        const res = await api.autocompletePlaces(trimmed, sessionTokenRef.current);
        if (cancelled) return;
        setPredictions(res.suggestions || []);
        setActiveIndex(-1);
        setIsOpen(true);
      } catch (err) {
        if (cancelled) return;
        // Halt automatic retries on error — require new input or explicit Retry click
        setPredictions([]);
        setFetchError(
          err instanceof Error ? err.message : 'Unable to load place suggestions.'
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, retryCount]);

  const handleSelectPrediction = useCallback(
    async (prediction: AutocompletePrediction) => {
      skipNextFetchRef.current = true;
      setQuery(prediction.description);
      setPredictions([]);
      setIsOpen(false);
      setFetchError(null);

      // Immediately propagate selected address, placeId & any prediction coordinates, then enrich via Place Details
      const provisional: PlaceSelection = {
        placeId: prediction.placeId,
        address: prediction.description,
        mainText: prediction.mainText,
        ...(typeof prediction.lat === 'number' && typeof prediction.lng === 'number'
          ? { lat: prediction.lat, lng: prediction.lng }
          : {}),
      };
      onChange(provisional);

      try {
        const details = await api.getPlaceDetails(
          prediction.placeId,
          sessionTokenRef.current,
          prediction.provider
        );
        onChange({
          placeId: details.placeId || prediction.placeId,
          address: details.address || prediction.description,
          mainText: details.mainText || prediction.mainText,
          lat: typeof details.lat === 'number' ? details.lat : prediction.lat,
          lng: typeof details.lng === 'number' ? details.lng : prediction.lng,
        });
      } catch (err) {
        console.error('Place details lookup failed:', err);
      } finally {
        // Consume & reset session token after Place Details lookup
        sessionTokenRef.current = createSessionToken();
        lastFetchedKeyRef.current = null;
      }
    },
    [onChange]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setQuery(next);
    onChange({ address: next });
    if (next.trim().length >= 3) {
      setIsOpen(true);
    }
  };

  const handleClear = () => {
    skipNextFetchRef.current = true;
    setQuery('');
    setPredictions([]);
    setIsOpen(false);
    setFetchError(null);
    lastFetchedKeyRef.current = null;
    onChange({ address: '' });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || predictions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % predictions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? predictions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      void handleSelectPrediction(predictions[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-[#141517] mb-1.5"
      >
        {label}
        {required && <span className="text-red-600 ml-0.5">*</span>}
      </label>

      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className={`absolute left-3 w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 ${
            markerBadge === 'A'
              ? 'bg-[#141517] text-white'
              : 'bg-[#F5B800] text-[#141517]'
          }`}
        >
          {markerBadge}
        </span>

        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen && predictions.length > 0}
          aria-controls={listboxId}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (predictions.length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`w-full min-h-[46px] pl-11 pr-10 py-2.5 bg-white border rounded-xl text-sm text-[#141517] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#F5B800] focus:border-[#141517] transition-colors ${
            errorText ? 'border-red-500' : 'border-[#D9D9D2]'
          }`}
        />

        <div className="absolute right-2.5 flex items-center gap-1">
          {isLoading && (
            <Loader2 className="w-4 h-4 text-neutral-400 animate-spin" aria-hidden="true" />
          )}
          {query && !isLoading && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={`Clear ${label}`}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-neutral-400 hover:text-[#141517] hover:bg-neutral-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {errorText && (
        <p className="mt-1.5 text-xs text-red-600" role="alert">
          {errorText}
        </p>
      )}

      {fetchError && (
        <div
          className="mt-1.5 flex items-center justify-between gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2"
          role="alert"
        >
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => {
              lastFetchedKeyRef.current = null;
              setRetryCount((c) => c + 1);
            }}
            className="inline-flex items-center gap-1 font-semibold text-[#141517] underline shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Retry
          </button>
        </div>
      )}

      {isOpen && predictions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-40 mt-1.5 w-full bg-white border border-[#E5E5E0] rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto"
        >
          {predictions.map((pred, idx) => (
            <li key={pred.placeId} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                onClick={() => void handleSelectPrediction(pred)}
                className={`w-full text-left px-3.5 py-3 flex items-start gap-2.5 text-sm transition-colors border-b last:border-b-0 border-neutral-100 ${
                  idx === activeIndex ? 'bg-[#F7F7F5]' : 'hover:bg-[#F7F7F5]'
                }`}
              >
                <MapPin className="w-4 h-4 text-neutral-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-[#141517] truncate">
                    {pred.mainText}
                  </div>
                  {pred.secondaryText && (
                    <div className="text-xs text-neutral-500 truncate mt-0.5">
                      {pred.secondaryText}
                    </div>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
