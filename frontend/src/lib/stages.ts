import type { Milestones } from '@/hooks/useAnalysis'

export type StageState = 'pending' | 'active' | 'done'

export interface Stage {
  label: string
  detail: string
  state: StageState
}

/** Map real backend milestones to the five user-facing stages. */
export function stagesFrom(m: Milestones): Stage[] {
  const quality: StageState = m.imageChecked ? 'done' : m.sent ? 'active' : 'pending'
  const ai: StageState = m.observed ? 'done' : m.aiStarted ? 'active' : 'pending'
  const recs: StageState = m.scored ? 'done' : m.observed ? 'active' : 'pending'
  const metrics = m.metrics
  return [
    {
      label: 'Checking image quality',
      detail: metrics
        ? `${metrics.width}×${metrics.height}px · ${metrics.format} · sharpness index ${Math.round(metrics.blur_variance)}`
        : 'Validating file, dimensions and blur',
      state: quality,
    },
    { label: 'Evaluating lighting and clarity', detail: 'AI vision model', state: ai },
    { label: 'Reviewing framing and composition', detail: 'AI vision model', state: ai },
    { label: 'Evaluating background and presentation', detail: 'AI vision model', state: ai },
    { label: 'Generating recommendations', detail: 'Deterministic scoring engine', state: recs },
  ]
}

/** Progress only moves when a real milestone is reached. */
export function percentFrom(m: Milestones): number {
  if (m.scored) return 100
  if (m.observed) return 90
  if (m.aiStarted) return 30
  if (m.imageChecked) return 20
  return m.sent ? 8 : 0
}
