import { Scale } from 'lucide-react'
import { Logo } from './Header'

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <Logo />
        <p className="flex max-w-xl items-start gap-2.5 text-sm text-navy-500">
          <Scale className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
          <span>
            <strong className="font-semibold text-navy-700">PhotoScore evaluates photo quality and presentation, not your appearance, identity or personal worth.</strong>{' '}
            Scores are guidance, not a prediction of dating success.
          </span>
        </p>
      </div>
    </footer>
  )
}
