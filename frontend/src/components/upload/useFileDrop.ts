import { useCallback, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { validateFile } from '@/lib/validation'

/** Shared drag-and-drop + click-to-browse behaviour with client-side validation. */
export function useFileDrop(onFile: (file: File) => void) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const accept = useCallback(
    (file: File | undefined) => {
      if (!file) return
      const problem = validateFile(file)
      setError(problem)
      if (!problem) onFile(file)
    },
    [onFile],
  )

  const browse = useCallback(() => inputRef.current?.click(), [])

  return {
    inputRef,
    dragging,
    error,
    setError,
    browse,
    inputProps: {
      ref: inputRef,
      type: 'file' as const,
      className: 'sr-only',
      tabIndex: -1,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        accept(e.target.files?.[0])
        e.target.value = '' // allow re-selecting the same file
      },
    },
    zoneProps: {
      role: 'button' as const,
      tabIndex: 0,
      onClick: browse,
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          browse()
        }
      },
      onDragOver: (e: DragEvent) => {
        e.preventDefault()
        setDragging(true)
      },
      onDragLeave: () => setDragging(false),
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        setDragging(false)
        accept(e.dataTransfer.files?.[0])
      },
    },
  }
}
