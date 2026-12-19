import { AlertCircle, Check, ImagePlus, Loader2, RefreshCw, X } from 'lucide-react'
import { useFileDrop } from '@/components/upload/useFileDrop'
import type { PhotoProgress } from '@/hooks/useAnalysis'
import { usePreviewUrl } from '@/hooks/usePreviewUrl'
import { ACCEPT_ATTR, fileTypeLabel, formatBytes } from '@/lib/validation'
import { cn } from '@/lib/utils'

interface Props {
  index: number
  file: File | null
  onFile: (file: File) => void
  onRemove: () => void
  progress?: PhotoProgress
  disabled?: boolean
}

const PROGRESS_LABEL: Record<PhotoProgress, string> = {
  checking: 'Checking image…',
  checked: 'Image checked',
  analyzing: 'AI analyzing…',
  done: 'Analysis complete',
}

export function PhotoSlot({ index, file, onFile, onRemove, progress, disabled }: Props) {
  const drop = useFileDrop(onFile)
  const url = usePreviewUrl(file)
  const label = `Photo ${index + 1}`

  return (
    <div className="flex flex-col">
      <input {...drop.inputProps} accept={ACCEPT_ATTR} aria-label={`Choose ${label}`} data-testid={`slot-input-${index}`} />
      {file && url ? (
        <div className="group relative overflow-hidden rounded-2xl bg-navy-950 shadow-soft">
          <img src={url} alt={`${label} preview`} className="aspect-[4/5] w-full object-cover" />
          <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold text-navy-900 backdrop-blur">{label}</span>
          {progress ? (
            <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-xl bg-white/95 px-3 py-2 text-xs font-semibold backdrop-blur" aria-live="polite">
              {progress === 'done' ? <Check className="size-4 text-good" aria-hidden /> : <Loader2 className="size-4 animate-spin text-brand-600" aria-hidden />}
              {PROGRESS_LABEL[progress]}
            </div>
          ) : (
            <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 rounded-xl bg-white/95 px-3 py-2 backdrop-blur">
              <span className="min-w-0 truncate text-xs font-semibold" title={file.name}>
                {fileTypeLabel(file)} · {formatBytes(file.size)}
              </span>
              <span className="flex gap-1">
                <button onClick={drop.browse} disabled={disabled} className="grid size-7 cursor-pointer place-items-center rounded-full text-navy-700 hover:bg-brand-50 hover:text-brand-600" aria-label={`Replace ${label}`}>
                  <RefreshCw className="size-3.5" />
                </button>
                <button onClick={onRemove} disabled={disabled} className="grid size-7 cursor-pointer place-items-center rounded-full text-navy-700 hover:bg-bad-50 hover:text-bad" aria-label={`Remove ${label}`}>
                  <X className="size-4" />
                </button>
              </span>
            </div>
          )}
        </div>
      ) : (
        <div
          {...drop.zoneProps}
          aria-label={`Add ${label}: drag and drop or press Enter to browse`}
          aria-disabled={disabled}
          className={cn(
            'flex aspect-[4/5] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition-colors',
            drop.dragging ? 'border-brand-500 bg-brand-50' : 'border-line bg-surface hover:border-brand-500/50 hover:bg-brand-50/40',
          )}
        >
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <ImagePlus className="size-6" aria-hidden />
          </span>
          <p className="text-sm font-bold">{label}</p>
          <p className="mt-1 text-xs text-navy-500">Drop or click to add</p>
        </div>
      )}
      {drop.error && (
        <p role="alert" className="mt-2 flex items-start gap-1.5 text-xs font-medium text-bad">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden /> {drop.error}
        </p>
      )}
    </div>
  )
}
