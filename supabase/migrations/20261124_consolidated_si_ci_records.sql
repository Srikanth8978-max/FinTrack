-- ==============================================================================
-- Migration: Consolidated Simple Interest & Compound Interest Tables with RLS & Grants
-- Project: FinTrack — Personal Finance & Loan Tracking System
-- Description: Creates missing tables, indexes, RLS policies, and authenticated grants
--              required for Unified Dashboard, SI Borrow, SI Lend, and CI Borrow.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Simple Interest Borrowed Records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.simple_interest_borrowed_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    lender_name TEXT NOT NULL,
    principal NUMERIC(18, 2) NOT NULL,
    interest_rate NUMERIC NOT NULL,
    rate_period TEXT NOT NULL,
    duration_months INTEGER NOT NULL,
    interest_amount NUMERIC(18, 2) NOT NULL,
    total_repayment NUMERIC(18, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    repaid_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_si_borrow_lender_not_empty CHECK (char_length(trim(lender_name)) > 0),
    CONSTRAINT chk_si_borrow_principal_positive CHECK (principal > 0),
    CONSTRAINT chk_si_borrow_rate_non_negative CHECK (interest_rate >= 0),
    CONSTRAINT chk_si_borrow_rate_period_valid CHECK (rate_period IN ('monthly', 'annual')),
    CONSTRAINT chk_si_borrow_duration_positive CHECK (duration_months > 0),
    CONSTRAINT chk_si_borrow_interest_non_negative CHECK (interest_amount >= 0),
    CONSTRAINT chk_si_borrow_total_repayment_valid CHECK (total_repayment >= principal),
    CONSTRAINT chk_si_borrow_status_valid CHECK (status IN ('active', 'repaid'))
);

CREATE INDEX IF NOT EXISTS idx_borrowed_records_user_id 
    ON public.simple_interest_borrowed_records(user_id);
CREATE INDEX IF NOT EXISTS idx_borrowed_records_user_status 
    ON public.simple_interest_borrowed_records(user_id, status);
CREATE INDEX IF NOT EXISTS idx_borrowed_records_created_at 
    ON public.simple_interest_borrowed_records(created_at DESC);

ALTER TABLE public.simple_interest_borrowed_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own borrowed records" ON public.simple_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can insert their own borrowed records" ON public.simple_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can update their own borrowed records" ON public.simple_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can delete their own borrowed records" ON public.simple_interest_borrowed_records;

CREATE POLICY "Users can view their own borrowed records"
    ON public.simple_interest_borrowed_records FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own borrowed records"
    ON public.simple_interest_borrowed_records FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own borrowed records"
    ON public.simple_interest_borrowed_records FOR UPDATE TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own borrowed records"
    ON public.simple_interest_borrowed_records FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

REVOKE UPDATE ON public.simple_interest_borrowed_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.simple_interest_borrowed_records TO authenticated;
GRANT UPDATE (status, repaid_at) ON public.simple_interest_borrowed_records TO authenticated;


-- ------------------------------------------------------------------------------
-- 2. Simple Interest Lent Records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.simple_interest_lent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    borrower_name TEXT NOT NULL,
    principal NUMERIC(18, 2) NOT NULL,
    interest_rate NUMERIC NOT NULL,
    rate_period TEXT NOT NULL,
    duration_months INTEGER NOT NULL,
    interest_amount NUMERIC(18, 2) NOT NULL,
    total_receivable NUMERIC(18, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    received_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_si_lent_borrower_not_empty CHECK (char_length(trim(borrower_name)) > 0),
    CONSTRAINT chk_si_lent_principal_positive CHECK (principal > 0),
    CONSTRAINT chk_si_lent_rate_non_negative CHECK (interest_rate >= 0),
    CONSTRAINT chk_si_lent_rate_period_valid CHECK (rate_period IN ('monthly', 'annual')),
    CONSTRAINT chk_si_lent_duration_positive CHECK (duration_months > 0),
    CONSTRAINT chk_si_lent_interest_non_negative CHECK (interest_amount >= 0),
    CONSTRAINT chk_si_lent_total_receivable_valid CHECK (total_receivable >= principal),
    CONSTRAINT chk_si_lent_status_valid CHECK (status IN ('active', 'received'))
);

CREATE INDEX IF NOT EXISTS idx_lent_records_user_id 
    ON public.simple_interest_lent_records(user_id);
CREATE INDEX IF NOT EXISTS idx_lent_records_user_status 
    ON public.simple_interest_lent_records(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lent_records_created_at 
    ON public.simple_interest_lent_records(created_at DESC);

ALTER TABLE public.simple_interest_lent_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own lent records" ON public.simple_interest_lent_records;
DROP POLICY IF EXISTS "Users can insert their own lent records" ON public.simple_interest_lent_records;
DROP POLICY IF EXISTS "Users can update their own lent records" ON public.simple_interest_lent_records;
DROP POLICY IF EXISTS "Users can delete their own lent records" ON public.simple_interest_lent_records;

CREATE POLICY "Users can view their own lent records"
    ON public.simple_interest_lent_records FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own lent records"
    ON public.simple_interest_lent_records FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own lent records"
    ON public.simple_interest_lent_records FOR UPDATE TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own lent records"
    ON public.simple_interest_lent_records FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

REVOKE UPDATE ON public.simple_interest_lent_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.simple_interest_lent_records TO authenticated;
GRANT UPDATE (status, received_at) ON public.simple_interest_lent_records TO authenticated;


-- ------------------------------------------------------------------------------
-- 3. Compound Interest Borrowed Records
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.compound_interest_borrowed_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    lender_name TEXT NOT NULL,
    principal NUMERIC(18, 2) NOT NULL,
    interest_rate NUMERIC NOT NULL,
    compounding_frequency TEXT NOT NULL,
    duration_months INTEGER NOT NULL,
    interest_amount NUMERIC(18, 2) NOT NULL,
    total_repayment NUMERIC(18, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    repaid_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_ci_borrow_lender_not_empty CHECK (char_length(trim(lender_name)) > 0),
    CONSTRAINT chk_ci_borrow_principal_positive CHECK (principal > 0),
    CONSTRAINT chk_ci_borrow_rate_non_negative CHECK (interest_rate >= 0),
    CONSTRAINT chk_ci_borrow_frequency_valid CHECK (compounding_frequency IN ('monthly', 'quarterly', 'half-yearly', 'yearly')),
    CONSTRAINT chk_ci_borrow_duration_positive CHECK (duration_months > 0),
    CONSTRAINT chk_ci_borrow_interest_non_negative CHECK (interest_amount >= 0),
    CONSTRAINT chk_ci_borrow_total_repayment_valid CHECK (total_repayment >= principal),
    CONSTRAINT chk_ci_borrow_status_valid CHECK (status IN ('active', 'repaid'))
);

CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_user_id 
    ON public.compound_interest_borrowed_records(user_id);
CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_user_status 
    ON public.compound_interest_borrowed_records(user_id, status);
CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_created_at 
    ON public.compound_interest_borrowed_records(created_at DESC);

ALTER TABLE public.compound_interest_borrowed_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can insert their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can update their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can delete their own compound borrowed records" ON public.compound_interest_borrowed_records;

CREATE POLICY "Users can view their own compound borrowed records"
    ON public.compound_interest_borrowed_records FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own compound borrowed records"
    ON public.compound_interest_borrowed_records FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own compound borrowed records"
    ON public.compound_interest_borrowed_records FOR UPDATE TO authenticated
    USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own compound borrowed records"
    ON public.compound_interest_borrowed_records FOR DELETE TO authenticated
    USING (auth.uid() = user_id);

REVOKE UPDATE ON public.compound_interest_borrowed_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.compound_interest_borrowed_records TO authenticated;
GRANT UPDATE (status, repaid_at) ON public.compound_interest_borrowed_records TO authenticated;

COMMIT;
