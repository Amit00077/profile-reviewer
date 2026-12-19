import { Images, Sparkles } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type Mode = 'single' | 'compare'

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-brand shadow-lift" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5 fill-white">
          <path d="M12 20.5s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 10-7.5 10z" />
        </svg>
      </span>
      <span className="flex items-baseline gap-1.5 leading-none">
        <span className="text-lg font-extrabold tracking-tight text-navy-900">DatePe</span>
        <span className="text-lg font-semibold tracking-tight text-gradient">PhotoScore</span>
      </span>
    </span>
  )
}

interface HeaderProps {
  mode: Mode
  onModeChange: (m: Mode) => void
}

export function Header({ mode, onModeChange }: HeaderProps) {
  return (
    <header className="print:hidden sticky top-0 z-30 border-b border-line/70 bg-canvas/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button onClick={() => onModeChange('single')} className="cursor-pointer rounded-lg" aria-label="DatePe PhotoScore home">
            <Logo />
          </button>
          <Badge className="hidden sm:inline-flex">
            <Sparkles /> AI Photo Analysis
          </Badge>
        </div>
        <nav aria-label="Main" className="flex items-center gap-1">
          <a href="#how-it-works" className="hidden rounded-full px-3 py-2 text-sm font-medium text-navy-700 hover:text-brand-600 md:block">
            How it works
          </a>
          <a href="#about" className="hidden rounded-full px-3 py-2 text-sm font-medium text-navy-700 hover:text-brand-600 md:block">
            About
          </a>
          <Button
            variant={mode === 'compare' ? 'default' : 'secondary'}
            size="sm"
            onClick={() => onModeChange(mode === 'compare' ? 'single' : 'compare')}
            aria-pressed={mode === 'compare'}
            aria-label={mode === 'compare' ? 'Switch to single photo analysis' : 'Compare 3 photos'}
            className={cn('ml-1')}
          >
            <Images />
            <span className="sm:hidden">{mode === 'compare' ? 'Single' : 'Compare'}</span>
            <span className="hidden sm:inline">{mode === 'compare' ? 'Single photo' : 'Compare 3 photos'}</span>
          </Button>
        </nav>
      </div>
    </header>
  )
}
