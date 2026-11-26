"""Data access repository for EMI Loans and Amortization Schedules."""

import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from decimal import Decimal
from app.db.supabase import get_authenticated_supabase_client
from app.db.errors import handle_db_exception, DatabaseOperationError

# In-memory stores for unit test suites
_mock_emi_loans_db: Dict[str, Dict[str, Any]] = {}
_mock_emi_installments_db: Dict[str, Dict[str, Any]] = {}


class EmiLoansRepository:
    """Repository managing emi_loans and emi_installments in PostgreSQL/Supabase."""

    def __init__(self, use_mock: bool = False):
        self.use_mock = use_mock

    def create_loan_and_installments(
        self,
        loan_data: Dict[str, Any],
        installments_data: List[Dict[str, Any]],
        access_token: str,
    ) -> Dict[str, Any]:
        """Atomically persist an EMI loan and its entire payment schedule."""
        loan_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()

        loan_row = {
            "id": loan_id,
            "user_id": str(loan_data["user_id"]),
            "loan_purpose": str(loan_data["loan_purpose"]),
            "principal": float(loan_data["principal"]),
            "interest_rate": float(loan_data["interest_rate"]),
            "rate_period": str(loan_data["rate_period"]),
            "start_date": str(loan_data["start_date"]),
            "end_date": str(loan_data["end_date"]),
            "duration_months": int(loan_data["duration_months"]),
            "monthly_emi": float(loan_data["monthly_emi"]),
            "total_interest": float(loan_data["total_interest"]),
            "total_repayment": float(loan_data["total_repayment"]),
            "status": "active",
            "created_at": created_at,
        }

        installment_rows = []
        for inst in installments_data:
            inst_id = str(uuid.uuid4())
            row = {
                "id": inst_id,
                "loan_id": loan_id,
                "instalment_number": int(inst["instalment_number"]),
                "due_date": str(inst["due_date"]),
                "emi_amount": float(inst["emi_amount"]),
                "principal_component": float(inst["principal_component"]),
                "interest_component": float(inst["interest_component"]),
                "opening_principal": float(inst["opening_principal"]),
                "closing_principal": float(inst["closing_principal"]),
                "is_paid": False,
                "paid_at": None,
            }
            installment_rows.append(row)

        # Dedicated test double execution
        if self.use_mock:
            _mock_emi_loans_db[loan_id] = loan_row
            for inst_row in installment_rows:
                _mock_emi_installments_db[inst_row["id"]] = inst_row

            formatted_loan = self._format_loan_row(loan_row)
            formatted_loan["installments"] = [self._format_installment_row(r) for r in installment_rows]
            return formatted_loan

        client = get_authenticated_supabase_client(access_token)

        # 1. Insert parent EMI loan record
        try:
            res_loan = client.table("emi_loans").insert(loan_row).execute()
            if not res_loan.data or len(res_loan.data) == 0:
                raise DatabaseOperationError("Failed to persist EMI loan parent record.")
        except Exception as e:
            raise handle_db_exception("create_emi_loan_parent", e)

        # 2. Insert child installment schedule records
        try:
            res_inst = client.table("emi_installments").insert(installment_rows).execute()
            if not res_inst.data or len(res_inst.data) == 0:
                raise DatabaseOperationError("Failed to persist EMI instalment schedule records.")

            saved_loan = self._format_loan_row(res_loan.data[0])
            saved_loan["installments"] = [self._format_installment_row(r) for r in res_inst.data]
            return saved_loan
        except Exception as e:
            # Compensating rollback attempt to prevent orphaned parent loan
            try:
                client.table("emi_loans").delete().eq("id", loan_id).execute()
            except Exception:
                pass
            raise handle_db_exception("create_emi_loan_installments", e)

    def get_loans_by_user(self, user_id: str, access_token: str) -> List[Dict[str, Any]]:
        """Retrieve all EMI loans belonging to the authenticated user."""
        if self.use_mock:
            user_loans = [
                self._format_loan_row(row)
                for row in _mock_emi_loans_db.values()
                if row.get("user_id") == str(user_id)
            ]
            user_loans.sort(key=lambda x: x["created_at"], reverse=True)
            return user_loans

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("emi_loans")
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .execute()
            )
            if res.data is not None:
                return [self._format_loan_row(row) for row in res.data]
            raise DatabaseOperationError("Query executed but returned null data response.")
        except Exception as e:
            raise handle_db_exception("get_emi_loans_by_user", e)

    def get_loan_by_id(self, loan_id: str, user_id: str, access_token: str) -> Optional[Dict[str, Any]]:
        """Retrieve a specific loan ensuring user ownership."""
        if self.use_mock:
            row = _mock_emi_loans_db.get(loan_id)
            if row and row.get("user_id") == str(user_id):
                return self._format_loan_row(row)
            return None

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("emi_loans")
                .select("*")
                .eq("id", loan_id)
                .eq("user_id", user_id)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return self._format_loan_row(res.data[0])
            return None
        except Exception as e:
            raise handle_db_exception("get_emi_loan_by_id", e)

    def get_installments_for_loan(self, loan_id: str, access_token: str) -> List[Dict[str, Any]]:
        """Retrieve all instalments for a given loan ordered by instalment number."""
        if self.use_mock:
            matched = [
                self._format_installment_row(row)
                for row in _mock_emi_installments_db.values()
                if row.get("loan_id") == str(loan_id)
            ]
            matched.sort(key=lambda x: int(x["instalment_number"]))
            return matched

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("emi_installments")
                .select("*")
                .eq("loan_id", loan_id)
                .order("instalment_number", desc=False)
                .execute()
            )
            if res.data is not None:
                return [self._format_installment_row(row) for row in res.data]
            raise DatabaseOperationError("Query executed but returned null data response.")
        except Exception as e:
            raise handle_db_exception("get_installments_for_loan", e)

    def update_installment_status(
        self,
        installment_id: str,
        loan_id: str,
        is_paid: bool,
        paid_at: Optional[str],
        access_token: str,
    ) -> bool:
        """
        Update payment status of a single instalment atomically with optimistic
        concurrency check (ensures row is currently in the opposite payment state).
        """
        if self.use_mock:
            inst = _mock_emi_installments_db.get(installment_id)
            if inst and inst.get("loan_id") == str(loan_id):
                if inst["is_paid"] == is_paid:
                    # Already in requested state (duplicate or concurrent request)
                    return False
                inst["is_paid"] = is_paid
                inst["paid_at"] = paid_at
                return True
            return False

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("emi_installments")
                .update({"is_paid": is_paid, "paid_at": paid_at})
                .eq("id", installment_id)
                .eq("loan_id", loan_id)
                .eq("is_paid", not is_paid)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return True
            return False
        except Exception as e:
            raise handle_db_exception("update_installment_status", e)

    def update_loan_status(self, loan_id: str, status: str, access_token: str) -> bool:
        """Update loan status ('active' or 'completed')."""
        if self.use_mock:
            loan = _mock_emi_loans_db.get(loan_id)
            if loan:
                loan["status"] = status
                return True
            return False

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("emi_loans")
                .update({"status": status})
                .eq("id", loan_id)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return True
            return False
        except Exception as e:
            raise handle_db_exception("update_loan_status", e)

    def clear_mock_db(self):
        """Reset in-memory storage during tests."""
        global _mock_emi_loans_db, _mock_emi_installments_db
        _mock_emi_loans_db.clear()
        _mock_emi_installments_db.clear()

    @staticmethod
    def _format_loan_row(row: Dict[str, Any]) -> Dict[str, Any]:
        """Ensure consistent string formats for currency amounts and rates."""
        p = Decimal(str(row["principal"]))
        r = Decimal(str(row["interest_rate"]))
        emi = Decimal(str(row["monthly_emi"]))
        interest = Decimal(str(row["total_interest"]))
        total = Decimal(str(row["total_repayment"]))

        if r == r.to_integral():
            rate_str = str(int(r))
        else:
            s = f"{r:f}".rstrip("0").rstrip(".")
            rate_str = s if s else "0"

        return {
            "id": str(row["id"]),
            "user_id": str(row["user_id"]),
            "loan_purpose": str(row["loan_purpose"]),
            "principal": f"{p:.2f}",
            "interest_rate": rate_str,
            "rate_period": str(row["rate_period"]),
            "start_date": str(row["start_date"]),
            "end_date": str(row["end_date"]),
            "duration_months": int(row["duration_months"]),
            "monthly_emi": f"{emi:.2f}",
            "total_interest": f"{interest:.2f}",
            "total_repayment": f"{total:.2f}",
            "status": str(row["status"]),
            "created_at": str(row["created_at"]),
        }

    @staticmethod
    def _format_installment_row(row: Dict[str, Any]) -> Dict[str, Any]:
        """Ensure consistent string formats for currency amounts."""
        opening = Decimal(str(row["opening_principal"]))
        emi = Decimal(str(row["emi_amount"]))
        interest = Decimal(str(row["interest_component"]))
        principal = Decimal(str(row["principal_component"]))
        closing = Decimal(str(row["closing_principal"]))

        return {
            "id": str(row["id"]),
            "loan_id": str(row["loan_id"]),
            "instalment_number": int(row["instalment_number"]),
            "due_date": str(row["due_date"]),
            "opening_principal": f"{opening:.2f}",
            "emi_amount": f"{emi:.2f}",
            "interest_component": f"{interest:.2f}",
            "principal_component": f"{principal:.2f}",
            "closing_principal": f"{closing:.2f}",
            "is_paid": bool(row.get("is_paid", False)),
            "paid_at": row.get("paid_at"),
        }


emi_repo = EmiLoansRepository()
