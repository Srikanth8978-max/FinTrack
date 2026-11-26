"""Business logic and service layer for Compound Interest Borrowed Records."""

from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, Any
from fastapi import HTTPException, status
from app.repositories.compound_borrowed_records_repo import compound_borrowed_repo
from app.services.calculation_service import calculate_compound_interest
from app.schemas.compound_borrowed_record import CompoundBorrowedRecordCreate

TWOPLACES = Decimal("0.01")


class CompoundBorrowedRecordsService:
    """Service handling validation, calculation, and management of compound borrowed records."""

    @staticmethod
    def create_record(
        payload: CompoundBorrowedRecordCreate,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Validate and save a compound interest borrowed record.
        Authoritatively calculates interest and total repayment on the backend.
        Does NOT trust financial totals supplied by the frontend.
        """
        calc_result = calculate_compound_interest(
            principal=payload.principal,
            rate=payload.rate,
            compounding_frequency=payload.compounding_frequency.value,
            duration_months=payload.duration_months,
        )

        record_data = {
            "user_id": user_id,
            "lender_name": payload.lender_name.strip(),
            "principal": payload.principal,
            "interest_rate": payload.rate,
            "compounding_frequency": payload.compounding_frequency.value,
            "duration_months": payload.duration_months,
            "interest_amount": Decimal(calc_result["interest"]),
            "total_repayment": Decimal(calc_result["total_repayment"]),
        }

        created_record = compound_borrowed_repo.create(record_data, access_token)
        return created_record

    @staticmethod
    def get_user_records_summary(
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Retrieve all compound borrowed records for the user and calculate total outstanding amount.
        Total Outstanding = Sum of total_repayment for active borrowed records only.
        Repaid records must not contribute to the outstanding amount.
        """
        records = compound_borrowed_repo.get_by_user(user_id, access_token)

        total_outstanding = Decimal("0.00")
        total_principal = Decimal("0.00")
        total_interest = Decimal("0.00")
        active_count = 0
        repaid_count = 0

        for r in records:
            if r["status"] == "active":
                active_count += 1
                total_outstanding += Decimal(r["total_repayment"])
                total_principal += Decimal(r["principal"])
                total_interest += Decimal(r["interest_amount"])
            elif r["status"] == "repaid":
                repaid_count += 1

        return {
            "total_outstanding": f"{total_outstanding.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "total_principal": f"{total_principal.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "total_interest": f"{total_interest.quantize(TWOPLACES, rounding=ROUND_HALF_UP):.2f}",
            "active_count": active_count,
            "repaid_count": repaid_count,
            "records": records,
        }

    @staticmethod
    def mark_record_repaid(
        record_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Mark an active compound loan as fully repaid.
        Prevents repeated repayment updates.
        """
        record = compound_borrowed_repo.get_by_id(record_id, user_id, access_token)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Compound interest borrowed loan record not found or does not belong to the authenticated user.",
            )

        if record["status"] == "repaid":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This loan record is already marked as fully repaid.",
            )

        updated_record = compound_borrowed_repo.mark_as_repaid(record_id, user_id, access_token)
        if not updated_record:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to update repayment status. Please try again.",
            )

        return updated_record

    @staticmethod
    def delete_record(
        record_id: str,
        user_id: str,
        access_token: str,
    ) -> Dict[str, Any]:
        """
        Permanently remove a compound borrowed record from PostgreSQL.
        Strictly scoped to the logged-in user.
        """
        record = compound_borrowed_repo.get_by_id(record_id, user_id, access_token)
        if not record:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Compound interest borrowed loan record not found or does not belong to the authenticated user.",
            )

        success = compound_borrowed_repo.delete(record_id, user_id, access_token)
        if not success:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to delete record from database. Please try again.",
            )

        return {
            "success": True,
            "deleted_id": record_id,
            "message": f"Compound interest borrowed record for {record['lender_name']} has been permanently deleted.",
        }


compound_borrowed_service = CompoundBorrowedRecordsService()
