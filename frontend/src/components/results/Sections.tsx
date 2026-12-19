import { ArrowRight, CircleCheckBig, Flag as FlagIcon, Info, ListChecks, OctagonAlert, Target, TrendingUp, TriangleAlert } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { FinalRecommendation as Final, Flag, Insight, Recommendation } from '@/types/api'
import { cn } from '@/lib/utils'

// --- Flags ---------------------------------------------------------------------

const FLAG_STYLE = {
  critical: { icon: OctagonAlert, cls: 'border-bad/25 bg-bad-50 text-bad' },
  warning: { icon: TriangleAlert, cls: 'border-warn/25 bg-warn-50 text-warn' },
  info: { icon: Info, cls: 'border-brand-500/20 bg-brand-50 text-brand-600' },
} as const

export function FlagList({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null
  const order = { critical: 0, warning: 1, info: 2 }
  return (
    <ul className="space-y-2" aria-label="Notices">
      {[...flags]
        .sort((a, b) => order[a.severity] - order[b.severity])
        .map((f) => {
          const S = FLAG_STYLE[f.severity]
          return (
            <li key={f.code} role={f.severity === 'critical' ? 'alert' : undefined} className={cn('flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm', S.cls)}>
              <S.icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="text-navy-900">{f.message}</span>
            </li>
          )
        })}
    </ul>
  )
}

// --- Why this score? --------------------------------------------------------------

function InsightColumn({ title, items, tone, empty }: { title: string; items: Insight[]; tone: 'good' | 'bad'; empty: string }) {
  const Icon = tone === 'good' ? CircleCheckBig : FlagIcon
  return (
    <div className={cn('rounded-2xl p-5', tone === 'good' ? 'bg-good-50/60' : 'bg-bad-50/60')}>
      <h4 className={cn('mb-3 flex items-center gap-2 font-bold', tone === 'good' ? 'text-good' : 'text-bad')}>
        <Icon className="size-5" aria-hidden /> {title}
      </h4>
      {items.length === 0 ? (
        <p className="text-sm text-navy-500">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {items.map((i) => (
            <li key={i.category} className="rounded-xl bg-surface p-3.5 shadow-soft">
              <p className="text-sm font-bold">{i.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-navy-700">{i.detail}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function WhyThisScore({ strengths, improvements }: { strengths: Insight[]; improvements: Insight[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Why this score?</CardTitle>
        <CardDescription>Specific observations from your photo, and why they matter for presentation.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <InsightColumn title="Strengths" items={strengths} tone="good" empty="No category reached a 'good' level yet. The guidance below shows where to start." />
        <InsightColumn title="Areas to improve" items={improvements} tone="bad" empty="No major weaknesses found. Nice work!" />
      </CardContent>
    </Card>
  )
}

// --- Improvement guidance ------------------------------------------------------

export function ImprovementGuidance({ recommendations }: { recommendations: Recommendation[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="size-5 text-brand-600" aria-hidden /> Improvement guidance
        </CardTitle>
        <CardDescription>Prioritized by how many points each change could recover, based on this photo&apos;s analysis.</CardDescription>
      </CardHeader>
      <CardContent>
        {recommendations.length === 0 ? (
          <p className="text-sm text-navy-500">This photo is already strong in every category. No changes needed.</p>
        ) : (
          <ol className="grid gap-3 md:grid-cols-2">
            {recommendations.map((r) => (
              <li key={`${r.priority}-${r.category}`} className="flex gap-3.5 rounded-2xl border border-line p-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-white">{r.priority}</span>
                <div>
                  <p className="text-sm font-semibold leading-relaxed">{r.action}</p>
                  <p className="mt-1 text-xs leading-relaxed text-navy-500">{r.reason}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}

// --- Final recommendation ------------------------------------------------------

export function FinalRecommendation({ final }: { final: Final }) {
  const pct = (v: number) => `${(v / 10) * 100}%`
  const unchanged = final.target_high <= final.current_score
  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-gradient-brand opacity-10 blur-3xl" />
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="size-5 text-brand-600" aria-hidden /> Final recommendation
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-center">
        <div>
          <div className="flex items-end gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-navy-500">Current</p>
              <p className="text-3xl font-extrabold tabular-nums">{final.current_score.toFixed(1)}</p>
            </div>
            {!unchanged && (
              <>
                <ArrowRight className="mb-2 size-5 text-navy-300" aria-hidden />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-navy-500">Realistic target</p>
                  <p className="text-3xl font-extrabold tabular-nums text-gradient" data-testid="target-range">
                    {final.target_low.toFixed(1)}–{final.target_high.toFixed(1)}
                  </p>
                </div>
              </>
            )}
          </div>
          <div className="relative mt-5 h-3 rounded-full bg-canvas ring-1 ring-line" aria-hidden>
            <div className="absolute inset-y-0 left-0 rounded-full bg-navy-700/80" style={{ width: pct(final.current_score) }} />
            {!unchanged && (
              <div
                className="absolute inset-y-0 rounded-full bg-gradient-brand opacity-60"
                style={{ left: pct(final.target_low), width: `calc(${pct(final.target_high)} - ${pct(final.target_low)})`, minWidth: 6 }}
              />
            )}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] font-medium text-navy-300" aria-hidden>
            <span>0</span>
            <span>6.0</span>
            <span>8.0</span>
            <span>10</span>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-navy-500">{final.note}</p>
        </div>
        <div className="rounded-2xl bg-canvas p-5">
          <p className="mb-3 flex items-center gap-2 text-sm font-bold">
            <TrendingUp className="size-4 text-brand-600" aria-hidden /> Main improvement priorities
          </p>
          {final.priorities.length ? (
            <ol className="space-y-2">
              {final.priorities.map((p, i) => (
                <li key={p} className="flex items-center gap-2.5 text-sm">
                  <span className="grid size-6 place-items-center rounded-full bg-surface text-xs font-bold text-brand-600 shadow-soft">{i + 1}</span>
                  {p}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-navy-500">Nothing to prioritize. Keep this photo as your lead.</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
