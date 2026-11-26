"""Business service for EMI loans and instalment payment management."""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Dict, Any, List, Optional
from fastapi import HTTPException, status
from app.schemas.emi import EmiLoanCreateRequest
from app.services.calculation_service import calculate_emi_schedule, TWOPLACES
from app.repositories.emi_loans_repo import emi_repo


class EmiService:
    """Service layer managing authoritative EMI calculations, persistence, and state transitions."""

    def create_loan(
        self,
        payload: EmiLoanCreateRequest,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """Calculate authoritative schedule on the backend and persist atomically."""
        calc_result = calculate_emi_schedule(
            loan_purpose=payload.loan_purpose,
            start_date=payload.start_date,
            end_date=payload.end_date,
            principal=payload.principal,
            interest_rate=payload.interest_rate,
            rate_period=payload.rate_period.value,
        )

        loan_data = {
            "user_id": user_id,
            "loan_purpose": calc_result["loan_purpose"],
            "principal": calc_result["principal"],
            "interest_rate": calc_result["interest_rate"],
            "rate_period": calc_result["rate_period"],
            "start_date": calc_result["start_date"],
            "end_date": calc_result["end_date"],
            "duration_months": calc_result["duration_months"],
            "monthly_emi": calc_result["monthly_emi"],
            "total_interest": calc_result["total_interest"],
            "total_repayment": calc_result["total_repayment"],
        }

        saved = emi_repo.create_loan_and_installments(
            loan_data=loan_data,
            installments_data=calc_result["payment_schedule"],
            access_token=access_token,
        )

        return self._enrich_loan_metrics(saved, saved.get("installments", []))

    def get_user_loans_summary(self, user_id: str, access_token: str) -> Dict[str, Any]:
        """Retrieve all EMI loans for user, compute metrics, and aggregate overall portfolio summary."""
        raw_loans = emi_repo.get_loans_by_user(user_id=user_id, access_token=access_token)

        enriched_loans = []
        total_remaining_sched = Decimal("0.00")
        total_est_outstanding = Decimal("0.00")
        upcoming_dates: List[str] = []

        for loan in raw_loans:
            installments = emi_repo.get_installments_for_loan(
                loan_id=loan["id"], access_token=access_token
            )
            enriched = self._enrich_loan_metrics(loan, installments)
            enriched_loans.append(enriched)

            if enriched["status"] == "active":
                total_remaining_sched += Decimal(enriched["remaining_scheduled_payments"])
                total_est_outstanding += Decimal(enriched["estimated_outstanding_principal"])
                if enriched["next_unpaid_due_date"]:
                    upcoming_dates.append(enriched["next_unpaid_due_date"])

        upcoming_dates.sort()
        next_upcoming = upcoming_dates[0] if upcoming_dates else None

        active_count = sum(1 for l in enriched_loans if l["status"] == "active")
        completed_count = sum(1 for l in enriched_loans if l["status"] == "completed")

        return {
            "active_loans_count": active_count,
            "completed_loans_count": completed_count,
            "total_remaining_scheduled_payments": f"{total_remaining_sched:.2f}",
            "total_estimated_outstanding_principal": f"{total_est_outstanding:.2f}",
            "next_upcoming_emi_date": next_upcoming,
            "loans": enriched_loans,
        }

    def get_loan_detail(self, loan_id: str, user_id: str, access_token: str) -> Dict[str, Any]:
        """Fetch single loan and all its instalments, verifying user ownership."""
        loan = emi_repo.get_loan_by_id(loan_id=loan_id, user_id=user_id, access_token=access_token)
        if not loan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="EMI loan record not found or access denied.",
            )

        installments = emi_repo.get_installments_for_loan(
            loan_id=loan_id, access_token=access_token
        )
        return self._enrich_loan_metrics(loan, installments, include_installments=True)

    def mark_installment_paid(
        self,
        loan_id: str,
        installment_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Mark an instalment as paid enforcing strict chronological order:
        Only the earliest unpaid instalment can be marked as paid.
        """
        loan = emi_repo.get_loan_by_id(loan_id=loan_id, user_id=user_id, access_token=access_token)
        if not loan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="EMI loan record not found or access denied.",
            )

        installments = emi_repo.get_installments_for_loan(
            loan_id=loan_id, access_token=access_token
        )
        installments.sort(key=lambda x: int(x["instalment_number"]))

        target_inst = next((i for i in installments if i["id"] == installment_id), None)
        if not target_inst:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Instalment record not found for this loan.",
            )

        if target_inst["is_paid"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Instalment #{target_inst['instalment_number']} is already marked as paid.",
            )

        # Enforce chronological payment order: no prior unpaid instalments allowed
        target_num = int(target_inst["instalment_number"])
        for prior in installments:
            if int(prior["instalment_number"]) < target_num and not prior["is_paid"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Instalments must be paid in chronological order. "
                        f"Please mark instalment #{prior['instalment_number']} as paid before paying #{target_num}."
                    ),
                )

        now_iso = datetime.now(timezone.utc).isoformat()
        updated = emi_repo.update_installment_status(
            installment_id=installment_id,
            loan_id=loan_id,
            is_paid=True,
            paid_at=now_iso,
            access_token=access_token,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Payment status was already updated or modified concurrently. Please refresh.",
            )

        # Check if all instalments are now paid
        paid_count = sum(1 for i in installments if i["is_paid"]) + 1
        if paid_count >= len(installments):
            emi_repo.update_loan_status(loan_id=loan_id, status="completed", access_token=access_token)

        # Return refreshed loan detail
        return self.get_loan_detail(loan_id=loan_id, user_id=user_id, access_token=access_token)

    def undo_installment_payment(
        self,
        loan_id: str,
        installment_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Undo an instalment payment enforcing strict reverse-chronological order:
        Only the most recently paid instalment can be undone.
        """
        loan = emi_repo.get_loan_by_id(loan_id=loan_id, user_id=user_id, access_token=access_token)
        if not loan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="EMI loan record not found or access denied.",
            )

        installments = emi_repo.get_installments_for_loan(
            loan_id=loan_id, access_token=access_token
        )
        installments.sort(key=lambda x: int(x["instalment_number"]))

        target_inst = next((i for i in installments if i["id"] == installment_id), None)
        if not target_inst:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Instalment record not found for this loan.",
            )

        if not target_inst["is_paid"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Instalment #{target_inst['instalment_number']} is not paid yet.",
            )

        # Enforce undo order: cannot undo an earlier instalment if a later one is still marked paid
        target_num = int(target_inst["instalment_number"])
        for subsequent in installments:
            if int(subsequent["instalment_number"]) > target_num and subsequent["is_paid"]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Only the most recently paid instalment can be undone. "
                        f"Please undo instalment #{subsequent['instalment_number']} first."
                    ),
                )

        updated = emi_repo.update_installment_status(
            installment_id=installment_id,
            loan_id=loan_id,
            is_paid=False,
            paid_at=None,
            access_token=access_token,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Payment status was already updated or modified concurrently. Please refresh.",
            )

        # If loan was marked completed, reopen as active
        if loan["status"] == "completed":
            emi_repo.update_loan_status(loan_id=loan_id, status="active", access_token=access_token)

        return self.get_loan_detail(loan_id=loan_id, user_id=user_id, access_token=access_token)

    @staticmethod
    def _enrich_loan_metrics(
        loan: Dict[str, Any],
        installments: List[Dict[str, Any]],
        include_installments: bool = False,
    ) -> Dict[str, Any]:
        """Compute authoritative live financial metrics for an EMI loan."""
        installments_sorted = sorted(installments, key=lambda x: int(x["instalment_number"]))
        total_count = len(installments_sorted)
        paid_count = sum(1 for i in installments_sorted if i.get("is_paid", False))
        pending_count = total_count - paid_count

        # 1. Remaining Scheduled Payments: Sum of all unpaid EMI amounts
        unpaid_emis = [
            Decimal(str(i["emi_amount"])) for i in installments_sorted if not i.get("is_paid", False)
        ]
        remaining_scheduled = sum(unpaid_emis, Decimal("0.00"))

        # 2. Estimated Outstanding Principal:
        # Closing principal of the last consecutively paid instalment.
        # If 0 instalments paid, full principal is outstanding.
        # If all instalments paid, 0.00 is outstanding.
        if paid_count == 0:
            est_outstanding = Decimal(str(loan["principal"]))
        elif paid_count >= total_count:
            est_outstanding = Decimal("0.00")
        else:
            last_paid_inst = installments_sorted[paid_count - 1]
            est_outstanding = Decimal(str(last_paid_inst["closing_principal"]))

        # Next unpaid due date
        next_unpaid_inst = next((i for i in installments_sorted if not i.get("is_paid", False)), None)
        next_due_date = next_unpaid_inst["due_date"] if next_unpaid_inst else None

        progress_pct = round((paid_count / total_count * 100), 1) if total_count > 0 else 0.0

        enriched = {
            **loan,
            "total_instalments": total_count,
            "paid_instalments": paid_count,
            "pending_instalments": pending_count,
            "remaining_scheduled_payments": f"{remaining_scheduled:.2f}",
            "estimated_outstanding_principal": f"{est_outstanding:.2f}",
            "next_unpaid_due_date": next_due_date,
            "progress_percentage": progress_pct,
        }

        if include_installments or "installments" in loan:
            enriched["installments"] = installments_sorted

        return enriched


emi_service = EmiService()
