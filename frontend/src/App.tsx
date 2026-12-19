import { AnimatePresence, motion } from 'framer-motion'
import { lazy, Suspense, useEffect, useState } from 'react'
import { AnalysisProgress } from '@/components/analysis/AnalysisProgress'
import { ErrorState } from '@/components/ErrorState'
import { About, BenefitCards, HowItWorks } from '@/components/landing/LandingSections'
import { Footer } from '@/components/layout/Footer'
import { Header, type Mode } from '@/components/layout/Header'
import { UploadCard } from '@/components/upload/UploadCard'
import { useSingleAnalysis } from '@/hooks/useAnalysis'
import { usePreviewUrl } from '@/hooks/usePreviewUrl'

// Charts and results code load on demand, keeping the landing page light.
const ResultsView = lazy(() => import('@/components/results/ResultsView').then((m) => ({ default: m.ResultsView })))
const CompareView = lazy(() => import('@/components/compare/CompareView').then((m) => ({ default: m.CompareView })))

function ViewFallback() {
  return <div className="mx-auto h-64 max-w-3xl animate-pulse rounded-[var(--radius-card)] bg-surface shadow-soft" aria-label="Loading" />
}

function Hero({ compact }: { compact?: boolean }) {
  return (
    <div className={compact ? 'mb-8 text-center' : ''}>
      <h1 className={compact ? 'text-3xl font-extrabold tracking-tight sm:text-4xl' : 'text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]'}>
        {compact ? (
          <>
            Which photo should <span className="text-gradient">lead your profile?</span>
          </>
        ) : (
          <>
            Your Profile Photo Deserves a <span className="text-gradient">Better First Impression.</span>
          </>
        )}
      </h1>
      <p className={compact ? 'mx-auto mt-3 max-w-xl text-navy-500' : 'mt-5 max-w-lg text-lg leading-relaxed text-navy-500'}>
        {compact
          ? 'Upload up to three photos and get an explainable ranking based on presentation quality.'
          : 'Get actionable feedback on your dating profile photo with AI-powered photo analysis.'}
      </p>
    </div>
  )
}

function SingleFlow() {
  const [file, setFile] = useState<File | null>(null)
  const previewUrl = usePreviewUrl(file)
  const { status, milestones, result, error, start, reset } = useSingleAnalysis()

  useEffect(() => {
    if (status !== 'idle') window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [status])

  const startOver = () => {
    reset()
    setFile(null)
  }

  if (status === 'running') return <AnalysisProgress milestones={milestones} previewUrl={previewUrl} />
  if (status === 'success' && result)
    return (
      <Suspense fallback={<ViewFallback />}>
        <ResultsView result={result} previewUrl={previewUrl} onReset={startOver} />
      </Suspense>
    )
  if (status === 'error') return <ErrorState error={error} onRetry={file ? () => start(file) : undefined} onReset={startOver} />

  return (
    <div className="space-y-20">
      {/* Mobile order: headline -> upload -> benefits. Desktop: text left, upload card right. */}
      <section className="grid gap-8 lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-14">
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <Hero />
        </div>
        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <UploadCard file={file} previewUrl={previewUrl} onFile={setFile} onClear={() => setFile(null)} onAnalyze={() => file && start(file)} />
        </div>
        <div className="lg:col-start-1 lg:row-start-2">
          <BenefitCards />
        </div>
      </section>
      <HowItWorks />
      <About />
    </div>
  )
}

export default function App() {
  const [mode, setMode] = useState<Mode>('single')

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-[radial-gradient(60%_50%_at_80%_0%,rgb(236_72_153/0.10),transparent),radial-gradient(50%_50%_at_10%_10%,rgb(124_58_237/0.10),transparent)]" />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      <Header mode={mode} onModeChange={setMode} />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14">
        <AnimatePresence mode="wait">
          <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            {mode === 'single' ? (
              <SingleFlow />
            ) : (
              <>
                <Hero compact />
                <Suspense fallback={<ViewFallback />}>
                  <CompareView />
                </Suspense>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  )
}
