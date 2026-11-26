"""Business logic and service layer for Simple Interest Lent Records."""

from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Any
from fastapi import HTTPException, status
from app.repositories.lent_records_repo import lent_repo
from app.services.calculation_service import calculate_simple_interest
from app.schemas.lent_record import LentRecordCreate

TWOPLACES = Decimal("0.01")


class LentRecordsService:
    """Service handling validation, calculation, and management of lent records."""

    @staticmethod
    def create_lent_record(
        payload: LentRecordCreate,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Validate and save a lent record.
        Authoritatively calculates interest and total receivable on the backend.
        Does NOT trust financial totals supplied by the frontend.
        """
        calc_result = calculate_simple_interest(
            principal=payload.principal,
            rate=payload.rate,
            rate_period=payload.rate_period.value,
            duration_months=payload.duration_months,
        )

        record_data = {
            "user_id": user_id,
            "borrower_name": payload.borrower_name.strip(),
            "principal": payload.principal,
            "interest_rate": payload.rate,
            "rate_period": payload.rate_period.value,
            "duration_months": payload.duration_months,
            "interest_amount": Decimal(calc_result["interest"]),
            "total_receivable": Decimal(calc_result["total_repayment"]),
        }

        created_record = lent_repo.create(record_data, access_token)
        return created_record

    @staticmethod
    def get_user_records_summary(
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Retrieve all lent records for the user and calculate total receivable amount.
        Total Receivable = Sum of total_receivable for active lent records only.
        Received records must not contribute to the receivable amount.
        """
        records = lent_repo.get_by_user(user_id, access_token)

        total_receivable = Decimal("0.00")
        total_principal = Decimal("0.00")
        total_interest = Decimal("0.00")
        active_count = 0
        received_count = 0

        for r in records:
            if r["status"] == "active":
                active_count += 1
                total_receivable += Decimal(r["total_receivable"])
                total_principal += Decimal(r["principal"])
                total_interest += Decimal(r["interest_amount"])
            elif r["status"] == "received":
                received_count += 1

        return {
            "total_receivable": f"{total_receivable.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "total_principal": f"{total_principal.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "total_interest": f"{total_interest.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "active_count": active_count,
            "received_count": received_count,
            "records": records,
        }

    @staticmethod
    def mark_record_received(
        record_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Mark an active lent loan as fully received.
        Prevents repeated status updates.
        """
        record = lent_repo.get_by_id(record_id, user_id, access_token)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lent record not found or does not belong to the authenticated user.",
            )

        if record["status"] == "received":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This loan record is already marked as received.",
            )

        updated_record = lent_repo.mark_as_received(record_id, user_id, access_token)
        if not updated_record:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update received status. Please try again.",
            )

        return updated_record

    @staticmethod
    def delete_record(
        record_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Permanently remove a lent record from PostgreSQL.
        Strictly scoped to the logged-in user.
        """
        record = lent_repo.get_by_id(record_id, user_id, access_token)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Lent record not found or does not belong to the authenticated user.",
            )

        success = lent_repo.delete(record_id, user_id, access_token)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete record from database. Please try again.",
            )

        return {
            "success": True,
            "deleted_id": record_id,
            "message": f"Lent record for {record['borrower_name']} has been permanently deleted.",
        }


lent_service = LentRecordsService()
