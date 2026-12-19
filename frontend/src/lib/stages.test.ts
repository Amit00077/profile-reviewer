import { describe, expect, it } from 'vitest'
import { percentFrom, stagesFrom } from './stages'

const base = { sent: true, imageChecked: false, aiStarted: false, observed: false, scored: false }

describe('loading stages follow real backend milestones', () => {
  it('starts with only image checking active', () => {
    expect(stagesFrom(base).map((s) => s.state)).toEqual(['active', 'pending', 'pending', 'pending', 'pending'])
  })

  it('runs the three AI stages together while the vision model works', () => {
    const s = stagesFrom({ ...base, imageChecked: true, aiStarted: true })
    expect(s.map((x) => x.state)).toEqual(['done', 'active', 'active', 'active', 'pending'])
  })

  it('completes everything when scored', () => {
    const all = { ...base, imageChecked: true, aiStarted: true, observed: true, scored: true }
    expect(stagesFrom(all).every((s) => s.state === 'done')).toBe(true)
    expect(percentFrom(all)).toBe(100)
  })

  it('never advances progress without a milestone', () => {
    expect(percentFrom(base)).toBeLessThan(percentFrom({ ...base, imageChecked: true }))
    expect(percentFrom({ ...base, sent: false })).toBe(0)
  })
})
