export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const ACCEPTED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const
export const ACCEPT_ATTR = [...ACCEPTED_TYPES, ...ACCEPTED_EXTENSIONS].join(',')

/** Client-side pre-check for fast feedback. The server re-validates the real content. */
export function validateFile(file: File): string | null {
  const name = file.name.toLowerCase()
  const extOk = ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))
  const typeOk = (ACCEPTED_TYPES as readonly string[]).includes(file.type)
  if (!extOk && !typeOk) return 'Unsupported file type. Please choose a JPG, PNG or WEBP image.'
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_FILE_BYTES) return `This file is ${formatBytes(file.size)}. The maximum size is 10 MB.`
  return null
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function fileTypeLabel(file: File): string {
  const ext = file.name.split('.').pop()?.toUpperCase()
  return ext === 'JPEG' ? 'JPG' : (ext ?? file.type.replace('image/', '').toUpperCase())
}
