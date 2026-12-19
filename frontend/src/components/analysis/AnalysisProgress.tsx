import { motion } from 'framer-motion'
import { Check, Loader2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import type { Milestones } from '@/hooks/useAnalysis'
import { percentFrom, stagesFrom } from '@/lib/stages'
import { useElapsed } from '@/hooks/useElapsed'
import { cn } from '@/lib/utils'

interface Props {
  milestones: Milestones
  previewUrl: string | null
}

export function AnalysisProgress({ milestones, previewUrl }: Props) {
  const stages = stagesFrom(milestones)
  const percent = percentFrom(milestones)
  const elapsed = useElapsed(true)
  const waitingOnAi = milestones.aiStarted && !milestones.observed

  return (
    <Card className="mx-auto max-w-3xl overflow-hidden p-6 shadow-lift sm:p-8" aria-busy="true">
      <div className="grid gap-8 sm:grid-cols-[200px_1fr] sm:items-center">
        <div className="relative mx-auto aspect-[4/5] w-44 overflow-hidden rounded-2xl bg-navy-950 sm:w-full">
          {previewUrl && <img src={previewUrl} alt="Photo being analyzed" className="size-full object-cover opacity-90" />}
          <motion.div
            aria-hidden
            className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-brand-500/40 to-transparent"
            animate={{ top: ['-20%', '100%'] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div aria-hidden className="absolute inset-3 rounded-xl border border-white/30" />
        </div>

        <div>
          <h2 className="text-xl font-extrabold tracking-tight">Analyzing your photo…</h2>
          <p className="mt-1 text-sm text-navy-500" aria-live="polite">
            {waitingOnAi
              ? `The AI is reviewing lighting, framing and background together (${elapsed}s). This usually takes 5–20 seconds.`
              : `Elapsed ${elapsed}s`}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <Progress value={percent} aria-label="Analysis progress" className={cn(waitingOnAi && 'animate-pulse')} />
            <span className="w-10 text-right text-xs font-semibold tabular-nums text-navy-500">{percent}%</span>
          </div>

          <ol className="mt-6 space-y-2.5" aria-label="Analysis stages">
            {stages.map((s, i) => (
              <motion.li
                key={s.label}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
                className="flex items-center gap-3"
                data-state={s.state}
              >
                <span
                  className={cn(
                    'grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors',
                    s.state === 'done' && 'bg-good text-white',
                    s.state === 'active' && 'bg-brand-50 text-brand-600 ring-2 ring-brand-500/30',
                    s.state === 'pending' && 'bg-canvas text-navy-300 ring-1 ring-line',
                  )}
                >
                  {s.state === 'done' ? <Check className="size-4" aria-hidden /> : s.state === 'active' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={cn('block text-sm font-semibold', s.state === 'pending' && 'text-navy-300')}>{s.label}</span>
                  <span className="block truncate text-xs text-navy-500">{s.detail}</span>
                </span>
                <span className="sr-only">{s.state === 'done' ? 'complete' : s.state === 'active' ? 'in progress' : 'waiting'}</span>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </Card>
  )
}
