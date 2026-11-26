from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.calculations import router as calculations_router
from app.api.borrowed_records import router as borrowed_records_router
from app.api.lent_records import router as lent_records_router
from app.api.compound_borrowed_records import router as compound_borrowed_records_router
from app.api.emi_loans import router as emi_loans_router
from app.api.dashboard import router as dashboard_router

app = FastAPI(
    title="FinTrack API",
    description="Personal Finance & Loan Tracking System Backend API",
    version="0.1.0",
)

# CORS Middleware setup for frontend communication
# Allowed origins are loaded dynamically from settings.cors_origins (configured via ALLOWED_ORIGINS env var)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["*"],
    max_age=600,
)

# Register API Routers
app.include_router(calculations_router)
app.include_router(borrowed_records_router)
app.include_router(lent_records_router)
app.include_router(compound_borrowed_records_router)
app.include_router(emi_loans_router)
app.include_router(dashboard_router)


@app.get("/")
async def read_root():
    return {
        "app": "FinTrack API",
        "status": "online",
        "message": "Welcome to FinTrack — Personal Finance & Loan Tracking System API",
    }


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "fintrack-backend",
    }
