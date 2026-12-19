import { motion } from 'framer-motion'
import { Gauge, Lightbulb, ScanSearch, ShieldCheck, Upload, Wand2 } from 'lucide-react'

const BENEFITS = [
  { icon: Gauge, title: 'Get Your Score', text: 'A transparent score out of 10, built from nine photo-quality categories.' },
  { icon: ScanSearch, title: 'Understand What Works', text: 'See the specific strengths and weaknesses the analysis found in your photo.' },
  { icon: Wand2, title: 'Improve Your Photo', text: 'Get prioritized, practical tips like better light, framing and background.' },
]

export function BenefitCards() {
  return (
    <section aria-label="Benefits" className="grid gap-4 sm:grid-cols-3">
      {BENEFITS.map((b, i) => (
        <motion.div
          key={b.title}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.08 }}
          className="group rounded-2xl border border-line bg-surface p-5 shadow-soft transition-shadow hover:shadow-lift"
        >
          <span className="mb-3 grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-gradient-brand group-hover:text-white">
            <b.icon className="size-5" aria-hidden />
          </span>
          <h3 className="font-bold text-navy-900">{b.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-navy-500">{b.text}</p>
        </motion.div>
      ))}
    </section>
  )
}

const STEPS = [
  { icon: Upload, title: 'Upload a photo', text: 'Drop in a JPG, PNG or WEBP up to 10 MB. It is checked for validity, size and sharpness.' },
  { icon: ScanSearch, title: 'AI observes, rules score', text: 'A vision model describes lighting, framing, background and more. A transparent rule engine turns those observations into points.' },
  { icon: Lightbulb, title: 'Act on the feedback', text: 'Review the breakdown, see why each score was given and follow the prioritized tips for a better retake.' },
]

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24">
      <div className="mb-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-600">How it works</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight">Three steps to a stronger first photo</h2>
      </div>
      <ol className="relative grid gap-6 md:grid-cols-3">
        <div aria-hidden className="absolute left-[16%] right-[16%] top-7 hidden h-px bg-gradient-to-r from-brand-500/0 via-brand-500/40 to-rose-500/0 md:block" />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex flex-col items-center text-center">
            <span className="relative grid size-14 place-items-center rounded-2xl border border-line bg-surface text-brand-600 shadow-soft">
              <s.icon className="size-6" aria-hidden />
              <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-gradient-brand text-xs font-bold text-white">
                {i + 1}
              </span>
            </span>
            <h3 className="mt-4 font-bold">{s.title}</h3>
            <p className="mt-1 max-w-xs text-sm leading-relaxed text-navy-500">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function About() {
  return (
    <section id="about" className="scroll-mt-24 rounded-[var(--radius-card)] border border-line bg-surface p-8 shadow-soft sm:p-10">
      <div className="grid gap-8 md:grid-cols-[1fr_1.3fr] md:items-center">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-600">About PhotoScore</p>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight">Feedback on the photo, never on the person</h2>
        </div>
        <ul className="grid gap-3 text-sm leading-relaxed text-navy-700">
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
            We assess presentation quality: light, focus, framing, background and visibility. We never rate attractiveness, infer age, gender or ethnicity, or recognise anyone.
          </li>
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
            The AI only provides observations. The score comes from a documented, deterministic rule engine you can inspect on every result.
          </li>
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
            Photos are processed in memory and never stored. Location metadata is stripped before the AI sees the image.
          </li>
        </ul>
      </div>
    </section>
  )
}
