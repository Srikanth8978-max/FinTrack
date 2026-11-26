-- ==============================================================================
-- Migration: Create compound_interest_borrowed_records table with RLS
-- Project: FinTrack — Personal Finance & Loan Tracking System
-- Description: Stores user-specific compound interest borrowed loan records with Row Level Security.
-- ==============================================================================

-- 1. Create Table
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

    -- Integrity & Domain Constraints
    CONSTRAINT chk_ci_lender_name_not_empty CHECK (char_length(trim(lender_name)) > 0),
    CONSTRAINT chk_ci_principal_positive CHECK (principal > 0),
    CONSTRAINT chk_ci_interest_rate_non_negative CHECK (interest_rate >= 0),
    CONSTRAINT chk_ci_frequency_valid CHECK (compounding_frequency IN ('monthly', 'quarterly', 'half-yearly', 'yearly')),
    CONSTRAINT chk_ci_duration_positive CHECK (duration_months > 0),
    CONSTRAINT chk_ci_interest_amount_non_negative CHECK (interest_amount >= 0),
    CONSTRAINT chk_ci_total_repayment_valid CHECK (total_repayment >= principal),
    CONSTRAINT chk_ci_status_valid CHECK (status IN ('active', 'repaid'))
);

-- 2. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_user_id 
    ON public.compound_interest_borrowed_records(user_id);

CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_user_status 
    ON public.compound_interest_borrowed_records(user_id, status);

CREATE INDEX IF NOT EXISTS idx_ci_borrowed_records_created_at 
    ON public.compound_interest_borrowed_records(created_at DESC);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.compound_interest_borrowed_records ENABLE ROW LEVEL SECURITY;

-- 4. Clean existing policies (idempotency)
DROP POLICY IF EXISTS "Users can view their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can insert their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can update their own compound borrowed records" ON public.compound_interest_borrowed_records;
DROP POLICY IF EXISTS "Users can delete their own compound borrowed records" ON public.compound_interest_borrowed_records;

-- 5. Row Level Security Policies (Enforce auth.uid() = user_id for all operations)
CREATE POLICY "Users can view their own compound borrowed records"
    ON public.compound_interest_borrowed_records
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own compound borrowed records"
    ON public.compound_interest_borrowed_records
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own compound borrowed records"
    ON public.compound_interest_borrowed_records
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own compound borrowed records"
    ON public.compound_interest_borrowed_records
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- 6. Hardened Column Privileges for Authenticated Role
REVOKE UPDATE ON public.compound_interest_borrowed_records FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.compound_interest_borrowed_records TO authenticated;
GRANT UPDATE (status, repaid_at) ON public.compound_interest_borrowed_records TO authenticated;

