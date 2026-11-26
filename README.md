# FinTrack — Personal Finance & Loan Tracking System

FinTrack is a full-stack personal finance and loan tracking web application. It enables users to compute financial calculations (Simple Interest, Compound Interest, and EMI), manage borrowed and lent money with peer contacts, and maintain persistent loan records with real-time updates.

---

## 🛠️ Technology Stack

- **Frontend:**
  - React.js with Vite
  - React Router
  - Fetch API
  - HTML5 & Responsive CSS3

- **Backend:**
  - Python (3.10+)
  - FastAPI (RESTful API architecture)
  - Pydantic v2 (Data validation & schemas)
  - Uvicorn (ASGI web server)

- **Database & Authentication:**
  - PostgreSQL hosted on Supabase
  - Supabase Auth (Email / Password authentication)
  - Row Level Security (RLS) policies

- **Development & Tooling:**
  - VS Code / Antigravity
  - Git & GitHub
  - Pytest & Vitest

---

## 📁 Project Architecture & Folder Structure

FinTrack adopts a clean, modular architecture separating client-side presentation, server-side API processing, and cloud database migrations.

```text
Fin_Track/
│
├── frontend/                     # React + Vite client-side single page application
│   ├── public/                   # Static assets (favicons, SVGs, public resources)
│   ├── src/
│   │   ├── assets/               # Image files, icons, and bundled media
│   │   ├── components/           # Reusable UI component library
│   │   │   ├── layout/           # Structural components (Navbar, Sidebar, Footer, Container)
│   │   │   ├── common/           # Generic widgets (Buttons, Modals, Inputs, Cards, Loaders)
│   │   │   └── calculators/      # Shared calculation widgets and input forms
│   │   ├── pages/                # Top-level route pages (Home, Login, Register, Dashboard)
│   │   ├── features/             # Domain-specific modular feature slices
│   │   │   ├── auth/             # Authentication logic, forms, and state management
│   │   │   ├── dashboard/        # Dashboard metrics, summary cards, and user greetings
│   │   │   ├── loans/            # Borrowed and lent tracking views, lists, and forms
│   │   │   └── calculators/      # Simple interest, compound interest, and EMI calculator views
│   │   ├── hooks/                # Custom reusable React hooks (e.g., useAuth, useDebounce)
│   │   ├── context/              # React Context providers for global state (e.g., AuthContext)
│   │   ├── services/             # HTTP clients and API service adapters (Supabase, FastAPI)
│   │   ├── utils/                # Pure utility functions (formatting, currency, calculations)
│   │   ├── styles/               # Global styles, variables, typography, and responsive themes
│   │   ├── App.jsx               # Root application entry component and route provider
│   │   └── main.jsx              # Vite React DOM mount point
│   ├── index.html                # Single-page application HTML entry point
│   ├── package.json              # Frontend dependencies and scripts
│   └── .env.example              # Template for frontend environment variables
│
├── backend/                      # Python FastAPI server
│   ├── app/
│   │   ├── api/                  # API route endpoints and versioned routers (e.g., v1)
│   │   ├── core/                 # Core configuration, security, CORS, and settings
│   │   ├── schemas/              # Pydantic schemas for request validation & response serialization
│   │   ├── services/             # Pure business logic and financial calculation routines
│   │   ├── repositories/         # Database access layer and Supabase client abstraction
│   │   ├── db/                   # Database engine, connection pooling, and session management
│   │   └── main.py               # FastAPI application factory and ASGI entry point
│   ├── tests/                    # Automated unit, integration, and endpoint tests
│   ├── requirements.txt          # Python runtime dependencies
│   └── .env.example              # Template for backend environment variables
│
├── supabase/                     # Supabase database configuration and scripts
│   └── migrations/               # PostgreSQL schema migrations, RLS policies, and triggers
│
├── .gitignore                    # Git ignore specifications for Python, Node, and secrets
└── README.md                     # Project documentation and architectural guide
```

---

## 🚀 Getting Started (Initial Setup)

### Prerequisites

- **Node.js**: v18.0.0 or higher
- **Python**: v3.10 or higher
- **Git**

### 1. Frontend Setup

```bash
cd frontend

# Copy environment variables template
cp .env.example .env

# Install dependencies
npm install

# Start development server
npm run dev
```

The frontend development server will launch at `http://localhost:5173`.

### 2. Backend Setup

```bash
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS / Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment variables template
cp .env.example .env

# Run FastAPI development server with hot-reload
uvicorn app.main:app --reload --port 8000
```

The backend API documentation will be available at:
- Interactive Swagger UI: `http://localhost:8000/docs`
- ReDoc UI: `http://localhost:8000/redoc`
- Health check: `http://localhost:8000/health`

---

## 🔒 Security & Environment Configuration

- **Never commit `.env` files** containing live database credentials, service role keys, or authentication secrets.
- Always use the `.env.example` templates to document required environment variables.
- Authentication is handled via **Supabase Auth** with strict PostgreSQL **Row Level Security (RLS)** ensuring users access only their own records.

---

## 🗺️ Next Steps

1. Configure Supabase project and environment credentials.
2. Define PostgreSQL database schema and RLS policies for loans and calculation history.
3. Implement Supabase Auth integration on the frontend (Registration, Login, Protected Routes).
4. Build Financial Calculators (Simple Interest, Compound Interest, EMI).
5. Implement Borrowed and Lent money tracking with real-time peer balance summaries.
