import { motion } from 'framer-motion'
import { Bot, Cpu, Info, Sparkles } from 'lucide-react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { CategoryScore } from '@/types/api'
import { cn, LEVEL_LABEL, TONE_BG, TONE_SOFT, toneForFraction } from '@/lib/utils'

const SOURCE = {
  ai: { icon: Bot, text: 'AI observation' },
  local: { icon: Cpu, text: 'Measured locally' },
  hybrid: { icon: Sparkles, text: 'AI + local checks' },
} as const

const SHORT: Record<string, string> = {
  face_visibility: 'Face',
  lighting: 'Lighting',
  sharpness: 'Sharp',
  composition: 'Framing',
  expression: 'Expression',
  background: 'Background',
  naturalness: 'Natural',
  dimensions: 'Size',
  safety: 'Safety',
}

function CategoryRow({ c, index }: { c: CategoryScore; index: number }) {
  const tone = toneForFraction(c.fraction)
  const Src = SOURCE[c.source]
  const unknown = c.observed_level === 'unknown'
  return (
    <li className="rounded-2xl border border-line/80 p-4 transition-colors hover:border-brand-500/30" data-testid={`category-${c.key}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h4 className="text-sm font-bold">{c.label}</h4>
          <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', TONE_SOFT[tone])}>
            {unknown ? 'Unknown' : LEVEL_LABEL[c.level]}
          </span>
        </div>
        <span className="text-sm font-bold tabular-nums">
          {c.points % 1 === 0 ? c.points : c.points.toFixed(1)}
          <span className="font-medium text-navy-300"> / {c.weight}</span>
        </span>
      </div>
      <div
        className="mt-2.5 h-2 overflow-hidden rounded-full bg-canvas ring-1 ring-line/60"
        role="progressbar"
        aria-valuenow={Math.round(c.fraction * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${c.label} score`}
      >
        <motion.div
          className={cn('h-full rounded-full', TONE_BG[tone])}
          initial={{ width: 0 }}
          whileInView={{ width: `${c.fraction * 100}%` }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: index * 0.05, ease: 'easeOut' }}
        />
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-navy-700">{c.evidence || c.explanation}</p>
      {c.evidence && <p className="mt-1 text-xs leading-relaxed text-navy-500">{c.explanation}</p>}
      {c.adjustments.length > 0 && (
        <ul className="mt-2 space-y-1">
          {c.adjustments.map((a) => (
            <li key={a} className="flex items-start gap-1.5 text-xs text-navy-500">
              <Info className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden /> {a}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-navy-300">
        <Src.icon className="size-3" aria-hidden /> {Src.text}
      </p>
    </li>
  )
}

export function CategoryBreakdown({ categories }: { categories: CategoryScore[] }) {
  const data = categories.map((c) => ({ name: SHORT[c.key] ?? c.label, value: Math.round(c.fraction * 100) }))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Score breakdown</CardTitle>
        <CardDescription>Nine weighted categories, 100 points total. Each bar shows the share of that category&apos;s points earned.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {categories.map((c, i) => (
            <CategoryRow key={c.key} c={c} index={i} />
          ))}
        </ul>
        <div className="order-first rounded-2xl bg-canvas p-3 lg:order-last lg:sticky lg:top-24 lg:self-start" aria-hidden>
          <p className="px-2 pt-1 text-xs font-semibold uppercase tracking-wider text-navy-500">Category profile (%)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data} outerRadius="64%">
                <PolarGrid stroke="#e6e1ee" />
                <PolarAngleAxis dataKey="name" tick={{ fill: '#5b6690', fontSize: 11, fontWeight: 600 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar dataKey="value" stroke="#7c3aed" strokeWidth={2} fill="url(#radarFill)" fillOpacity={0.35} isAnimationActive />
                <Tooltip formatter={(v) => [`${v}%`, 'Earned']} contentStyle={{ borderRadius: 12, border: '1px solid #ece8f2', fontSize: 12 }} />
                <defs>
                  <linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#7c3aed" />
                    <stop offset="100%" stopColor="#ec4899" />
                  </linearGradient>
                </defs>
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
