import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import type { VerdictCode } from '@/types/api'
import { cn } from '@/lib/utils'

const STYLE: Record<VerdictCode, { icon: typeof CircleCheck; cls: string }> = {
  recommended: { icon: CircleCheck, cls: 'bg-good-50 text-good ring-good/20' },
  recommended_with_improvements: { icon: CircleAlert, cls: 'bg-warn-50 text-warn ring-warn/20' },
  not_recommended: { icon: CircleX, cls: 'bg-bad-50 text-bad ring-bad/20' },
}

export function VerdictBadge({ code, label, size = 'md' }: { code: VerdictCode; label: string; size?: 'sm' | 'md' }) {
  const { icon: Icon, cls } = STYLE[code]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-bold ring-1',
        size === 'md' ? 'px-3.5 py-1.5 text-sm' : 'px-2.5 py-1 text-xs',
        cls,
      )}
      data-testid="verdict"
    >
      <Icon className={size === 'md' ? 'size-4' : 'size-3.5'} aria-hidden />
      {label}
    </span>
  )
}
