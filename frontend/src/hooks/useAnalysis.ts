import { useCallback, useEffect, useRef, useState } from 'react'
import { analyzePhoto, ApiError, comparePhotos } from '@/lib/api'
import type { AnalysisResult, CompareResult, ImageMetrics, StreamEvent } from '@/types/api'

/**
 * Milestones reported by the backend stream. Each one is set only when the
 * server actually reaches it, never on a timer.
 */
export interface Milestones {
  sent: boolean
  imageChecked: boolean
  aiStarted: boolean
  observed: boolean
  scored: boolean
  metrics?: ImageMetrics
}

const EMPTY: Milestones = { sent: false, imageChecked: false, aiStarted: false, observed: false, scored: false }

type Status = 'idle' | 'running' | 'success' | 'error'

function reduce<T>(m: Milestones, e: StreamEvent<T>): Milestones {
  if (e.event !== 'stage') return m
  switch (e.stage) {
    case 'image_checked':
      return { ...m, imageChecked: true, metrics: m.metrics ?? e.metrics }
    case 'ai_started':
      return { ...m, aiStarted: true }
    case 'observations_received':
      return { ...m, observed: true }
    case 'scored':
      return { ...m, scored: true }
  }
}

export function useSingleAnalysis() {
  const [status, setStatus] = useState<Status>('idle')
  const [milestones, setMilestones] = useState<Milestones>(EMPTY)
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [error, setError] = useState<unknown>(null)
  const abortRef = useRef<AbortController | null>(null)

  const start = useCallback(async (file: File) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setStatus('running')
    setError(null)
    setResult(null)
    setMilestones({ ...EMPTY, sent: true })
    try {
      const data = await analyzePhoto(file, (e) => setMilestones((m) => reduce(m, e)), ctrl.signal)
      setResult(data)
      setStatus('success')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setError(e instanceof ApiError ? e : new ApiError('UNKNOWN', 'Unexpected error.'))
      setStatus('error')
    }
  }, [])

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setStatus('idle')
    setResult(null)
    setError(null)
    setMilestones(EMPTY)
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  return { status, milestones, result, error, start, reset }
}

export type PhotoProgress = 'checking' | 'checked' | 'analyzing' | 'done'

export function useCompareAnalysis() {
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState<PhotoProgress[]>([])
  const [scored, setScored] = useState(false)
  const [result, setResult] = useState<CompareResult | null>(null)
  const [error, setError] = useState<unknown>(null)
  const abortRef = useRef<AbortController | null>(null)

  const onEvent = useCallback((e: StreamEvent<CompareResult>) => {
    if (e.event !== 'stage') return
    setProgress((p) => {
      const next = [...p]
      if (e.stage === 'image_checked') next[e.index] = 'checked'
      if (e.stage === 'ai_started') return next.map(() => 'analyzing' as const)
      if (e.stage === 'observations_received') next[e.index] = 'done'
      return next
    })
    if (e.stage === 'scored') setScored(true)
  }, [])

  const start = useCallback(
    async (files: File[]) => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setStatus('running')
      setError(null)
      setResult(null)
      setScored(false)
      setProgress(files.map(() => 'checking'))
      try {
        setResult(await comparePhotos(files, onEvent, ctrl.signal))
        setStatus('success')
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        setError(e)
        setStatus('error')
      }
    },
    [onEvent],
  )

  const reset = useCallback(() => {
    abortRef.current?.abort()
    setStatus('idle')
    setResult(null)
    setError(null)
    setProgress([])
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  return { status, progress, scored, result, error, start, reset }
}
