-- ==============================================================================
-- Migration: Create and Harden emi_loans and emi_installments tables with RLS
-- Project: FinTrack — Personal Finance & Loan Tracking System
-- Description: Stores user-specific reducing balance EMI loans and month-by-month
--              instalment payment schedules with comprehensive mathematical CHECK
--              constraints, Row Level Security, immutability triggers, and chronological
--              order enforcement.
-- ==============================================================================

-- 1. Create emi_loans Table
CREATE TABLE IF NOT EXISTS public.emi_loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    loan_purpose TEXT NOT NULL,
    principal NUMERIC(18, 2) NOT NULL,
    interest_rate NUMERIC NOT NULL,
    rate_period TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    duration_months INTEGER NOT NULL,
    monthly_emi NUMERIC(18, 2) NOT NULL,
    total_interest NUMERIC(18, 2) NOT NULL,
    total_repayment NUMERIC(18, 2) NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Mathematical & Domain Integrity Constraints
    CONSTRAINT chk_emi_purpose_not_empty CHECK (char_length(trim(loan_purpose)) > 0),
    CONSTRAINT chk_emi_principal_positive CHECK (principal > 0),
    CONSTRAINT chk_emi_rate_non_negative CHECK (interest_rate >= 0),
    CONSTRAINT chk_emi_rate_period_valid CHECK (rate_period IN ('monthly', 'annual')),
    CONSTRAINT chk_emi_dates_valid CHECK (end_date > start_date),
    CONSTRAINT chk_emi_duration_positive CHECK (duration_months > 0),
    CONSTRAINT chk_emi_monthly_emi_positive CHECK (monthly_emi > 0),
    CONSTRAINT chk_emi_total_interest_non_negative CHECK (total_interest >= 0),
    CONSTRAINT chk_emi_total_repayment_valid CHECK (total_repayment >= principal),
    CONSTRAINT chk_emi_repayment_sum CHECK (total_repayment = principal + total_interest),
    CONSTRAINT chk_emi_status_valid CHECK (status IN ('active', 'completed'))
);

-- 2. Create emi_installments Table
CREATE TABLE IF NOT EXISTS public.emi_installments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID NOT NULL REFERENCES public.emi_loans(id) ON DELETE CASCADE,
    instalment_number INTEGER NOT NULL,
    due_date DATE NOT NULL,
    emi_amount NUMERIC(18, 2) NOT NULL,
    principal_component NUMERIC(18, 2) NOT NULL,
    interest_component NUMERIC(18, 2) NOT NULL,
    opening_principal NUMERIC(18, 2) NOT NULL,
    closing_principal NUMERIC(18, 2) NOT NULL,
    is_paid BOOLEAN NOT NULL DEFAULT FALSE,
    paid_at TIMESTAMPTZ NULL,

    -- Financial & Mathematical Consistency Constraints
    CONSTRAINT chk_inst_num_positive CHECK (instalment_number > 0),
    CONSTRAINT chk_inst_amounts CHECK (
        emi_amount > 0 AND 
        principal_component >= 0 AND 
        interest_component >= 0 AND 
        opening_principal >= 0 AND 
        closing_principal >= 0
    ),
    CONSTRAINT chk_inst_principal_le_opening CHECK (principal_component <= opening_principal),
    CONSTRAINT chk_inst_emi_sum CHECK (emi_amount = principal_component + interest_component),
    CONSTRAINT chk_inst_principal_balance CHECK (opening_principal - principal_component = closing_principal),
    CONSTRAINT chk_inst_paid_consistency CHECK (
        (is_paid = FALSE AND paid_at IS NULL) OR 
        (is_paid = TRUE AND paid_at IS NOT NULL)
    ),
    CONSTRAINT uq_loan_instalment UNIQUE (loan_id, instalment_number)
);

-- 3. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_emi_loans_user_id 
    ON public.emi_loans(user_id);

CREATE INDEX IF NOT EXISTS idx_emi_loans_user_status 
    ON public.emi_loans(user_id, status);

CREATE INDEX IF NOT EXISTS idx_emi_loans_created_at 
    ON public.emi_loans(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_emi_installments_loan_id 
    ON public.emi_installments(loan_id);

CREATE INDEX IF NOT EXISTS idx_emi_installments_loan_order 
    ON public.emi_installments(loan_id, instalment_number);

CREATE INDEX IF NOT EXISTS idx_emi_installments_loan_paid 
    ON public.emi_installments(loan_id, is_paid);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.emi_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emi_installments ENABLE ROW LEVEL SECURITY;

-- 5. Clean Existing Policies (Ensures Idempotency & Removes Unwanted DELETE Policies)
DROP POLICY IF EXISTS "Users can view their own emi loans" ON public.emi_loans;
DROP POLICY IF EXISTS "Users can insert their own emi loans" ON public.emi_loans;
DROP POLICY IF EXISTS "Users can update their own emi loans" ON public.emi_loans;
DROP POLICY IF EXISTS "Users can delete their own emi loans" ON public.emi_loans;

DROP POLICY IF EXISTS "Users can view their own emi installments" ON public.emi_installments;
DROP POLICY IF EXISTS "Users can insert their own emi installments" ON public.emi_installments;
DROP POLICY IF EXISTS "Users can update their own emi installments" ON public.emi_installments;
DROP POLICY IF EXISTS "Users can delete their own emi installments" ON public.emi_installments;

-- 6. Row Level Security Policies for emi_loans (SELECT, INSERT, UPDATE only — NO DELETE)
CREATE POLICY "Users can view their own emi loans"
    ON public.emi_loans
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own emi loans"
    ON public.emi_loans
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own emi loans"
    ON public.emi_loans
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Note: DELETE policy intentionally omitted for emi_loans per product specifications.

-- 7. Row Level Security Policies for emi_installments (Scoped via Parent Loan Ownership)
CREATE POLICY "Users can view their own emi installments"
    ON public.emi_installments
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.emi_loans
            WHERE public.emi_loans.id = public.emi_installments.loan_id
              AND public.emi_loans.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert their own emi installments"
    ON public.emi_installments
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.emi_loans
            WHERE public.emi_loans.id = public.emi_installments.loan_id
              AND public.emi_loans.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can update their own emi installments"
    ON public.emi_installments
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.emi_loans
            WHERE public.emi_loans.id = public.emi_installments.loan_id
              AND public.emi_loans.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.emi_loans
            WHERE public.emi_loans.id = public.emi_installments.loan_id
              AND public.emi_loans.user_id = auth.uid()
        )
    );

-- Note: DELETE policy intentionally omitted for emi_installments per product specifications.

-- 8. Immutability Triggers (Prevent Direct Modification of Calculated Financial Values)
CREATE OR REPLACE FUNCTION public.prevent_emi_loan_financials_mutation()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    IF NEW.user_id <> OLD.user_id OR
       NEW.principal <> OLD.principal OR
       NEW.interest_rate <> OLD.interest_rate OR
       NEW.rate_period <> OLD.rate_period OR
       NEW.start_date <> OLD.start_date OR
       NEW.end_date <> OLD.end_date OR
       NEW.duration_months <> OLD.duration_months OR
       NEW.monthly_emi <> OLD.monthly_emi OR
       NEW.total_interest <> OLD.total_interest OR
       NEW.total_repayment <> OLD.total_repayment OR
       NEW.created_at <> OLD.created_at THEN
        RAISE EXCEPTION 'Financial terms and calculated totals of an EMI loan are immutable.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_emi_loan_financials ON public.emi_loans;
CREATE TRIGGER trg_prevent_emi_loan_financials
    BEFORE UPDATE ON public.emi_loans
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_emi_loan_financials_mutation();


CREATE OR REPLACE FUNCTION public.prevent_emi_installment_financials_mutation()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    IF NEW.loan_id <> OLD.loan_id OR
       NEW.instalment_number <> OLD.instalment_number OR
       NEW.due_date <> OLD.due_date OR
       NEW.emi_amount <> OLD.emi_amount OR
       NEW.principal_component <> OLD.principal_component OR
       NEW.interest_component <> OLD.interest_component OR
       NEW.opening_principal <> OLD.opening_principal OR
       NEW.closing_principal <> OLD.closing_principal THEN
        RAISE EXCEPTION 'Scheduled financial calculations on an instalment cannot be modified.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_emi_installment_financials ON public.emi_installments;
CREATE TRIGGER trg_prevent_emi_installment_financials
    BEFORE UPDATE ON public.emi_installments
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_emi_installment_financials_mutation();

-- 9. Chronological Payment Order Enforcement Trigger with Row-Level Serialization
CREATE OR REPLACE FUNCTION public.enforce_emi_installment_payment_order()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    prior_unpaid_count INTEGER;
    subsequent_paid_count INTEGER;
BEGIN
    -- Only evaluate when is_paid status changes
    IF NEW.is_paid IS DISTINCT FROM OLD.is_paid THEN
        -- CRITICAL CONCURRENCY SAFEGUARD:
        -- Acquire exclusive row-level lock on parent loan to serialize all concurrent payment/undo
        -- transactions for this loan, eliminating race conditions between simultaneous requests.
        PERFORM 1 
        FROM public.emi_loans 
        WHERE id = NEW.loan_id 
        FOR UPDATE;

        -- Case 1: Marking as paid (is_paid = TRUE)
        IF NEW.is_paid = TRUE THEN
            SELECT count(*) INTO prior_unpaid_count
            FROM public.emi_installments
            WHERE loan_id = NEW.loan_id
              AND instalment_number < NEW.instalment_number
              AND is_paid = FALSE;

            IF prior_unpaid_count > 0 THEN
                RAISE EXCEPTION 'Instalments must be paid in strict chronological order. Earlier instalments remain unpaid.';
            END IF;
        END IF;

        -- Case 2: Undoing payment (is_paid = FALSE)
        IF NEW.is_paid = FALSE THEN
            SELECT count(*) INTO subsequent_paid_count
            FROM public.emi_installments
            WHERE loan_id = NEW.loan_id
              AND instalment_number > NEW.instalment_number
              AND is_paid = TRUE;

            IF subsequent_paid_count > 0 THEN
                RAISE EXCEPTION 'Only the most recently paid instalment can be undone. Subsequent paid instalments exist.';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_emi_payment_order ON public.emi_installments;
CREATE TRIGGER trg_enforce_emi_payment_order
    BEFORE UPDATE ON public.emi_installments
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_emi_installment_payment_order();

-- 10. Creation Integrity Triggers (Prevent Fabricated Records via Direct Supabase PostgREST API)
CREATE OR REPLACE FUNCTION public.enforce_emi_loan_insert_defaults()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
    -- Newly created loans must always begin in 'active' status
    IF NEW.status IS NOT NULL AND NEW.status <> 'active' THEN
        RAISE EXCEPTION 'New EMI loans must be created with active status.';
    END IF;
    NEW.status := 'active';
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_emi_loan_insert ON public.emi_loans;
CREATE TRIGGER trg_enforce_emi_loan_insert
    BEFORE INSERT ON public.emi_loans
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_emi_loan_insert_defaults();


CREATE OR REPLACE FUNCTION public.enforce_emi_installment_insert_defaults()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_loan_principal NUMERIC(18, 2);
BEGIN
    -- Newly inserted instalments must NOT be pre-marked as paid
    IF NEW.is_paid = TRUE OR NEW.paid_at IS NOT NULL THEN
        RAISE EXCEPTION 'New EMI instalments cannot be pre-marked as paid upon creation.';
    END IF;

    -- Validate parent loan existence and match principal for instalment #1
    SELECT principal INTO v_loan_principal
    FROM public.emi_loans
    WHERE id = NEW.loan_id;

    IF v_loan_principal IS NULL THEN
        RAISE EXCEPTION 'Parent EMI loan not found.';
    END IF;

    IF NEW.instalment_number = 1 THEN
        IF NEW.opening_principal <> v_loan_principal THEN
            RAISE EXCEPTION 'Instalment 1 opening principal (%) must match loan principal (%).', NEW.opening_principal, v_loan_principal;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_emi_installment_insert ON public.emi_installments;
CREATE TRIGGER trg_enforce_emi_installment_insert
    BEFORE INSERT ON public.emi_installments
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_emi_installment_insert_defaults();

-- 11. Table Grants & Column Privilege Hardening
-- Step A: Explicitly revoke ALL privileges (including inherited and PUBLIC grants)
REVOKE ALL ON public.emi_loans FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.emi_installments FROM PUBLIC, anon, authenticated;

-- Step B: Explicitly revoke table-wide UPDATE and DELETE
REVOKE UPDATE, DELETE ON public.emi_loans FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE ON public.emi_installments FROM PUBLIC, anon, authenticated;

-- Step C: Grant table-level SELECT and INSERT to authenticated role
GRANT SELECT, INSERT ON public.emi_loans TO authenticated;
GRANT SELECT, INSERT ON public.emi_installments TO authenticated;

-- Step D: Grant column-level UPDATE ONLY on allowable fields
-- On emi_loans: only 'status' can be updated by authenticated users
GRANT UPDATE (status) ON public.emi_loans TO authenticated;

-- On emi_installments: only 'is_paid' and 'paid_at' can be updated by authenticated users
GRANT UPDATE (is_paid, paid_at) ON public.emi_installments TO authenticated;
