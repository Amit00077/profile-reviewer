import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useEffect, useId } from 'react'
import { cn, toneForFraction } from '@/lib/utils'

const TONE_STOPS = {
  good: ['#10b981', '#059669'],
  warn: ['#f59e0b', '#ec4899'],
  bad: ['#fb7185', '#e11d48'],
} as const

interface Props {
  score: number // 0..10
  size?: number
  stroke?: number
  className?: string
  label?: boolean
}

export function ScoreRing({ score, size = 168, stroke = 12, className, label = true }: Props) {
  const id = useId()
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const tone = toneForFraction(score / 10)
  const value = useMotionValue(0)
  const display = useTransform(value, (v) => v.toFixed(1))

  useEffect(() => {
    const controls = animate(value, score, { duration: 1.1, ease: 'easeOut' })
    return () => controls.stop()
  }, [score, value])

  return (
    <div className={cn('relative inline-grid place-items-center', className)} style={{ width: size, height: size }} role="img" aria-label={`Overall score ${score.toFixed(1)} out of 10`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={TONE_STOPS[tone][0]} />
            <stop offset="100%" stopColor={TONE_STOPS[tone][1]} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efe9f7" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - score / 10) }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
        />
      </svg>
      {label && (
        <div className="absolute inset-0 grid place-items-center text-center" aria-hidden>
          <div>
            <motion.span className="block font-extrabold tabular-nums leading-none tracking-tight" style={{ fontSize: size * 0.28 }}>
              {display}
            </motion.span>
            <span className="text-xs font-semibold text-navy-500" style={{ fontSize: Math.max(11, size * 0.075) }}>
              out of 10
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
