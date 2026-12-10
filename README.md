# DataGhost

## AI-Driven Multi-Format Document Privacy Intelligence and Hidden Data Leakage Prevention System

DataGhost is a privacy intelligence system that scans documents (`PDF`, `DOCX`, `XLSX`, `PPTX`, `JPG`, `PNG`) to identify sensitive information (PII & secrets), hidden metadata/EXIF leaks, and hidden document artifacts (annotations, comments, tracked deletions, hidden sheets/rows/columns, speaker notes), and generates sanitized document copies.

## Technologies

- **Frontend:** React, TypeScript, Tailwind CSS
- **Backend:** Python, FastAPI, SQLAlchemy, Alembic, Pydantic
- **Database:** PostgreSQL (optional via `.env`) / SQLite (out-of-the-box local fallback)
- **AI / NLP:** Microsoft Presidio, spaCy (`en_core_web_sm`), Google Gemini API (optional BYOK or `.env`)

## Developers

- **GBVK:** Backend and AI
- **Anvith:** Frontend and UI

---

## Quickstart (Local Usage)

### 1. Backend Setup & Launch
No external database setup is required to run locally—by default, the backend uses a local SQLite database (`backend/dataghost.db`) if `.env` is not configured.

```powershell
cd backend
pip install -r requirements.txt
python -m spacy download en_core_web_sm
uvicorn app.main:app --reload --port 8000
```

- **API Base URL:** `http://localhost:8000/api/v1`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`
- **API Contract:** See [docs/api-contract.md](docs/api-contract.md)

### 2. Frontend Setup & Launch
Open a second terminal from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

- **Frontend URL:** `http://localhost:5173`
- **Optional `.env`:** Copy `frontend/.env.example` to `frontend/.env` to point `VITE_API_BASE_URL` to a different backend host (defaults to `http://localhost:8000`).

### 3. Optional Backend Configuration (`.env`)
Copy `backend/.env.example` to `backend/.env` only if you want to customize settings such as:
- `DATABASE_URL` — switch from local SQLite to PostgreSQL (`postgresql+psycopg2://...`)
- `GEMINI_API_KEY` — set a default server-side Gemini key (otherwise users can pass their own key at runtime via the UI / `X-Gemini-Api-Key` header)
- `CORS_ORIGINS` — add additional allowed frontend URLs (defaults to `http://localhost:5173`)
- `MAX_FILE_SIZE_MB` — maximum upload size in MB (default `25`)

### 4. Using Google Gemini AI Analysis
- **Bring Your Own Key (Recommended for Public Use):** Pass your Gemini API key in the frontend AI settings (or via the `X-Gemini-Api-Key` request header on `POST /api/v1/scans` and `POST /api/v1/ai/validate-key`). Keys are never stored in the database.
- **Without a Gemini Key:** Presidio, spaCy, regex secret detection, metadata/EXIF inspection, hidden-data detection, sanitization, and reporting all work offline with zero API key required.

### 5. Running Tests
```powershell
# Backend tests
cd backend
pytest -v

# Frontend tests & build
cd frontend
npm test
npm run build
```
