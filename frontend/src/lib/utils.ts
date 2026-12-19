import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const LEVEL_LABEL: Record<string, string> = {
  excellent: 'Excellent',
  good: 'Good',
  average: 'Average',
  poor: 'Poor',
  very_poor: 'Very poor',
  unknown: 'Unknown',
}

/** Colour tone for a 0–1 fraction or 0–10 score. Used consistently across the UI. */
export function toneForFraction(f: number): 'good' | 'warn' | 'bad' {
  if (f >= 0.8) return 'good'
  if (f >= 0.6) return 'warn'
  return 'bad'
}

export const TONE_TEXT = { good: 'text-good', warn: 'text-warn', bad: 'text-bad' } as const
export const TONE_BG = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' } as const
export const TONE_SOFT = { good: 'bg-good-50 text-good', warn: 'bg-warn-50 text-warn', bad: 'bg-bad-50 text-bad' } as const
