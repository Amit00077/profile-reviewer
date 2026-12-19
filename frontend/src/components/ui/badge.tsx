import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { cn } from '@/lib/utils'

const badgeVariants = cva('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold [&_svg]:size-3.5', {
  variants: {
    variant: {
      default: 'bg-brand-50 text-brand-600 ring-1 ring-brand-500/15',
      good: 'bg-good-50 text-good ring-1 ring-good/15',
      warn: 'bg-warn-50 text-warn ring-1 ring-warn/15',
      bad: 'bg-bad-50 text-bad ring-1 ring-bad/15',
      outline: 'text-navy-500 ring-1 ring-line bg-surface',
    },
  },
  defaultVariants: { variant: 'default' },
})

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}
