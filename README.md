# DatePe PhotoScore

**AI-powered dating profile photo analyzer.** It evaluates *photo presentation quality*: lighting,
focus, framing, background and visibility. It never rates appearance.

> PhotoScore evaluates photo quality and presentation, not your appearance, identity or personal worth.

## Features

- **Single-photo analysis:** drag-and-drop upload with client and server validation, a live progress
  view driven by real backend milestones, a score out of 10, a verdict, a nine-category breakdown with
  bars and a radar chart, strengths and weaknesses, prioritized guidance, and a realistic target range.
- **Hybrid engine:** a vision model (Gemini) returns *observations only*. A deterministic Python engine
  combines them with local image checks (resolution, blur, brightness) to compute every point. See
  [docs/SCORING_METHODOLOGY.md](docs/SCORING_METHODOLOGY.md).
- **Transparency:** every result can show its measurements, rule adjustments and the raw,
  schema-validated AI JSON.
- **Three-photo comparison (bonus):** analyzes 2–3 photos independently, then ranks them and
  explains why each one ranks above the next. No face recognition or identity matching.
- **Safety:** safety and privacy concerns trigger warnings or verdict overrides. Uploads stay in
  memory, and EXIF/GPS data is stripped before the AI call.
- **Honest failure modes:** a missing key, timeouts, provider errors and invalid model output all
  produce clear errors. Fake results are never returned.

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui-style components (Radix + CVA), Framer Motion, Lucide React, Recharts |
| Backend | Python 3.11+ (tested on 3.14), FastAPI, Pydantic v2, pydantic-settings, HTTPX, Pillow |
| AI | Google Gemini `generateContent` with structured JSON output, behind a `VisionProvider` abstraction |
| Tests | pytest, Vitest, Testing Library |

## Folder structure

```
backend/
  app/
    main.py               FastAPI routes + error handlers
    settings.py           env configuration
    scoring_config.py     ALL weights, levels, thresholds (single source of truth)
    schemas.py            Pydantic models (AI contract + API responses)
    errors.py             safe, typed API errors
    providers/            VisionProvider base, prompt, Gemini implementation, factory
    services/             image_processing, scoring, guidance, analysis, streaming
  tests/                  pytest suite (FakeProvider lives here only)
frontend/
  src/                    components/, hooks/, lib/, types/, App.tsx (see docs/ARCHITECTURE.md)
docs/
  ARCHITECTURE.md  SCORING_METHODOLOGY.md  RESEARCH_NOTES.md
.env.example  .gitignore  README.md
```

## Installation

Prerequisites: Python 3.11+ and Node.js 20+.

```bash
# Backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt

# Frontend
cd ../frontend
npm install
```

## Environment variables

Copy `.env.example` to `backend/.env` (the repository-root `.env` is read too) and set your key:

| Variable | Default | Purpose |
|---|---|---|
| `VISION_PROVIDER` | `gemini` | Which provider implementation to use |
| `GEMINI_API_KEY` | – | **Required** for analysis. Get one at https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | Any vision-capable Gemini model id. Lite answered in 6–8 s in testing; `gemini-3.5-flash` gives richer observations but took 12–75 s under load; `gemini-flash-latest` timed out; `gemini-2.5-flash` is retired |
| `GEMINI_API_BASE` | `https://generativelanguage.googleapis.com/v1beta` | API base URL |
| `AI_TIMEOUT_SECONDS` | `60` | Provider timeout |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed browser origins |
| `VITE_API_BASE_URL` | *(empty)* | Frontend only; set it if you don't use the Vite proxy |

The key is only read by the backend. It is sent in a header (never in the URL), never logged and
never returned. `/api/health` only reports whether a key is configured.

## Running

```bash
# Terminal 1: backend on http://127.0.0.1:8000  (OpenAPI docs at /docs)
cd backend
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000     # Windows
# .venv/bin/python -m uvicorn app.main:app --reload --port 8000       # macOS/Linux

# Terminal 2: frontend on http://localhost:5173 (proxies /api to :8000)
cd frontend
npm run dev
```

Production build: `npm run build` in `frontend/` (output in `frontend/dist`).

## API

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/health` | – | `{status, provider, model, provider_configured}` |
| POST | `/api/analyze` | multipart `file` | `AnalysisResult` |
| POST | `/api/compare` | multipart `files` ×2–3 | `CompareResult` |
| POST | `/api/analyze/stream` | multipart `file` | NDJSON: `stage` events, then `result` or `error` |
| POST | `/api/compare/stream` | multipart `files` ×2–3 | NDJSON, as above |

Example:

```bash
curl -F "file=@me.jpg" http://127.0.0.1:8000/api/analyze
```

An `AnalysisResult` contains `overall_score`, `total_points`, `verdict {code,label,reason,overridden}`,
`summary`, `categories[] {key,label,weight,observed_level,level,fraction,points,explanation,evidence,adjustments,source}`,
`strengths[]`, `improvements[]`, `recommendations[]`, `final {current_score,priorities,target_low,target_high,note}`,
`flags[]`, `image` (metrics), `observations` (raw validated AI JSON), `provider` and `processing_ms`.

Errors always look like `{"code": "...", "message": "...", "details": {}}`. The codes are listed in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#error-model). Interactive docs are at
`http://127.0.0.1:8000/docs`.

## Testing

```bash
cd backend  && .venv/Scripts/python -m pytest     # 68 tests
cd frontend && npm test                            # 23 tests
cd frontend && npx tsc -b && npm run lint          # types + lint
```

The scoring tests use controlled observation fixtures, so they never call the AI provider. The Gemini
adapter is tested against `httpx.MockTransport`.

## Limitations

See [docs/SCORING_METHODOLOGY.md §10](docs/SCORING_METHODOLOGY.md#10-limitations). In short: the
observations depend on the model and can vary slightly between runs; the weights come from guidance
rather than outcome data; the blur and brightness thresholds are heuristics; and the safety screening
is not a full moderation system.
