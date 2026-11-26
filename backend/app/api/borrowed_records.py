"""API Router for Simple Interest Borrowed Records."""

from typing import Dict, Any
from fastapi import APIRouter, Depends, status
from app.core.security import get_current_user
from app.schemas.borrowed_record import (
    BorrowedRecordCreate,
    BorrowedRecordResponse,
    BorrowedRecordsSummary,
)
from app.services.borrowed_records_service import borrowed_service

router = APIRouter(prefix="/api/borrowed-records", tags=["Borrowed Records"])


@router.post(
    "",
    response_model=BorrowedRecordResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Save a borrowed loan record",
    description="Calculates authoritative amounts on the backend and permanently stores the borrowed record.",
)
async def create_borrowed_record(
    payload: BorrowedRecordCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> BorrowedRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    record = borrowed_service.create_borrowed_record(
        payload=payload,
        user_id=user_id,
        access_token=token,
    )
    return BorrowedRecordResponse(**record)


@router.get(
    "",
    response_model=BorrowedRecordsSummary,
    status_code=status.HTTP_200_OK,
    summary="List authenticated user's borrowed records",
    description="Retrieves all active and repaid borrowed records and computes total outstanding amount.",
)
async def list_borrowed_records(
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> BorrowedRecordsSummary:
    user_id = current_user["id"]
    token = current_user["token"]
    summary = borrowed_service.get_user_records_summary(
        user_id=user_id,
        access_token=token,
    )
    return BorrowedRecordsSummary(**summary)


@router.patch(
    "/{record_id}/repay",
    response_model=BorrowedRecordResponse,
    status_code=status.HTTP_200_OK,
    summary="Mark loan as repaid",
    description="Marks an active loan as fully repaid and sets the repayment timestamp.",
)
async def mark_loan_as_repaid(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> BorrowedRecordResponse:
    user_id = current_user["id"]
    token = current_user["token"]
    updated_record = borrowed_service.mark_record_repaid(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return BorrowedRecordResponse(**updated_record)


@router.delete(
    "/{record_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a borrowed record permanently",
    description="Permanently deletes the specified borrowed loan record belonging to the authenticated user.",
)
async def delete_borrowed_record(
    record_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
) -> Dict[str, Any]:
    user_id = current_user["id"]
    token = current_user["token"]
    result = borrowed_service.delete_record(
        record_id=record_id,
        user_id=user_id,
        access_token=token,
    )
    return result
