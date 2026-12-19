import { motion } from 'framer-motion'
import { RotateCcw, ServerCrash, Settings2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { describeError } from '@/lib/api'

interface Props {
  error: unknown
  onRetry?: () => void
  onReset: () => void
}

export function ErrorState({ error, onRetry, onReset }: Props) {
  const e = describeError(error)
  const Icon = e.code === 'BACKEND_UNAVAILABLE' ? ServerCrash : e.code === 'MISSING_API_KEY' ? Settings2 : TriangleAlert
  const retryable = !['INVALID_FILE_TYPE', 'FILE_TOO_LARGE', 'CORRUPT_IMAGE', 'IMAGE_TOO_SMALL', 'CONTENT_BLOCKED'].includes(e.code)
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="mx-auto max-w-xl p-8 text-center shadow-lift" role="alert">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-bad-50 text-bad">
          <Icon className="size-7" aria-hidden />
        </span>
        <h2 className="text-xl font-extrabold tracking-tight">{e.title}</h2>
        <p className="mt-2 text-sm text-navy-700">{e.message}</p>
        {e.hint && <p className="mt-1 text-sm text-navy-500">{e.hint}</p>}
        <p className="mt-3 text-[11px] font-medium uppercase tracking-wider text-navy-300">Error code: {e.code}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {onRetry && retryable && (
            <Button onClick={onRetry}>
              <RotateCcw /> Try again
            </Button>
          )}
          <Button variant="secondary" onClick={onReset}>
            Choose a different photo
          </Button>
        </div>
      </Card>
    </motion.div>
  )
}
