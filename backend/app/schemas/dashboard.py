"""Pydantic schemas for Unified Financial Dashboard API."""

from typing import List, Optional
from pydantic import BaseModel, Field


class NextEmiPayment(BaseModel):
    """Next unpaid or earliest overdue EMI payment across all loans."""
    loan_id: str
    loan_purpose: str
    instalment_number: int
    emi_amount: str
    due_date: str
    status: str = Field(description="'overdue', 'due_today', or 'upcoming'")
    days_difference: int = Field(description="Negative for overdue, 0 for today, positive for upcoming")


class UpcomingEmiPayment(BaseModel):
    """Individual item in the upcoming/overdue EMI schedule list."""
    loan_id: str
    loan_purpose: str
    instalment_number: int
    emi_amount: str
    due_date: str
    status: str = Field(description="'overdue', 'due_today', or 'upcoming'")
    days_difference: int


class BorrowingDistributionItem(BaseModel):
    """Principal distribution breakdown across borrowing categories."""
    category: str
    total_principal: str
    percentage: float


class EmiLoanProgressItem(BaseModel):
    """Repayment progress for an active EMI loan."""
    loan_id: str
    loan_purpose: str
    principal: str
    monthly_emi: str
    paid_instalments: int
    total_instalments: int
    remaining_instalments: int
    estimated_outstanding_principal: str
    progress_percentage: float


class RecentActivityItem(BaseModel):
    """Recent financial transaction, loan creation, or repayment milestone."""
    id: str
    event_type: str = Field(description="'loan_created', 'loan_repaid', 'loan_received', 'installment_paid'")
    category: str
    title: str
    amount: str
    timestamp: str
    status: Optional[str] = None


class DashboardSummaryResponse(BaseModel):
    """Consolidated financial summary response for the authenticated user."""

    # 1. Total Borrowed Principal (Historical sum across all borrow categories, including completed)
    total_borrowed_principal: str
    si_borrowed_principal: str
    ci_borrowed_principal: str
    emi_borrowed_principal: str

    # 2. Total Lent Principal (Historical sum across all lent records)
    total_lent_principal: str

    # 3. Outstanding Borrowed Principal (Estimated remaining liability on active loans)
    outstanding_borrowed_principal: str
    si_outstanding_principal: str
    ci_outstanding_principal: str
    emi_outstanding_principal: str

    # 4. Outstanding Lent Principal (Active receivable from lent records)
    outstanding_lent_principal: str

    # 5. Active Loans Count (Borrowing records currently active)
    active_loans_count: int
    si_active_count: int
    ci_active_count: int
    emi_active_count: int

    # 6. Next Upcoming/Overdue EMI Payment
    next_emi_payment: Optional[NextEmiPayment] = None

    # 7. Upcoming EMI Payments List (Sorted by due_date ascending)
    upcoming_emi_payments: List[UpcomingEmiPayment] = []

    # 8. Borrowing Distribution Breakdown
    borrowing_distribution: List[BorrowingDistributionItem] = []

    # 9. Active EMI Repayment Progress
    emi_repayment_progress: List[EmiLoanProgressItem] = []

    # 10. Recent Financial Activity Timeline
    recent_activities: List[RecentActivityItem] = []
