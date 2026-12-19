import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Crown, GitCompareArrows, Loader2, RotateCcw, Scale, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useCallback, useState } from 'react'
import { ErrorState } from '@/components/ErrorState'
import { ResultsView } from '@/components/results/ResultsView'
import { ScoreRing } from '@/components/results/ScoreRing'
import { VerdictBadge } from '@/components/results/VerdictBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { type PhotoProgress, useCompareAnalysis } from '@/hooks/useAnalysis'
import { usePreviewUrl } from '@/hooks/usePreviewUrl'
import { cn } from '@/lib/utils'
import type { CompareResult, RankedPhoto } from '@/types/api'
import { PhotoSlot } from './PhotoSlot'

const SLOTS = 3

/** Progress is indexed by submitted order (empty slots skipped); map it back onto visible slots. */
function mapProgressToSlots(slots: (File | null)[], progress: PhotoProgress[]): (PhotoProgress | undefined)[] {
  const out: (PhotoProgress | undefined)[] = []
  let next = 0
  for (const f of slots) out.push(f ? progress[next++] : undefined)
  return out
}

const RANK_STYLE = ['bg-gradient-brand text-white', 'bg-navy-900 text-white', 'bg-navy-300 text-navy-950']

function RankCard({ item, file, best, onDetails }: { item: RankedPhoto; file: File; best: boolean; onDetails: () => void }) {
  const url = usePreviewUrl(file)
  const a = item.analysis
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: (item.rank - 1) * 0.1 }}
      className={cn('flex flex-col overflow-hidden rounded-[var(--radius-card)] border bg-surface shadow-soft', best ? 'border-brand-500/40 shadow-lift ring-2 ring-brand-500/20' : 'border-line')}
      data-testid={`rank-${item.rank}`}
    >
      <div className="relative">
        {url && <img src={url} alt={`Ranked #${item.rank}: ${a.filename}`} className="aspect-[4/5] w-full object-cover" />}
        <span className={cn('absolute left-3 top-3 rounded-full px-3 py-1 text-sm font-extrabold shadow-soft', RANK_STYLE[item.rank - 1])}>#{item.rank}</span>
        {best && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-brand-600 shadow-soft">
            <Crown className="size-3.5" aria-hidden /> Best pick
          </span>
        )}
        <div className="absolute -bottom-10 right-4 rounded-full bg-surface p-1 shadow-lift">
          <ScoreRing score={a.overall_score} size={84} stroke={8} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5 pt-4">
        <div className="pr-24">
          <p className="truncate text-sm font-bold" title={a.filename}>
            {a.filename}
          </p>
          <div className="mt-1.5">
            <VerdictBadge code={a.verdict.code} label={a.verdict.label} size="sm" />
          </div>
        </div>
        <div className="grid gap-2 text-sm">
          {a.strengths.slice(0, 2).map((s) => (
            <p key={s.category} className="flex items-start gap-2">
              <ThumbsUp className="mt-0.5 size-4 shrink-0 text-good" aria-hidden /> <span>{s.title}</span>
            </p>
          ))}
          {a.improvements.slice(0, 2).map((s) => (
            <p key={s.category} className="flex items-start gap-2">
              <ThumbsDown className="mt-0.5 size-4 shrink-0 text-bad" aria-hidden /> <span>{s.title}</span>
            </p>
          ))}
          {a.strengths.length === 0 && a.improvements.length === 0 && <p className="text-navy-500">Balanced results across categories.</p>}
        </div>
        <p className="text-xs leading-relaxed text-navy-500">{item.reason}</p>
        <Button variant="secondary" size="sm" className="mt-auto self-start" onClick={onDetails}>
          View full analysis
        </Button>
      </div>
    </motion.li>
  )
}

function Dashboard({ result, files, onReset }: { result: CompareResult; files: File[]; onReset: () => void }) {
  const [detail, setDetail] = useState<number | null>(null)
  const detailItem = result.ranking.find((r) => r.index === detail)
  const detailUrl = usePreviewUrl(detail !== null ? files[detail] : null)

  if (detailItem) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={() => setDetail(null)}>
          <ArrowLeft /> Back to comparison
        </Button>
        <ResultsView result={detailItem.analysis} previewUrl={detailUrl} />
      </div>
    )
  }

  const best = result.ranking[0]
  return (
    <div className="space-y-6" data-testid="compare-results">
      <Card className="relative overflow-hidden p-6 shadow-lift sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-56 rounded-full bg-gradient-brand opacity-15 blur-3xl" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-600">
              <Crown className="size-4" aria-hidden /> Best photo recommendation
            </p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
              Photo #{best.index + 1} leads with {best.analysis.overall_score.toFixed(1)}/10
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-navy-700" data-testid="compare-summary">
              {result.summary}
            </p>
          </div>
          <Button variant="secondary" onClick={onReset} className="shrink-0">
            <RotateCcw /> New comparison
          </Button>
        </div>
      </Card>

      <ol className="grid gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Ranked photos">
        {result.ranking.map((item) => (
          <RankCard key={item.index} item={item} file={files[item.index]} best={item.rank === 1} onDetails={() => setDetail(item.index)} />
        ))}
      </ol>

      {result.comparisons.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Scale className="size-5 text-brand-600" aria-hidden /> Why one photo ranks above another
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5">
              {result.comparisons.map((c) => (
                <li key={c} className="rounded-xl bg-canvas px-4 py-3 text-sm leading-relaxed text-navy-700">
                  {c}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-navy-500">
              Each photo is scored independently with the same engine. Rankings compare presentation-quality scores only; no face recognition or identity matching is used.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export function CompareView() {
  const [slots, setSlots] = useState<(File | null)[]>(Array(SLOTS).fill(null))
  const [submitted, setSubmitted] = useState<File[]>([])
  const { status, progress, scored, result, error, start, reset } = useCompareAnalysis()
  const files = slots.filter((f): f is File => f !== null)
  const running = status === 'running'

  const setSlot = useCallback((i: number, f: File | null) => setSlots((s) => s.map((x, j) => (j === i ? f : x))), [])

  const run = () => {
    setSubmitted(files)
    void start(files)
  }
  const startOver = () => {
    reset()
    setSlots(Array(SLOTS).fill(null))
    setSubmitted([])
  }

  if (status === 'success' && result) return <Dashboard result={result} files={submitted} onReset={startOver} />
  if (status === 'error') return <ErrorState error={error} onRetry={() => start(submitted)} onReset={reset} />

  const slotProgress = running ? mapProgressToSlots(slots, progress) : []

  return (
    <Card className="p-5 shadow-lift sm:p-8">
      <div className="mb-6 flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
          <GitCompareArrows className="size-5 text-brand-600" aria-hidden /> Compare up to three photos
        </h2>
        <p className="text-sm text-navy-500">Add 2–3 of your photos. Each is analyzed separately with the same scoring engine, then ranked from highest to lowest score.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {slots.map((f, i) => (
          <PhotoSlot key={i} index={i} file={f} onFile={(file) => setSlot(i, file)} onRemove={() => setSlot(i, null)} progress={slotProgress[i]} disabled={running} />
        ))}
      </div>
      <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
        <p className="text-sm text-navy-500" aria-live="polite">
          {running
            ? scored
              ? 'Ranking photos…'
              : `Analyzing ${files.length} photos in parallel. This usually takes 10–30 seconds.`
            : files.length < 2
              ? `Add ${2 - files.length} more photo${files.length === 1 ? '' : 's'} to compare.`
              : `${files.length} photos ready.`}
        </p>
        <Button size="lg" disabled={files.length < 2 || running} onClick={run} className="w-full sm:w-auto">
          <AnimatePresence mode="wait" initial={false}>
            {running ? (
              <motion.span key="r" className="inline-flex items-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <Loader2 className="size-5! animate-spin" /> Analyzing…
              </motion.span>
            ) : (
              <motion.span key="i" className="inline-flex items-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <GitCompareArrows className="size-5!" /> Compare photos
              </motion.span>
            )}
          </AnimatePresence>
        </Button>
      </div>
    </Card>
  )
}
