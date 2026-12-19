import { useEffect, useState } from 'react'

/** Object URL for a local file preview; revoked automatically. Nothing is uploaded. */
export function usePreviewUrl(file: File | null): string | null {
  const [entry, setEntry] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!file) return
    // Object URLs are an external resource: create + revoke must live in an effect
    // (useMemo would leak or break under StrictMode's double-invoked effects).
    const url = URL.createObjectURL(file)
    // oxlint-disable-next-line react/set-state-in-effect
    setEntry({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])
  return entry && entry.file === file ? entry.url : null
}
