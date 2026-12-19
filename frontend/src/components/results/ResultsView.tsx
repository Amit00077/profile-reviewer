import { motion } from 'framer-motion'
import { FileDown, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AnalysisResult } from '@/types/api'
import { CategoryBreakdown } from './CategoryBreakdown'
import { ScoreRing } from './ScoreRing'
import { FinalRecommendation, FlagList, ImprovementGuidance, WhyThisScore } from './Sections'
import { Transparency } from './Transparency'
import { VerdictBadge } from './VerdictBadge'

interface Props {
  result: AnalysisResult
  previewUrl: string | null
  onReset?: () => void
  resetLabel?: string
}

const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.08, duration: 0.45 } }),
}

export function ResultsView({ result, previewUrl, onReset, resetLabel = 'Analyze another photo' }: Props) {
  return (
    <div className="space-y-6 print:space-y-4" data-testid="results">
      {/* Print-only report heading */}
      <div className="hidden print:block">
        <p className="text-xl font-extrabold">DatePe PhotoScore: Photo Analysis Report</p>
        <p className="text-xs text-navy-500">
          {result.filename} · analyzed with {result.provider.name} ({result.provider.model}) · {new Date().toLocaleDateString()}
        </p>
      </div>
      {/* A. Top summary */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={0}>
        <Card className="overflow-hidden p-4 shadow-lift sm:p-6">
          <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-center lg:grid-cols-[300px_1fr]">
            <div className="relative overflow-hidden rounded-2xl bg-navy-950">
              {previewUrl ? (
                <img src={previewUrl} alt="Your analyzed photo" className="aspect-[4/5] w-full object-cover" />
              ) : (
                <div className="aspect-[4/5]" />
              )}
            </div>
            <div className="flex flex-col gap-5">
              <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
                <ScoreRing score={result.overall_score} />
                <div className="text-center sm:text-left">
                  <p className="text-xs font-semibold uppercase tracking-widest text-navy-500">Profile photo score</p>
                  <h1 className="mt-1 text-3xl font-extrabold tracking-tight">
                    <span data-testid="overall-score">{result.overall_score.toFixed(1)}</span>
                    <span className="text-navy-300">/10</span>
                  </h1>
                  <div className="mt-3">
                    <VerdictBadge code={result.verdict.code} label={result.verdict.label} />
                  </div>
                  <p className="mt-2 max-w-md text-sm text-navy-500">{result.verdict.reason}</p>
                </div>
              </div>
              <blockquote className="rounded-2xl bg-canvas p-4 text-sm leading-relaxed text-navy-700">
                <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-brand-600">AI summary</span>
                {result.summary}
              </blockquote>
              <FlagList flags={result.flags} />
              <div className="flex flex-wrap gap-2 print:hidden">
                {onReset && (
                  <Button variant="secondary" onClick={onReset}>
                    <RotateCcw /> {resetLabel}
                  </Button>
                )}
                {/* Uses the browser's print engine: "Save as PDF" produces the report from this exact result. */}
                <Button variant="ghost" onClick={() => window.print()}>
                  <FileDown /> Download PDF report
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* B. Score breakdown */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={1}>
        <CategoryBreakdown categories={result.categories} />
      </motion.div>

      {/* C. Why this score? */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={2}>
        <WhyThisScore strengths={result.strengths} improvements={result.improvements} />
      </motion.div>

      {/* D. Improvement guidance */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={3}>
        <ImprovementGuidance recommendations={result.recommendations} />
      </motion.div>

      {/* E. Final recommendation */}
      <motion.div variants={fadeUp} initial="hidden" animate="show" custom={4}>
        <FinalRecommendation final={result.final} />
      </motion.div>

      <div className="print:hidden">
        <Transparency result={result} />
      </div>
    </div>
  )
}
