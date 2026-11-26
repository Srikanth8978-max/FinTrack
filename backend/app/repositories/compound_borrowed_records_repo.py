"""Data access repository for Compound Interest Borrowed Records."""

import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from decimal import Decimal
from app.db.supabase import get_authenticated_supabase_client
from app.db.errors import handle_db_exception, DatabaseOperationError

# In-memory store for unit test suites
_mock_ci_borrowed_records_db: Dict[str, Dict[str, Any]] = {}


class CompoundBorrowedRecordsRepository:
    """Repository managing compound_interest_borrowed_records in PostgreSQL/Supabase."""

    def __init__(self, use_mock: bool = False):
        self.use_mock = use_mock

    def create(self, record_data: Dict[str, Any], access_token: str) -> Dict[str, Any]:
        """Insert a new compound borrowed record scoped to the authenticated user."""
        record_id = str(uuid.uuid4())
        created_at = datetime.now(timezone.utc).isoformat()

        row = {
            "id": record_id,
            "user_id": record_data["user_id"],
            "lender_name": record_data["lender_name"],
            "principal": float(record_data["principal"]),
            "interest_rate": float(record_data["interest_rate"]),
            "compounding_frequency": record_data["compounding_frequency"],
            "duration_months": int(record_data["duration_months"]),
            "interest_amount": float(record_data["interest_amount"]),
            "total_repayment": float(record_data["total_repayment"]),
            "status": "active",
            "repaid_at": None,
            "created_at": created_at,
        }

        # Dedicated test double execution
        if self.use_mock:
            _mock_ci_borrowed_records_db[record_id] = row
            return self._format_row(row)

        try:
            client = get_authenticated_supabase_client(access_token)
            res = client.table("compound_interest_borrowed_records").insert(row).execute()
            if res.data and len(res.data) > 0:
                return self._format_row(res.data[0])
            raise DatabaseOperationError("Insert query succeeded but no record returned from database.")
        except Exception as e:
            raise handle_db_exception("create_compound_borrowed_record", e)

    def get_by_user(self, user_id: str, access_token: str) -> List[Dict[str, Any]]:
        """Retrieve all compound borrowed records belonging to the authenticated user."""
        if self.use_mock:
            user_rows = [
                r for r in _mock_ci_borrowed_records_db.values() if r.get("user_id") == str(user_id)
            ]
            user_rows.sort(key=lambda x: x.get("created_at", ""), reverse=True)
            return [self._format_row(r) for r in user_rows]

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("compound_interest_borrowed_records")
                .select("*")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .execute()
            )
            if res.data is not None:
                return [self._format_row(r) for r in res.data]
            raise DatabaseOperationError("Query executed but returned null data response.")
        except Exception as e:
            raise handle_db_exception("get_compound_borrowed_records_by_user", e)

    def get_by_id(self, record_id: str, user_id: str, access_token: str) -> Optional[Dict[str, Any]]:
        """Find a record by ID strictly scoped to the authenticated user."""
        if self.use_mock:
            row = _mock_ci_borrowed_records_db.get(record_id)
            if row and row.get("user_id") == str(user_id):
                return self._format_row(row)
            return None

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("compound_interest_borrowed_records")
                .select("*")
                .eq("id", record_id)
                .eq("user_id", user_id)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return self._format_row(res.data[0])
            return None
        except Exception as e:
            raise handle_db_exception("get_compound_borrowed_record_by_id", e)

    def mark_as_repaid(self, record_id: str, user_id: str, access_token: str) -> Optional[Dict[str, Any]]:
        """Update loan record status to 'repaid' and record timestamp."""
        repaid_at = datetime.now(timezone.utc).isoformat()

        if self.use_mock:
            row = _mock_ci_borrowed_records_db.get(record_id)
            if row and row.get("user_id") == str(user_id):
                row["status"] = "repaid"
                row["repaid_at"] = repaid_at
                return self._format_row(row)
            return None

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("compound_interest_borrowed_records")
                .update({"status": "repaid", "repaid_at": repaid_at})
                .eq("id", record_id)
                .eq("user_id", user_id)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return self._format_row(res.data[0])
            return None
        except Exception as e:
            raise handle_db_exception("mark_compound_borrowed_record_as_repaid", e)

    def delete(self, record_id: str, user_id: str, access_token: str) -> bool:
        """Permanently remove a compound borrowed record belonging to the authenticated user."""
        if self.use_mock:
            if record_id in _mock_ci_borrowed_records_db:
                if _mock_ci_borrowed_records_db[record_id].get("user_id") == str(user_id):
                    del _mock_ci_borrowed_records_db[record_id]
                    return True
            return False

        try:
            client = get_authenticated_supabase_client(access_token)
            res = (
                client.table("compound_interest_borrowed_records")
                .delete()
                .eq("id", record_id)
                .eq("user_id", user_id)
                .execute()
            )
            if res.data and len(res.data) > 0:
                return True
            return True
        except Exception as e:
            raise handle_db_exception("delete_compound_borrowed_record", e)

    def clear_mock_db(self):
        """Helper to reset in-memory records during tests."""
        global _mock_ci_borrowed_records_db
        _mock_ci_borrowed_records_db.clear()

    @staticmethod
    def _format_row(row: Dict[str, Any]) -> Dict[str, Any]:
        """Ensure consistent string formats for currency amounts."""
        p = Decimal(str(row["principal"]))
        r = Decimal(str(row["interest_rate"]))
        interest = Decimal(str(row["interest_amount"]))
        total = Decimal(str(row["total_repayment"]))

        if r == r.to_integral():
            rate_str = str(int(r))
        else:
            s = f"{r:f}".rstrip("0").rstrip(".")
            rate_str = s if s else "0"

        return {
            "id": str(row["id"]),
            "user_id": str(row["user_id"]),
            "lender_name": str(row["lender_name"]),
            "principal": f"{p:.2f}",
            "interest_rate": rate_str,
            "compounding_frequency": str(row["compounding_frequency"]),
            "duration_months": int(row["duration_months"]),
            "interest_amount": f"{interest:.2f}",
            "total_repayment": f"{total:.2f}",
            "status": str(row["status"]),
            "repaid_at": row.get("repaid_at"),
            "created_at": str(row["created_at"]),
        }


compound_borrowed_repo = CompoundBorrowedRecordsRepository()
