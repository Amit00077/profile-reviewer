// Mirrors backend/app/schemas.py. Keep in sync when the API changes.

export type Level = 'excellent' | 'good' | 'average' | 'poor' | 'very_poor'
export type ObservedLevel = Level | 'unknown'
export type TriState = 'yes' | 'no' | 'unknown'
export type VerdictCode = 'recommended' | 'recommended_with_improvements' | 'not_recommended'

export interface Observation {
  level: ObservedLevel
  evidence: string
  tip: string
}

export interface VisionObservations {
  face_visibility: Observation
  lighting: Observation
  sharpness: Observation
  expression: Observation
  composition: Observation
  background: Observation
  naturalness: Observation
  subject_count: 'none' | 'one' | 'multiple' | 'unknown'
  eyes_visible: TriState
  sunglasses: TriState
  face_obstructed: TriState
  obstruction_description: string
  heavy_filter_or_edit: TriState
  safety: { concern: 'none' | 'minor' | 'serious' | 'unknown'; categories: string[]; description: string }
  summary: string
}

export interface ImageMetrics {
  width: number
  height: number
  aspect_ratio: number
  megapixels: number
  format: string
  file_size_bytes: number
  blur_variance: number
  brightness: number
  contrast: number
}

export interface CategoryScore {
  key: string
  label: string
  weight: number
  observed_level: ObservedLevel
  level: Level
  fraction: number
  points: number
  explanation: string
  evidence: string
  adjustments: string[]
  source: 'ai' | 'local' | 'hybrid'
}

export interface Flag {
  code: string
  severity: 'info' | 'warning' | 'critical'
  message: string
}

export interface Verdict {
  code: VerdictCode
  label: string
  reason: string
  overridden: boolean
}

export interface Insight {
  category: string
  title: string
  detail: string
}

export interface Recommendation {
  category: string
  priority: number
  action: string
  reason: string
}

export interface FinalRecommendation {
  current_score: number
  priorities: string[]
  target_low: number
  target_high: number
  note: string
}

export interface AnalysisResult {
  filename: string
  overall_score: number
  total_points: number
  max_points: number
  verdict: Verdict
  summary: string
  categories: CategoryScore[]
  strengths: Insight[]
  improvements: Insight[]
  recommendations: Recommendation[]
  final: FinalRecommendation
  flags: Flag[]
  image: ImageMetrics
  observations: VisionObservations
  provider: { name: string; model: string }
  processing_ms: number
}

export interface RankedPhoto {
  rank: number
  index: number
  analysis: AnalysisResult
  reason: string
}

export interface CompareResult {
  ranking: RankedPhoto[]
  best_index: number
  summary: string
  comparisons: string[]
}

export interface ApiErrorBody {
  code: string
  message: string
  details?: Record<string, unknown>
}

export type StageName = 'image_checked' | 'ai_started' | 'observations_received' | 'scored'

export type StreamEvent<T> =
  | { event: 'stage'; stage: StageName; index: number; metrics?: ImageMetrics }
  | { event: 'result'; data: T }
  | { event: 'error'; code: string; message: string; details?: Record<string, unknown> }
