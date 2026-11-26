"""Service for aggregating Unified Financial Dashboard data."""

from datetime import date, datetime
from decimal import Decimal
from typing import Dict, Any, List, Optional

from app.repositories.borrowed_records_repo import borrowed_repo
from app.repositories.lent_records_repo import lent_repo
from app.repositories.compound_borrowed_records_repo import compound_borrowed_repo
from app.repositories.emi_loans_repo import emi_repo
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    NextEmiPayment,
    UpcomingEmiPayment,
    BorrowingDistributionItem,
    EmiLoanProgressItem,
    RecentActivityItem,
)


class DashboardService:
    """Consolidates financial metrics across SI, CI, and EMI loan domains."""

    def __init__(
        self,
        si_borrow_repo=borrowed_repo,
        si_lend_repo=lent_repo,
        ci_borrow_repo=compound_borrowed_repo,
        emi_loan_repo=emi_repo,
    ):
        self.si_borrow_repo = si_borrow_repo
        self.si_lend_repo = si_lend_repo
        self.ci_borrow_repo = ci_borrow_repo
        self.emi_loan_repo = emi_loan_repo

    def get_user_dashboard_summary(
        self, user_id: str, access_token: str
    ) -> DashboardSummaryResponse:
        """
        Aggregate real financial records for the authenticated user with Decimal precision.
        """
        # 1. Fetch user data from existing repositories
        si_borrow_records = self.si_borrow_repo.get_by_user(user_id, access_token) or []
        si_lend_records = self.si_lend_repo.get_by_user(user_id, access_token) or []
        ci_borrow_records = self.ci_borrow_repo.get_by_user(user_id, access_token) or []
        emi_loans = self.emi_loan_repo.get_loans_by_user(user_id, access_token) or []

        # 2. Total Historical Borrowed Principal
        si_borrowed_principal = Decimal("0.00")
        si_outstanding_principal = Decimal("0.00")
        si_active_count = 0

        for r in si_borrow_records:
            p = Decimal(str(r.get("principal", 0)))
            si_borrowed_principal += p
            if r.get("status") == "active":
                si_outstanding_principal += p
                si_active_count += 1

        ci_borrowed_principal = Decimal("0.00")
        ci_outstanding_principal = Decimal("0.00")
        ci_active_count = 0

        for r in ci_borrow_records:
            p = Decimal(str(r.get("principal", 0)))
            ci_borrowed_principal += p
            if r.get("status") == "active":
                ci_outstanding_principal += p
                ci_active_count += 1

        emi_borrowed_principal = Decimal("0.00")
        emi_outstanding_principal = Decimal("0.00")
        emi_active_count = 0

        all_emi_unpaid_installments: List[Dict[str, Any]] = []
        emi_progress_list: List[EmiLoanProgressItem] = []
        today = date.today()

        all_activities: List[Dict[str, Any]] = []

        # Process each EMI loan and its schedules
        for loan in emi_loans:
            loan_id = str(loan["id"])
            loan_p = Decimal(str(loan.get("principal", 0)))
            emi_borrowed_principal += loan_p

            is_active = loan.get("status") == "active"
            if is_active:
                emi_active_count += 1

            # Fetch installments for this loan
            installments = self.emi_loan_repo.get_installments_for_loan(loan_id, access_token) or []
            paid_insts = [i for i in installments if i.get("is_paid")]
            unpaid_insts = [i for i in installments if not i.get("is_paid")]

            paid_count = len(paid_insts)
            total_count = len(installments) if installments else int(loan.get("duration_months", 0))
            remaining_count = total_count - paid_count

            # Calculate remaining principal for this loan
            if not is_active or (total_count > 0 and paid_count >= total_count):
                loan_remaining_principal = Decimal("0.00")
            elif paid_count == 0:
                loan_remaining_principal = loan_p
            else:
                # Use latest paid instalment's closing principal
                sorted_paid = sorted(paid_insts, key=lambda x: int(x.get("instalment_number", 0)))
                latest_paid = sorted_paid[-1]
                loan_remaining_principal = Decimal(str(latest_paid.get("closing_principal", 0)))

            if is_active:
                emi_outstanding_principal += loan_remaining_principal

                # Add to progress list
                progress_pct = (
                    round((paid_count / total_count * 100), 1)
                    if total_count > 0
                    else 0.0
                )
                emi_progress_list.append(
                    EmiLoanProgressItem(
                        loan_id=loan_id,
                        loan_purpose=str(loan.get("loan_purpose", "EMI Loan")),
                        principal=f"{loan_p:.2f}",
                        monthly_emi=f"{Decimal(str(loan.get('monthly_emi', 0))):.2f}",
                        paid_instalments=paid_count,
                        total_instalments=total_count,
                        remaining_instalments=max(0, remaining_count),
                        estimated_outstanding_principal=f"{loan_remaining_principal:.2f}",
                        progress_percentage=progress_pct,
                    )
                )

            # Collect unpaid instalments for upcoming payment display
            for inst in unpaid_insts:
                due_date_str = str(inst.get("due_date", ""))
                try:
                    d_obj = datetime.strptime(due_date_str, "%Y-%m-%d").date()
                    days_diff = (d_obj - today).days
                except Exception:
                    days_diff = 0

                if days_diff < 0:
                    status_lbl = "overdue"
                elif days_diff == 0:
                    status_lbl = "due_today"
                else:
                    status_lbl = "upcoming"

                all_emi_unpaid_installments.append(
                    {
                        "loan_id": loan_id,
                        "loan_purpose": str(loan.get("loan_purpose", "EMI Loan")),
                        "instalment_number": int(inst.get("instalment_number", 1)),
                        "emi_amount": f"{Decimal(str(inst.get('emi_amount', 0))):.2f}",
                        "due_date": due_date_str,
                        "status": status_lbl,
                        "days_difference": days_diff,
                    }
                )

            # Activity from EMI loan creation
            if loan.get("created_at"):
                all_activities.append(
                    {
                        "id": f"emi-create-{loan_id}",
                        "event_type": "loan_created",
                        "category": "EMI Loan",
                        "title": f"Created EMI: {loan.get('loan_purpose', 'Loan')}",
                        "amount": f"{loan_p:.2f}",
                        "timestamp": str(loan.get("created_at")),
                        "status": loan.get("status"),
                    }
                )

            # Activity from paid instalments
            for p_inst in paid_insts:
                if p_inst.get("paid_at"):
                    all_activities.append(
                        {
                            "id": f"emi-pay-{p_inst.get('id', p_inst.get('instalment_number'))}",
                            "event_type": "installment_paid",
                            "category": "EMI Loan",
                            "title": f"Paid EMI #{p_inst.get('instalment_number')} ({loan.get('loan_purpose')})",
                            "amount": f"{Decimal(str(p_inst.get('emi_amount', 0))):.2f}",
                            "timestamp": str(p_inst.get("paid_at")),
                            "status": "paid",
                        }
                    )

        # 3. Total Lent Principal (Historical & Outstanding)
        total_lent_principal = Decimal("0.00")
        outstanding_lent_principal = Decimal("0.00")

        for r in si_lend_records:
            p = Decimal(str(r.get("principal", 0)))
            total_lent_principal += p
            if r.get("status") == "active":
                outstanding_lent_principal += p

            # Activity for SI Lend
            if r.get("created_at"):
                all_activities.append(
                    {
                        "id": f"si-lend-{r.get('id')}",
                        "event_type": "loan_created",
                        "category": "Simple Interest Lend",
                        "title": f"Lent to {r.get('borrower_name', 'Peer')}",
                        "amount": f"{p:.2f}",
                        "timestamp": str(r.get("created_at")),
                        "status": r.get("status"),
                    }
                )
            if r.get("status") == "received" and r.get("received_at"):
                rec_amount = Decimal(str(r.get("total_receivable", p)))
                all_activities.append(
                    {
                        "id": f"si-lend-recv-{r.get('id')}",
                        "event_type": "loan_received",
                        "category": "Simple Interest Lend",
                        "title": f"Received repayment from {r.get('borrower_name', 'Peer')}",
                        "amount": f"{rec_amount:.2f}",
                        "timestamp": str(r.get("received_at")),
                        "status": "received",
                    }
                )

        # Activity for SI Borrow
        for r in si_borrow_records:
            p = Decimal(str(r.get("principal", 0)))
            if r.get("created_at"):
                all_activities.append(
                    {
                        "id": f"si-borrow-{r.get('id')}",
                        "event_type": "loan_created",
                        "category": "Simple Interest Borrow",
                        "title": f"Borrowed from {r.get('lender_name', 'Peer')}",
                        "amount": f"{p:.2f}",
                        "timestamp": str(r.get("created_at")),
                        "status": r.get("status"),
                    }
                )
            if r.get("status") == "repaid" and r.get("repaid_at"):
                rep_amount = Decimal(str(r.get("total_repayment", p)))
                all_activities.append(
                    {
                        "id": f"si-borrow-rep-{r.get('id')}",
                        "event_type": "loan_repaid",
                        "category": "Simple Interest Borrow",
                        "title": f"Repaid loan to {r.get('lender_name', 'Peer')}",
                        "amount": f"{rep_amount:.2f}",
                        "timestamp": str(r.get("repaid_at")),
                        "status": "repaid",
                    }
                )

        # Activity for CI Borrow
        for r in ci_borrow_records:
            p = Decimal(str(r.get("principal", 0)))
            if r.get("created_at"):
                all_activities.append(
                    {
                        "id": f"ci-borrow-{r.get('id')}",
                        "event_type": "loan_created",
                        "category": "Compound Interest",
                        "title": f"Borrowed from {r.get('lender_name', 'Peer')}",
                        "amount": f"{p:.2f}",
                        "timestamp": str(r.get("created_at")),
                        "status": r.get("status"),
                    }
                )
            if r.get("status") == "repaid" and r.get("repaid_at"):
                rep_amount = Decimal(str(r.get("total_repayment", p)))
                all_activities.append(
                    {
                        "id": f"ci-borrow-rep-{r.get('id')}",
                        "event_type": "loan_repaid",
                        "category": "Compound Interest",
                        "title": f"Repaid loan to {r.get('lender_name', 'Peer')}",
                        "amount": f"{rep_amount:.2f}",
                        "timestamp": str(r.get("repaid_at")),
                        "status": "repaid",
                    }
                )

        # 4. Total Combined Historical Borrowed Principal
        total_borrowed_principal = (
            si_borrowed_principal + ci_borrowed_principal + emi_borrowed_principal
        )

        # Total Combined Outstanding Borrowed Principal
        outstanding_borrowed_principal = (
            si_outstanding_principal + ci_outstanding_principal + emi_outstanding_principal
        )

        # Total Active Loans
        active_loans_count = si_active_count + ci_active_count + emi_active_count

        # 5. Next EMI Payment and Upcoming Payments
        # Sort all unpaid instalments by due_date ascending (overdue first)
        all_emi_unpaid_installments.sort(key=lambda x: (x["due_date"], x["instalment_number"]))

        next_emi: Optional[NextEmiPayment] = None
        if all_emi_unpaid_installments:
            first_unpaid = all_emi_unpaid_installments[0]
            next_emi = NextEmiPayment(**first_unpaid)

        upcoming_payments = [
            UpcomingEmiPayment(**item) for item in all_emi_unpaid_installments
        ]

        # 6. Borrowing Distribution Breakdown
        borrowing_distribution: List[BorrowingDistributionItem] = []
        if total_borrowed_principal > 0:
            si_pct = float(round((si_borrowed_principal / total_borrowed_principal * 100), 1))
            ci_pct = float(round((ci_borrowed_principal / total_borrowed_principal * 100), 1))
            emi_pct = float(round((emi_borrowed_principal / total_borrowed_principal * 100), 1))

            borrowing_distribution = [
                BorrowingDistributionItem(
                    category="Simple Interest",
                    total_principal=f"{si_borrowed_principal:.2f}",
                    percentage=si_pct,
                ),
                BorrowingDistributionItem(
                    category="Compound Interest",
                    total_principal=f"{ci_borrowed_principal:.2f}",
                    percentage=ci_pct,
                ),
                BorrowingDistributionItem(
                    category="EMI Loans",
                    total_principal=f"{emi_borrowed_principal:.2f}",
                    percentage=emi_pct,
                ),
            ]
        else:
            borrowing_distribution = [
                BorrowingDistributionItem(
                    category="Simple Interest",
                    total_principal="0.00",
                    percentage=0.0,
                ),
                BorrowingDistributionItem(
                    category="Compound Interest",
                    total_principal="0.00",
                    percentage=0.0,
                ),
                BorrowingDistributionItem(
                    category="EMI Loans",
                    total_principal="0.00",
                    percentage=0.0,
                ),
            ]

        # 7. Recent Activities (Sort chronological descending by ISO timestamp, max 10)
        def parse_activity_time(item):
            ts = item.get("timestamp") or ""
            try:
                return datetime.fromisoformat(ts.replace("Z", "+00:00"))
            except Exception:
                return datetime.min

        all_activities.sort(key=parse_activity_time, reverse=True)
        recent_activity_items = [
            RecentActivityItem(**item) for item in all_activities[:10]
        ]

        return DashboardSummaryResponse(
            total_borrowed_principal=f"{total_borrowed_principal:.2f}",
            si_borrowed_principal=f"{si_borrowed_principal:.2f}",
            ci_borrowed_principal=f"{ci_borrowed_principal:.2f}",
            emi_borrowed_principal=f"{emi_borrowed_principal:.2f}",
            total_lent_principal=f"{total_lent_principal:.2f}",
            outstanding_borrowed_principal=f"{outstanding_borrowed_principal:.2f}",
            si_outstanding_principal=f"{si_outstanding_principal:.2f}",
            ci_outstanding_principal=f"{ci_outstanding_principal:.2f}",
            emi_outstanding_principal=f"{emi_outstanding_principal:.2f}",
            outstanding_lent_principal=f"{outstanding_lent_principal:.2f}",
            active_loans_count=active_loans_count,
            si_active_count=si_active_count,
            ci_active_count=ci_active_count,
            emi_active_count=emi_active_count,
            next_emi_payment=next_emi,
            upcoming_emi_payments=upcoming_payments,
            borrowing_distribution=borrowing_distribution,
            emi_repayment_progress=emi_progress_list,
            recent_activities=recent_activity_items,
        )


dashboard_service = DashboardService()
