import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ImagePlus, Lock, RefreshCw, ScanFace, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ACCEPT_ATTR, fileTypeLabel, formatBytes } from '@/lib/validation'
import { cn } from '@/lib/utils'
import { useFileDrop } from './useFileDrop'

interface UploadCardProps {
  file: File | null
  previewUrl: string | null
  onFile: (file: File) => void
  onClear: () => void
  onAnalyze: () => void
  busy?: boolean
}

export function UploadCard({ file, previewUrl, onFile, onClear, onAnalyze, busy }: UploadCardProps) {
  const drop = useFileDrop(onFile)

  return (
    <Card className="relative overflow-hidden p-3 shadow-lift sm:p-4">
      <input {...drop.inputProps} accept={ACCEPT_ATTR} aria-label="Choose a photo to analyze" data-testid="file-input" />
      <AnimatePresence mode="wait" initial={false}>
        {!file || !previewUrl ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            {...drop.zoneProps}
            aria-label="Upload a photo: drag and drop or press Enter to browse"
            className={cn(
              'flex aspect-[4/5] max-h-[460px] w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 text-center transition-colors sm:aspect-auto sm:h-[420px]',
              drop.dragging ? 'border-brand-500 bg-brand-50' : 'border-line bg-canvas hover:border-brand-500/50 hover:bg-brand-50/50',
            )}
          >
            <motion.span
              animate={drop.dragging ? { scale: 1.08 } : { scale: 1 }}
              className="mb-5 grid size-16 place-items-center rounded-2xl bg-gradient-brand text-white shadow-lift"
            >
              <ImagePlus className="size-7" aria-hidden />
            </motion.span>
            <p className="text-lg font-bold">{drop.dragging ? 'Drop your photo here' : 'Drag & drop your photo'}</p>
            <p className="mt-1 text-sm text-navy-500">
              or <span className="font-semibold text-brand-600 underline-offset-2 hover:underline">click to browse</span>
            </p>
            <p className="mt-5 text-xs font-medium text-navy-300">JPG, JPEG, PNG or WEBP · up to 10 MB</p>
          </motion.div>
        ) : (
          <motion.div key="preview" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="relative overflow-hidden rounded-2xl bg-navy-950">
              <img src={previewUrl} alt="Preview of the selected photo" className="mx-auto max-h-[420px] w-full object-contain" />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" title={file.name}>
                  {file.name}
                </p>
                <p className="text-xs text-navy-500" data-testid="file-meta">
                  {fileTypeLabel(file)} · {formatBytes(file.size)}
                </p>
              </div>
              <div className="flex gap-1.5">
                <Button variant="ghost" size="sm" onClick={drop.browse} disabled={busy}>
                  <RefreshCw /> Change
                </Button>
                <Button variant="destructive" size="sm" onClick={onClear} disabled={busy} aria-label="Remove photo">
                  <Trash2 /> Remove
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {drop.error && (
        <p role="alert" className="mt-3 flex items-center gap-2 rounded-xl bg-bad-50 px-3 py-2 text-sm font-medium text-bad">
          <AlertCircle className="size-4 shrink-0" aria-hidden /> {drop.error}
        </p>
      )}

      <Button size="lg" className="mt-4 w-full" disabled={!file || busy} onClick={onAnalyze}>
        <ScanFace className="size-5!" /> Analyze Photo
      </Button>
      <p className="mt-3 flex items-start gap-2 px-1 text-xs leading-relaxed text-navy-500">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden />
        Your photo is analyzed in memory and never stored. Location data (EXIF) is stripped before a resized copy is sent to our AI vision provider. We
        don&apos;t identify people or judge appearance.
      </p>
    </Card>
  )
}
