-- get Quotes Taxi Quotation System — Supabase PostgreSQL Schema
-- Run via Supabase CLI (`supabase db push`) or Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Operator Profiles (linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.operator_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('admin', 'operator')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Vehicle Tariff Configuration (Admin-editable, never hardcoded)
CREATE TABLE IF NOT EXISTS public.tariff_configs (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  sedan_local_base NUMERIC(10, 2) NOT NULL DEFAULT 80,
  sedan_local_per_km NUMERIC(10, 2) NOT NULL DEFAULT 28,
  sedan_oneway_base NUMERIC(10, 2) NOT NULL DEFAULT 300,
  sedan_oneway_per_km NUMERIC(10, 2) NOT NULL DEFAULT 28,
  sedan_roundtrip_base NUMERIC(10, 2) NOT NULL DEFAULT 500,
  sedan_roundtrip_per_km NUMERIC(10, 2) NOT NULL DEFAULT 14,
  sedan_driver_beta NUMERIC(10, 2) NOT NULL DEFAULT 500,
  suv_local_base NUMERIC(10, 2) NOT NULL DEFAULT 100,
  suv_local_per_km NUMERIC(10, 2) NOT NULL DEFAULT 45,
  suv_oneway_base NUMERIC(10, 2) NOT NULL DEFAULT 340,
  suv_oneway_per_km NUMERIC(10, 2) NOT NULL DEFAULT 45,
  suv_roundtrip_base NUMERIC(10, 2) NOT NULL DEFAULT 500,
  suv_roundtrip_per_km NUMERIC(10, 2) NOT NULL DEFAULT 20,
  suv_driver_beta NUMERIC(10, 2) NOT NULL DEFAULT 600,
  extra_time_charge_per_hour NUMERIC(10, 2) NOT NULL DEFAULT 150,
  free_waiting_allowance_hours NUMERIC(5, 2) NOT NULL DEFAULT 2,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id)
);

-- 3. Company Branding & Admin Settings
CREATE TABLE IF NOT EXISTS public.company_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  company_name TEXT NOT NULL DEFAULT 'get Quotes',
  tagline TEXT NOT NULL DEFAULT 'Executive Taxi & Outstation Travel',
  contact_number TEXT NOT NULL DEFAULT '+91 98450 00000',
  secondary_phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT 'bookings@getquotes.in',
  address TEXT NOT NULL DEFAULT 'No. 42, MG Road, Bengaluru, Karnataka 560001',
  logo_url TEXT,
  pdf_header_note TEXT NOT NULL DEFAULT 'Consolidated Travel Quotation',
  pdf_footer_note TEXT NOT NULL DEFAULT 'Thank you for choosing get Quotes. Safe and comfortable journeys.',
  allow_manual_adjustment BOOLEAN NOT NULL DEFAULT TRUE,
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  disclaimer_text TEXT NOT NULL DEFAULT 'Toll, parking and state permit charges are extra and payable separately as applicable.',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id)
);

-- 4. Quotations Ledger (preserves full tariff & internal breakdown snapshot for audit)
CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL,
  customer_mobile TEXT NOT NULL DEFAULT '',
  pickup_address TEXT NOT NULL,
  pickup_place_id TEXT,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  drop_address TEXT NOT NULL,
  drop_place_id TEXT,
  drop_lat DOUBLE PRECISION,
  drop_lng DOUBLE PRECISION,
  pickup_date DATE NOT NULL,
  pickup_time TIME NOT NULL,
  drop_date DATE NOT NULL,
  drop_time TIME NOT NULL,
  vehicle_category TEXT NOT NULL CHECK (vehicle_category IN ('SEDAN', 'SUV')),
  trip_type TEXT NOT NULL CHECK (trip_type IN ('LOCAL', 'OUTSTATION_ONE_WAY', 'OUTSTATION_ROUND_TRIP')),
  distance_km NUMERIC(10, 2) NOT NULL,
  driving_duration_minutes INTEGER NOT NULL,
  is_complete_round_trip_route BOOLEAN NOT NULL DEFAULT FALSE,
  encoded_polyline TEXT NOT NULL DEFAULT '',
  estimated_toll_amount NUMERIC(10, 2),
  estimated_toll_currency TEXT,
  -- Internal pricing fields (strictly operator-only, never exposed to customers)
  internal_base_fare NUMERIC(10, 2) NOT NULL,
  internal_per_km_rate NUMERIC(10, 2) NOT NULL,
  internal_distance_fare NUMERIC(10, 2) NOT NULL,
  internal_driver_beta NUMERIC(10, 2) NOT NULL DEFAULT 0,
  internal_free_allowance_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  internal_booking_duration_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  internal_extra_hours INTEGER NOT NULL DEFAULT 0,
  internal_extra_time_charge NUMERIC(10, 2) NOT NULL DEFAULT 0,
  manual_adjustment NUMERIC(10, 2) NOT NULL DEFAULT 0,
  final_quoted_amount NUMERIC(10, 2) NOT NULL,
  tariff_snapshot JSONB NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'SAVED' CHECK (status IN ('DRAFT', 'SAVED', 'SHARED')),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_quotations_number ON public.quotations(quotation_number);
CREATE INDEX IF NOT EXISTS idx_quotations_customer_name ON public.quotations(customer_name);
CREATE INDEX IF NOT EXISTS idx_quotations_pickup_date ON public.quotations(pickup_date DESC);
CREATE INDEX IF NOT EXISTS idx_quotations_created_at ON public.quotations(created_at DESC);

-- Seed default singleton rows
INSERT INTO public.tariff_configs (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.company_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Enable Row Level Security
ALTER TABLE public.operator_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tariff_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;

-- Policies: Authenticated operators can read tariffs/settings and manage quotations; admins update tariffs/settings
CREATE POLICY "Authenticated operators read tariffs"
  ON public.tariff_configs FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins update tariffs"
  ON public.tariff_configs FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.operator_profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Authenticated operators read company settings"
  ON public.company_settings FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins update company settings"
  ON public.company_settings FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.operator_profiles p WHERE p.id = auth.uid() AND p.role = 'admin'));

CREATE POLICY "Authenticated operators manage quotations"
  ON public.quotations FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Customer-safe database view (strictly excludes internal pricing columns)
CREATE OR REPLACE VIEW public.customer_quotations_public AS
SELECT
  quotation_number,
  customer_name,
  customer_mobile,
  pickup_address,
  drop_address,
  pickup_date,
  pickup_time,
  drop_date,
  drop_time,
  vehicle_category,
  trip_type,
  distance_km,
  driving_duration_minutes,
  final_quoted_amount,
  created_at
FROM public.quotations;
