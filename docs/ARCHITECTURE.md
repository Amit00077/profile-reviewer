# Architecture

```
┌──────────────────────── Browser (React + TS + Vite) ────────────────────────┐
│ UploadCard / PhotoSlot ─ client-side validation (type, ≤10 MB)               │
│ useSingleAnalysis / useCompareAnalysis ─ fetch + NDJSON stream reader        │
│ AnalysisProgress ─ stages driven ONLY by server milestones                   │
│ ResultsView / CompareView ─ score ring, breakdown, insights, guidance        │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │  multipart/form-data  (Vite dev proxy /api → :8000)
┌───────────────▼──────────────── FastAPI backend ────────────────────────────┐
│ main.py           routes, size-limited reads, safe error handlers            │
│ image_processing  1. validate + decode (Pillow verify), EXIF transpose,      │
│                      metrics (dims, blur, brightness), strip metadata,       │
│                      downscale to ≤1536 px JPEG                              │
│ providers/        2. VisionProvider ABC → GeminiProvider (HTTPX REST)        │
│                      structured JSON schema, 1 retry on invalid output       │
│ scoring.py        3-5. deterministic rules, caps, safety overrides, verdict  │
│ analysis.py       6. AnalysisResult / CompareResult assembly + ranking       │
│ streaming.py      NDJSON progress events for the same pipeline               │
└───────────────┬─────────────────────────────────────────────────────────────┘
                │ HTTPS, key in x-goog-api-key header (never in URL/logs)
         Google Gemini generateContent (vision)
```

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Status, provider, model, whether a key is configured (never the key itself) |
| POST | `/api/analyze` | One image (`file`), returns `AnalysisResult` JSON |
| POST | `/api/compare` | 2–3 images (`files`), returns `CompareResult` JSON |
| POST | `/api/analyze/stream` | Same as analyze, as NDJSON progress events plus the final result |
| POST | `/api/compare/stream` | Same as compare, as NDJSON per-photo progress plus the final result |

The UI uses the streaming variants. The plain JSON endpoints exist for API clients and tests and
share the exact same pipeline code.

### Why streaming?

The brief asks for loading stages without fake delays. The backend emits a line when each real
milestone completes: `image_checked` (with measured metrics), `ai_started`,
`observations_received`, `scored`, then `result`. The three AI stages ("lighting", "framing",
"background") are one model call, so the UI shows them running **together** rather than pretending
to sequence them. Files are validated *before* the stream opens, so bad uploads still get proper
HTTP status codes (413/415/422). Errors after that arrive as an `error` event.

## Error model

All errors use `{code, message, details}`. Codes: `INVALID_FILE_TYPE` 415, `FILE_TOO_LARGE` 413,
`EMPTY_FILE` 400, `CORRUPT_IMAGE` 422, `IMAGE_TOO_SMALL` 422, `IMAGE_TOO_LARGE` 413,
`INVALID_PHOTO_COUNT` 400, `BAD_REQUEST` 400, `MISSING_API_KEY` 503, `PROVIDER_TIMEOUT` 504,
`PROVIDER_RATE_LIMITED` 429, `PROVIDER_AUTH_FAILED` / `PROVIDER_MODEL_NOT_FOUND` /
`PROVIDER_UNAVAILABLE` / `PROVIDER_ERROR` / `INVALID_MODEL_RESPONSE` 502, `CONTENT_BLOCKED` 422,
`INTERNAL_ERROR` 500 (the stack trace is logged server-side only). The frontend maps codes to
friendly titles and hints (`lib/api.ts`) and treats network failures as `BACKEND_UNAVAILABLE`.

## Privacy and resources

- Uploads are read into memory, capped at 10 MB + 1 byte, and never written to disk.
- Pillow's decompression-bomb guard is set to 60 MP.
- The copy sent to the AI is re-encoded without EXIF (removes GPS and device data) and downscaled.
- There's no database and no persistence. Previews in the browser use object URLs that are revoked
  on change or unmount.

## Provider abstraction

`VisionProvider.analyze(bytes, mime) -> VisionObservations`. To add a provider (OpenAI, Claude,
a local model), implement that method, map the provider's errors to `ProviderError` codes, and
register it in `providers/__init__.py:build_provider` under a new `VISION_PROVIDER` value. Scoring
code doesn't change.

## Frontend structure

```
src/
  App.tsx                    mode switch (single / compare), lazy-loaded heavy views
  components/ui/             shadcn/ui-style primitives (Button, Card, Badge, Progress)
  components/layout/         Header, Footer (fairness statement)
  components/landing/        Benefits, How it works, About
  components/upload/         UploadCard + useFileDrop (drag/drop, keyboard, validation)
  components/analysis/       AnalysisProgress (milestone-driven)
  components/results/        ScoreRing, VerdictBadge, CategoryBreakdown (+Recharts radar),
                             Sections (flags, why, guidance, final), Transparency
  components/compare/        PhotoSlot, CompareView (dashboard, rank cards, details)
  hooks/                     useAnalysis (stream state), usePreviewUrl, useElapsed
  lib/                       api (fetch + NDJSON), validation, stages, utils
  types/api.ts               mirrors backend Pydantic schemas
```

## Testing

- **Backend (pytest, 68 tests):** validation, sizes, dimensions, blur, every scoring rule, verdict
  thresholds and overrides, unknown handling, the Gemini adapter against `httpx.MockTransport`
  (retry, invalid JSON, HTTP errors, timeout, safety block, key not in URL), the API including
  streaming, and comparison ranking. A `FakeProvider` exists only in `tests/`.
- **Frontend (Vitest + Testing Library, 23 tests):** file validation, upload interactions, stage
  mapping, loading → results with a controllable stream, error states (backend down, missing key,
  server validation, mid-stream AI error), and the three-photo comparison including remove/replace.
