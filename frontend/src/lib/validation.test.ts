import { describe, expect, it } from 'vitest'
import { imageFile } from '@/test/fixtures'
import { fileTypeLabel, formatBytes, MAX_FILE_BYTES, validateFile } from './validation'

describe('validateFile', () => {
  it.each([
    ['a.jpg', 'image/jpeg'],
    ['a.jpeg', 'image/jpeg'],
    ['a.png', 'image/png'],
    ['a.webp', 'image/webp'],
  ])('accepts %s', (name, type) => {
    expect(validateFile(imageFile(name, type))).toBeNull()
  })

  it('rejects unsupported types', () => {
    expect(validateFile(imageFile('a.gif', 'image/gif'))).toMatch(/Unsupported file type/)
    expect(validateFile(imageFile('notes.pdf', 'application/pdf'))).toMatch(/Unsupported/)
  })

  it('rejects files over 10 MB', () => {
    const big = imageFile('big.jpg', 'image/jpeg', MAX_FILE_BYTES + 1)
    expect(validateFile(big)).toMatch(/maximum size is 10 MB/)
  })

  it('rejects empty files', () => {
    expect(validateFile(imageFile('e.jpg', 'image/jpeg', 0))).toMatch(/empty/)
  })
})

describe('formatting', () => {
  it('formats bytes and type labels', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(3.5 * 1024 * 1024)).toBe('3.5 MB')
    expect(fileTypeLabel(imageFile('x.jpeg'))).toBe('JPG')
    expect(fileTypeLabel(imageFile('x.webp', 'image/webp'))).toBe('WEBP')
  })
})
