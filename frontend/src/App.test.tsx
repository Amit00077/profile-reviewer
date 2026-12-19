import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { controllableStream, imageFile, makeCompare, makeResult, ndjsonResponse } from './test/fixtures'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

async function selectPhoto(user: ReturnType<typeof userEvent.setup>, file = imageFile()) {
  await user.upload(screen.getByTestId('file-input'), file)
}

describe('upload page', () => {
  it('renders hero, benefits and how-it-works', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Your Profile Photo Deserves a Better First Impression.')
    for (const t of ['Get Your Score', 'Understand What Works', 'Improve Your Photo']) expect(screen.getByText(t)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /three steps/i })).toBeInTheDocument()
    expect(screen.getByText(/not your appearance, identity or personal worth/i)).toBeInTheDocument()
  })

  it('disables Analyze until a photo is chosen, then shows preview, type and size', async () => {
    const user = userEvent.setup()
    render(<App />)
    const analyze = screen.getByRole('button', { name: /analyze photo/i })
    expect(analyze).toBeDisabled()
    await selectPhoto(user, imageFile('portrait.png', 'image/png', 2048))
    expect(await screen.findByAltText(/preview of the selected photo/i)).toBeInTheDocument()
    expect(screen.getByTestId('file-meta')).toHaveTextContent('PNG · 2 KB')
    expect(analyze).toBeEnabled()
  })

  it('rejects invalid files with a friendly message', async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<App />)
    await selectPhoto(user, imageFile('doc.pdf', 'application/pdf'))
    expect(screen.getByRole('alert')).toHaveTextContent(/unsupported file type/i)
    expect(screen.getByRole('button', { name: /analyze photo/i })).toBeDisabled()
  })

  it('removes a selected photo', async () => {
    const user = userEvent.setup()
    render(<App />)
    await selectPhoto(user)
    await user.click(await screen.findByRole('button', { name: /remove photo/i }))
    await waitFor(() => expect(screen.queryByAltText(/preview of the selected photo/i)).not.toBeInTheDocument())
  })
})

describe('analysis flow', () => {
  it('shows real stage progress, then renders the results', async () => {
    const stream = controllableStream()
    fetchMock.mockResolvedValue(stream.response)
    const user = userEvent.setup()
    render(<App />)
    await selectPhoto(user)
    await user.click(screen.getByRole('button', { name: /analyze photo/i }))

    expect(await screen.findByText(/analyzing your photo/i)).toBeInTheDocument()
    const stages = screen.getByRole('list', { name: /analysis stages/i })
    expect(within(stages).getAllByRole('listitem')[0]).toHaveAttribute('data-state', 'active')

    await act(async () => {
      stream.send({ event: 'stage', stage: 'image_checked', index: 0, metrics: makeResult().image })
      stream.send({ event: 'stage', stage: 'ai_started', index: 0 })
    })
    await waitFor(() => expect(within(stages).getAllByRole('listitem')[0]).toHaveAttribute('data-state', 'done'))
    expect(within(stages).getAllByRole('listitem')[1]).toHaveAttribute('data-state', 'active')
    expect(screen.getByText(/1200×1500px/)).toBeInTheDocument()

    await act(async () => {
      stream.send({ event: 'stage', stage: 'observations_received', index: 0 })
      stream.send({ event: 'stage', stage: 'scored', index: 0 })
      stream.send({ event: 'result', data: makeResult() })
      stream.close()
    })

    expect(await screen.findByTestId('results', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByTestId('overall-score')).toHaveTextContent('7.4')
    expect(screen.getByTestId('verdict')).toHaveTextContent('Recommended with improvements')
    expect(screen.getByText('Score breakdown')).toBeInTheDocument()
    expect(screen.getByTestId('category-lighting')).toHaveTextContent('Harsh overhead light')
    expect(screen.getByText('Strengths')).toBeInTheDocument()
    expect(screen.getByText('Areas to improve')).toBeInTheDocument()
    expect(screen.getByText('Face a window for softer light.')).toBeInTheDocument()
    expect(screen.getByTestId('target-range')).toHaveTextContent('8.1–8.8')

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/analyze/stream')
    expect((init.body as FormData).get('file')).toBeInstanceOf(File)
  })

  it('returns to the upload page from results', async () => {
    fetchMock.mockResolvedValue(ndjsonResponse([{ event: 'result', data: makeResult() }]))
    const user = userEvent.setup()
    render(<App />)
    await selectPhoto(user)
    await user.click(screen.getByRole('button', { name: /analyze photo/i }))
    await user.click(await screen.findByRole('button', { name: /analyze another photo/i }, { timeout: 5000 }))
    expect(screen.getByRole('button', { name: /analyze photo/i })).toBeDisabled()
  })
})

describe('error states', () => {
  async function runWith(response: Response | Error) {
    if (response instanceof Error) fetchMock.mockRejectedValue(response)
    else fetchMock.mockResolvedValue(response)
    const user = userEvent.setup()
    render(<App />)
    await selectPhoto(user)
    await user.click(screen.getByRole('button', { name: /analyze photo/i }))
    return screen.findByRole('alert')
  }

  it('backend unavailable', async () => {
    const alert = await runWith(new TypeError('Failed to fetch'))
    expect(alert).toHaveTextContent(/can't reach the photoscore server/i)
    expect(within(alert).getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('missing API key: clear configuration error, no fake result', async () => {
    const alert = await runWith(
      new Response(JSON.stringify({ code: 'MISSING_API_KEY', message: 'GEMINI_API_KEY is missing on the server.' }), { status: 503 }),
    )
    expect(alert).toHaveTextContent(/AI analysis is not configured/i)
    expect(screen.queryByTestId('results')).not.toBeInTheDocument()
  })

  it('server-side validation error', async () => {
    const alert = await runWith(new Response(JSON.stringify({ code: 'CORRUPT_IMAGE', message: "We couldn't read this image." }), { status: 422 }))
    expect(alert).toHaveTextContent(/couldn't read that image/i)
    expect(within(alert).queryByRole('button', { name: /try again/i })).not.toBeInTheDocument()
  })

  it('AI error delivered mid-stream', async () => {
    const alert = await runWith(
      ndjsonResponse([
        { event: 'stage', stage: 'image_checked', index: 0 },
        { event: 'error', code: 'PROVIDER_TIMEOUT', message: 'The AI analysis took too long.' },
      ]),
    )
    expect(alert).toHaveTextContent(/the ai took too long/i)
  })
})

describe('three-photo comparison', () => {
  it('requires two photos, then shows the ranked dashboard', async () => {
    fetchMock.mockResolvedValue(
      ndjsonResponse([
        { event: 'stage', stage: 'image_checked', index: 0 },
        { event: 'stage', stage: 'image_checked', index: 1 },
        { event: 'result', data: makeCompare() },
      ]),
    )
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /compare 3 photos/i }))

    const compareBtn = await screen.findByRole('button', { name: /compare photos/i }, { timeout: 5000 })
    expect(compareBtn).toBeDisabled()
    await user.upload(screen.getByTestId('slot-input-0'), imageFile('a.jpg'))
    expect(compareBtn).toBeDisabled()
    await user.upload(screen.getByTestId('slot-input-1'), imageFile('b.jpg'))
    expect(compareBtn).toBeEnabled()

    // remove + replace
    await user.click(screen.getByRole('button', { name: /remove photo 2/i }))
    expect(compareBtn).toBeDisabled()
    await user.upload(screen.getByTestId('slot-input-1'), imageFile('b.jpg'))

    await user.click(compareBtn)
    expect(await screen.findByTestId('compare-results', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByTestId('compare-summary')).toHaveTextContent('Use Photo #2 ("b.jpg")')
    expect(within(screen.getByTestId('rank-1')).getByText('#1')).toBeInTheDocument()
    expect(within(screen.getByTestId('rank-1')).getByText('b.jpg')).toBeInTheDocument()
    expect(within(screen.getByTestId('rank-2')).getByText('a.jpg')).toBeInTheDocument()
    expect(screen.getByText(/why one photo ranks above another/i)).toBeInTheDocument()

    const form = fetchMock.mock.calls[0][1].body as FormData
    expect(form.getAll('files')).toHaveLength(2)

    await user.click(within(screen.getByTestId('rank-1')).getByRole('button', { name: /view full analysis/i }))
    expect(await screen.findByTestId('results', {}, { timeout: 5000 })).toBeInTheDocument()
  })
})
