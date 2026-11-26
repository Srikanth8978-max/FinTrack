"""API Router for Unified Financial Dashboard."""

from typing import Dict, Any
from fastapi import APIRouter, Depends, status
from app.core.security import get_current_user
from app.schemas.dashboard import DashboardSummaryResponse
from app.services.dashboard_service import dashboard_service

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get(
    "/summary",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Get unified financial dashboard summary",
    description="Aggregates historical borrowed principal, lent principal, outstanding liabilities, upcoming EMI payments, borrowing distribution, and recent activity.",
)
async def get_dashboard_summary(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> DashboardSummaryResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    return dashboard_service.get_user_dashboard_summary(
        user_id=user_id,
        access_token=token,
    )
