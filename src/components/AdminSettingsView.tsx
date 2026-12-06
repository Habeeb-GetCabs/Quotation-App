import React, { useEffect, useState } from 'react';
import { Building2, Check, Loader2, Save, Trash2, Upload } from 'lucide-react';
import type { CompanySettings } from '../types/quotation';

interface AdminSettingsViewProps {
  settings: CompanySettings;
  onSave: (next: CompanySettings) => Promise<void>;
}

export function AdminSettingsView({ settings, onSave }: AdminSettingsViewProps) {
  const [draft, setDraft] = useState<CompanySettings>(() => ({ ...settings }));
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft({ ...settings });
  }, [settings]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid PNG or JPG image for the company logo.');
      return;
    }
    if (file.size > 1_000_000) {
      setErrorMsg('Logo file size must be under 1 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);
    if (!draft.companyName.trim()) {
      setErrorMsg('Company name is required.');
      return;
    }
    setIsSaving(true);
    try {
      await onSave(draft);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save admin settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#141517]">
            Admin Settings
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Manage company branding, PDF quotation layout text, contact details, and manual quotation adjustment controls.
          </p>
        </div>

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
          Save Settings
        </button>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2"
        >
          <Check className="w-4 h-4 text-emerald-700" />
          <span>Company and PDF branding settings saved.</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Company Profile */}
        <section className="lg:col-span-7 bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-semibold text-[#141517]">
            <Building2 className="w-4 h-4 text-neutral-500" />
            <h2>Company Profile & Contact</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="qs-company-name"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Company Name<span className="text-red-600">*</span>
              </label>
              <input
                id="qs-company-name"
                type="text"
                required
                value={draft.companyName}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, companyName: e.target.value }))
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>

            <div>
              <label
                htmlFor="qs-company-tagline"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Business Tagline
              </label>
              <input
                id="qs-company-tagline"
                type="text"
                value={draft.tagline}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, tagline: e.target.value }))
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>

            <div>
              <label
                htmlFor="qs-company-phone"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Primary Contact Number
              </label>
              <input
                id="qs-company-phone"
                type="tel"
                value={draft.contactNumber}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, contactNumber: e.target.value }))
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>

            <div>
              <label
                htmlFor="qs-company-phone2"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Secondary Phone (Optional)
              </label>
              <input
                id="qs-company-phone2"
                type="tel"
                value={draft.secondaryPhone}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, secondaryPhone: e.target.value }))
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] tabular-nums-mono focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="qs-company-email"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Booking Email
              </label>
              <input
                id="qs-company-email"
                type="email"
                value={draft.email}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, email: e.target.value }))
                }
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="qs-company-address"
                className="block text-sm font-medium text-[#141517] mb-1.5"
              >
                Office Address (Printed on PDF Footer)
              </label>
              <textarea
                id="qs-company-address"
                rows={2}
                value={draft.address}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, address: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#F5B800]"
              />
            </div>
          </div>
        </section>

        {/* Logo, PDF Branding & Controls */}
        <section className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#141517]">Company Logo</h2>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#141517] text-[#F5B800] flex items-center justify-center font-display font-extrabold text-lg overflow-hidden shrink-0">
                {draft.logoDataUrl ? (
                  <img
                    src={draft.logoDataUrl}
                    alt="Company logo preview"
                    className="w-full h-full object-contain bg-white p-1.5"
                  />
                ) : (
                  (draft.companyName || 'get Quotes')
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase() || 'GQ'
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D9D9D2] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#141517] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload PNG/JPG
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                {draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, logoDataUrl: null }))
                    }
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#141517]">
              PDF & Quotation Controls
            </h2>

            <div>
              <label
                htmlFor="qs-pdf-header"
                className="block text-xs font-medium text-neutral-600 mb-1"
              >
                PDF Header Label
              </label>
              <input
                id="qs-pdf-header"
                type="text"
                value={draft.pdfHeaderNote}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, pdfHeaderNote: e.target.value }))
                }
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517]"
              />
            </div>

            <div>
              <label
                htmlFor="qs-pdf-footer"
                className="block text-xs font-medium text-neutral-600 mb-1"
              >
                PDF Footer Message
              </label>
              <input
                id="qs-pdf-footer"
                type="text"
                value={draft.pdfFooterNote}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, pdfFooterNote: e.target.value }))
                }
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517]"
              />
            </div>

            <div>
              <label
                htmlFor="qs-disclaimer-text"
                className="block text-xs font-medium text-neutral-600 mb-1"
              >
                Customer Additional-Charges Disclaimer
              </label>
              <textarea
                id="qs-disclaimer-text"
                rows={2}
                value={draft.disclaimerText}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, disclaimerText: e.target.value }))
                }
                className="w-full px-3 py-2 bg-white border border-[#D9D9D2] rounded-xl text-sm text-[#141517]"
              />
            </div>

            <label className="flex items-start gap-3 pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.allowManualAdjustment}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    allowManualAdjustment: e.target.checked,
                  }))
                }
                className="mt-1 w-4 h-4 rounded accent-[#141517]"
              />
              <div>
                <div className="text-sm font-medium text-[#141517]">
                  Allow Manual Quotation Adjustment
                </div>
                <div className="text-xs text-neutral-500">
                  Permits operators to adjust the final consolidated price before saving or sharing.
                </div>
              </div>
            </label>
          </div>
        </section>
      </div>
    </form>
  );
}
