import type { AnalysisResult, ApiErrorBody, CompareResult, StreamEvent } from '@/types/api'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: Record<string, unknown>

  constructor(code: string, message: string, status = 0, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

const FRIENDLY: Record<string, { title: string; hint?: string }> = {
  BACKEND_UNAVAILABLE: { title: "Can't reach the PhotoScore server", hint: 'The server may be starting up, which can take up to a minute. Please wait a moment and try again.' },
  MISSING_API_KEY: { title: 'AI analysis is not configured', hint: 'Add GEMINI_API_KEY to backend/.env and restart the backend. We never show made-up results.' },
  INVALID_FILE_TYPE: { title: 'Unsupported file type', hint: 'Use a JPG, PNG or WEBP photo.' },
  FILE_TOO_LARGE: { title: 'File is too large', hint: 'Photos must be 10 MB or smaller.' },
  CORRUPT_IMAGE: { title: "We couldn't read that image", hint: 'Try exporting it again or choose another photo.' },
  IMAGE_TOO_SMALL: { title: 'Image is too small', hint: 'Use the original, full-size photo.' },
  PROVIDER_TIMEOUT: { title: 'The AI took too long', hint: 'This is usually temporary. Please try again.' },
  PROVIDER_UNAVAILABLE: { title: 'The AI service is temporarily overloaded', hint: 'We retried automatically. Please try again in a minute.' },
  PROVIDER_RATE_LIMITED: { title: 'The AI service is busy', hint: 'Wait a few seconds and try again.' },
  PROVIDER_AUTH_FAILED: { title: 'AI provider rejected the API key', hint: 'Check GEMINI_API_KEY in backend/.env.' },
  PROVIDER_MODEL_NOT_FOUND: { title: 'AI model not available', hint: 'Check GEMINI_MODEL in backend/.env.' },
  INVALID_MODEL_RESPONSE: { title: 'The AI response was unreadable', hint: 'No score was generated. Please try again.' },
  CONTENT_BLOCKED: { title: "This photo can't be analyzed", hint: 'It may contain content the AI provider does not support.' },
}

export function describeError(err: unknown): { title: string; message: string; hint?: string; code: string } {
  if (err instanceof ApiError) {
    const f = FRIENDLY[err.code]
    return { code: err.code, title: f?.title ?? 'Something went wrong', message: err.message, hint: f?.hint }
  }
  return { code: 'UNKNOWN', title: 'Something went wrong', message: 'An unexpected error occurred. Please try again.' }
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as ApiErrorBody
    if (body?.code) return new ApiError(body.code, body.message, res.status, body.details)
  } catch {
    /* non-JSON body, e.g. proxy error page */
  }
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return new ApiError('BACKEND_UNAVAILABLE', 'The analysis server did not respond.', res.status)
  }
  return new ApiError('HTTP_ERROR', `Request failed (${res.status}).`, res.status)
}

async function post(path: string, body: FormData, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { method: 'POST', body, signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError('BACKEND_UNAVAILABLE', 'Could not connect to the analysis server.')
  }
  if (!res.ok) throw await toApiError(res)
  return res
}

/** Reads an NDJSON stream and forwards each event; resolves with the final result. */
async function consumeStream<T>(res: Response, onEvent: (e: StreamEvent<T>) => void): Promise<T> {
  if (!res.body) throw new ApiError('BACKEND_UNAVAILABLE', 'Empty response from the analysis server.')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    buffer += decoder.decode(value, { stream: !done })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.trim()) continue
      const event = JSON.parse(line) as StreamEvent<T>
      if (event.event === 'error') throw new ApiError(event.code, event.message, 200, event.details)
      onEvent(event)
      if (event.event === 'result') return event.data
    }
    if (done) break
  }
  throw new ApiError('BACKEND_UNAVAILABLE', 'The connection closed before the analysis finished.')
}

export async function analyzePhoto(
  file: File,
  onEvent: (e: StreamEvent<AnalysisResult>) => void = () => {},
  signal?: AbortSignal,
): Promise<AnalysisResult> {
  const form = new FormData()
  form.append('file', file)
  return consumeStream(await post('/api/analyze/stream', form, signal), onEvent)
}

export async function comparePhotos(
  files: File[],
  onEvent: (e: StreamEvent<CompareResult>) => void = () => {},
  signal?: AbortSignal,
): Promise<CompareResult> {
  const form = new FormData()
  files.forEach((f) => form.append('files', f))
  return consumeStream(await post('/api/compare/stream', form, signal), onEvent)
}
