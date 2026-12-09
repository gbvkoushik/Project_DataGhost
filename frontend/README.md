# DataGhost Frontend

React + TypeScript + Vite + Tailwind CSS + Shadcn UI frontend for **DataGhost** (AI-Driven Multi-Format Document Privacy Intelligence and Hidden Data Leakage Prevention System), strictly aligned with `docs/api-contract.md` (v1.0.0).

## Prerequisites

- Node.js 20+ and npm 10+
- DataGhost FastAPI backend running (default: `http://localhost:8000`)

## Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Vite serves the frontend on `http://localhost:5173`.

## Environment Variables

Configured in `.env` (see `.env.example`):

- `VITE_API_BASE_URL=http://localhost:8000`

All Axios requests and sanitized file download links resolve against `VITE_API_BASE_URL` via `src/services/api.ts`, making it easy to switch between localhost, LAN IP, or tunnel URLs without code changes.

## Scripts

- `npm run dev` — Start Vite development server on port `5173`
- `npm run build` — Type-check (`tsc -b`) and create production bundle (`dist/`)
- `npm run lint` — Run TypeScript compiler check (`tsc --noEmit`)
- `npm run test` — Run Vitest unit & component tests

## Connected Backend Endpoints (`docs/api-contract.md`)

- `GET /api/v1/health` — Live backend connection, NLP engine (`presidio+spacy`), and AI mode status
- `POST /api/v1/ai/validate-key` — Optional Bring-Your-Own-Key (BYOK) Gemini API key validation via `X-Gemini-Api-Key` (stored only in `sessionStorage`)
- `POST /api/v1/documents` — Multipart (`FormData`) upload for `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.jpg`/`.jpeg`, `.png` (max `25 MB`) with progress and `400`/`413`/`415` error handling
- `POST /api/v1/scans` — Privacy, secret, metadata, hidden-data, and optional Gemini AI scan (`X-Gemini-Api-Key`)
- `GET /api/v1/scans/{scan_id}` — Risk score, risk level, category/severity breakdown, metadata/hidden-leak indicators, and `summary.ai_analysis`
- `GET /api/v1/scans/{scan_id}/findings` — Interactive findings explorer with `category` and `severity` query filters
- `POST /api/v1/documents/{document_id}/sanitize` — Sanitize document (`redact_pii`, `strip_metadata`, `remove_hidden_data`, `replacement_token`)
- `GET /api/v1/documents/{document_id}/download` — Download the sanitized output file
- `DELETE /api/v1/documents/{document_id}` — Permanently delete uploaded/sanitized files and scan/finding records
- `GET /api/v1/reports/{scan_id}` — Consolidated privacy intelligence report with recommendations
