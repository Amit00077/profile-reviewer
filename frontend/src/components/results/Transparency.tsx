import { ChevronDown, FileSearch } from 'lucide-react'
import type { AnalysisResult } from '@/types/api'
import { formatBytes } from '@/lib/validation'

/** "Show your work" panel: raw AI observations and local measurements behind the score. */
export function Transparency({ result }: { result: AnalysisResult }) {
  const m = result.image
  const rows: [string, string][] = [
    ['Dimensions', `${m.width} × ${m.height}px (${m.megapixels} MP)`],
    ['Aspect ratio', m.aspect_ratio.toFixed(2)],
    ['Format / size', `${m.format} · ${formatBytes(m.file_size_bytes)}`],
    ['Sharpness index (Laplacian variance)', m.blur_variance.toFixed(0)],
    ['Mean brightness (0–255)', m.brightness.toFixed(0)],
    ['Contrast (std. dev.)', m.contrast.toFixed(0)],
    ['Total points', `${result.total_points} / ${result.max_points}`],
    ['Vision model', `${result.provider.name} · ${result.provider.model}`],
    ['Processing time', `${(result.processing_ms / 1000).toFixed(1)}s`],
  ]
  return (
    <details className="group rounded-[var(--radius-card)] border border-line bg-surface shadow-soft">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-6 sm:px-7">
        <span className="flex items-center gap-2.5">
          <FileSearch className="size-5 text-brand-600" aria-hidden />
          <span>
            <span className="block font-bold">How this score was calculated</span>
            <span className="block text-sm text-navy-500">Local measurements, rule adjustments and the raw AI observations</span>
          </span>
        </span>
        <ChevronDown className="size-5 text-navy-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="grid gap-6 border-t border-line p-6 sm:px-7 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-bold">Measurements</p>
          <dl className="divide-y divide-line rounded-xl border border-line text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-navy-500">{k}</dt>
                <dd className="text-right font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-navy-500">
            Score = sum of category points ÷ 10. Levels map to fixed shares of each weight: Excellent 100%, Good 80%, Average 60%, Poor 30%, Very poor 0%.
            The AI never produces the score.
          </p>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-sm font-bold">Raw AI observations (validated JSON)</p>
          <pre className="max-h-80 overflow-auto rounded-xl bg-navy-950 p-4 text-xs leading-relaxed text-brand-100">
            {JSON.stringify(result.observations, null, 2)}
          </pre>
        </div>
      </div>
    </details>
  )
}
