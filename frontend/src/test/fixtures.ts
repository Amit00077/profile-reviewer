import type { AnalysisResult, CategoryScore, CompareResult } from '@/types/api'

const cat = (key: string, label: string, weight: number, level: CategoryScore['level'], fraction: number, evidence: string): CategoryScore => ({
  key,
  label,
  weight,
  observed_level: level,
  level,
  fraction,
  points: weight * fraction,
  explanation: `Rated ${level}, earning ${weight * fraction} of ${weight} points.`,
  evidence,
  adjustments: [],
  source: key === 'dimensions' ? 'local' : 'ai',
})

export function makeResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    filename: 'me.jpg',
    overall_score: 7.4,
    total_points: 74,
    max_points: 100,
    verdict: { code: 'recommended_with_improvements', label: 'Recommended with improvements', reason: 'A score of 7.4 is usable.', overridden: false },
    summary: 'A clear solo portrait with slightly harsh overhead light.',
    categories: [
      cat('face_visibility', 'Face visibility & clarity', 20, 'good', 0.8, 'Face clearly visible.'),
      cat('lighting', 'Lighting', 15, 'poor', 0.3, 'Harsh overhead light casts shadows under the eyes.'),
      cat('sharpness', 'Sharpness & resolution', 15, 'excellent', 1, 'Sharp focus on the face.'),
      cat('composition', 'Composition & framing', 15, 'good', 0.8, 'Centered head-and-shoulders.'),
      cat('expression', 'Expression & eye contact', 10, 'good', 0.8, 'Relaxed smile.'),
      cat('background', 'Background quality', 10, 'average', 0.6, 'Some clutter on a shelf.'),
      cat('naturalness', 'Authenticity & natural presentation', 5, 'excellent', 1, 'No filters.'),
      cat('dimensions', 'Image dimensions', 5, 'excellent', 1, '1200x1500px.'),
      cat('safety', 'Safety & moderation', 5, 'excellent', 1, 'No concerns.'),
    ],
    strengths: [{ category: 'sharpness', title: 'Sharpness & resolution: excellent', detail: 'Sharp focus on the face.' }],
    improvements: [{ category: 'lighting', title: 'Lighting: poor', detail: 'Harsh overhead light casts shadows under the eyes.' }],
    recommendations: [{ category: 'lighting', priority: 1, action: 'Face a window for softer light.', reason: 'Lighting earned 4.5/15 points.' }],
    final: { current_score: 7.4, priorities: ['Lighting'], target_low: 8.1, target_high: 8.8, note: "This is an estimate. It isn't a guarantee." },
    flags: [],
    image: { width: 1200, height: 1500, aspect_ratio: 0.8, megapixels: 1.8, format: 'JPEG', file_size_bytes: 200000, blur_variance: 420, brightness: 128, contrast: 50 },
    observations: {} as AnalysisResult['observations'],
    provider: { name: 'gemini', model: 'gemini-test' },
    processing_ms: 4200,
    ...overrides,
  }
}

export function makeCompare(): CompareResult {
  const a = makeResult({ filename: 'a.jpg', overall_score: 6.2 })
  const b = makeResult({ filename: 'b.jpg', overall_score: 8.6, verdict: { code: 'recommended', label: 'Recommended', reason: 'Strong.', overridden: false } })
  return {
    ranking: [
      { rank: 1, index: 1, analysis: b, reason: 'Best presentation-quality score of this set.' },
      { rank: 2, index: 0, analysis: a, reason: '"b.jpg" (8.6) ranks above "a.jpg" (6.2) mainly thanks to stronger Lighting (+10.5 pts).' },
    ],
    best_index: 1,
    summary: 'Use Photo #2 ("b.jpg") (8.6/10, recommended) as your primary photo.',
    comparisons: ['"b.jpg" (8.6) ranks above "a.jpg" (6.2) mainly thanks to stronger Lighting (+10.5 pts).'],
  }
}

/** A fetch Response whose NDJSON body the test controls line by line. */
export function controllableStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) })
  const enc = new TextEncoder()
  return {
    response: new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }),
    send: (obj: unknown) => controller.enqueue(enc.encode(JSON.stringify(obj) + '\n')),
    close: () => controller.close(),
  }
}

export function ndjsonResponse(events: unknown[]): Response {
  return new Response(events.map((e) => JSON.stringify(e)).join('\n') + '\n', { status: 200 })
}

export function imageFile(name = 'me.jpg', type = 'image/jpeg', size = 1024): File {
  return new File([new Uint8Array(size)], name, { type })
}
