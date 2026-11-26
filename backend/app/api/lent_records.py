"""API Router for Simple Interest Lent Records."""

from typing import Dict, Any
from fastapi import APIRouter, Depends, status
from app.core.security import get_current_user
from app.schemas.lent_record import (
    LentRecordCreate,
    LentRecordResponse,
    LentRecordsSummary,
)
from app.services.lent_records_service import lent_service

router = APIRouter(prefix="/api/lent-records", tags=["Lent Records"])


@router.post(
    "",
    response_model=LentRecordResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a lent loan record",
    description="Calculates authoritative amounts on the backend and permanently stores the lent record.",
)
async def create_lent_record(
    payload: LentRecordCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> LentRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    record = lent_service.create_lent_record(
        payload=payload,
        user_id=user_id,
        access_token=token,
    )
    return LentRecordResponse(**record)


@router.get(
    "",
    response_model=LentRecordsSummary,
    status_code=status.HTTP_200_OK,
    summary="List authenticated user's lent records",
    description="Retrieves all active and received lent records and computes total receivable amount.",
)
async def list_lent_records(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> LentRecordsSummary:
    user_id = current_user["id"]
    token = current_user["token"]
    summary = lent_service.get_user_records_summary(
        user_id=user_id,
        access_token=token,
    )
    return LentRecordsSummary(**summary)


@router.patch(
    "/{record_id}/receive",
    response_model=LentRecordResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark lent loan as received",
    description="Marks an active lent loan as fully received and sets the received timestamp.",
)
async def mark_loan_as_received(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> LentRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    updated_record = lent_service.mark_record_received(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return LentRecordResponse(**updated_record)


@router.delete(
    "/{record_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a lent record permanently",
    description="Permanently deletes the specified lent loan record belonging to the authenticated user.",
)
async def delete_lent_record(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    user_id = current_user["id"]
    token = current_user["token"]
    result = lent_service.delete_record(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return result
