import { expect, mock, test } from 'claude-code/testing'

const usage = (windows: unknown[], status = 'ok') => ({
  value: { isError: false, content: [{ type: 'text' as const, text: JSON.stringify({ plan: { status, windows } }) }] },
})
const FIVE = { label: '5-hour limit', percentUsed: 40, resetsAt: '2026-01-01T05:00:00Z' }
const MODEL = { label: 'Weekly · Fable', percentUsed: 54, resetsAt: '2026-01-02T00:00:00Z' }
const measure = (percentUsed: number) => ({
  context: { window: 1000 },
  rateLimits: [{ kind: 'five_hour', percentUsed, resetsAt: FIVE.resetsAt }],
  changed: ['rateLimits' as const],
})

// The disk and the app beneath the mod.
function world(on: any, answer: () => unknown) {
  const disk = { path: '', text: '', at: 0, writes: 0 }
  const clock = mock.clock(on, { now: 1_000_000 })
  mock.env(on, { USERPROFILE: 'C:/home' })
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('session.measure', (_: unknown, e: { changed: string[] }) => ({ changed: e.changed }))
  on('mcp.call', answer)
  on('fs.read', () => {
    if (!disk.text) throw new Error('ENOENT')

    return { value: disk.text }
  })
  on('fs.stat', () => {
    if (!disk.text) throw new Error('ENOENT')

    return { value: { kind: 'file', size: 1, mtimeMs: disk.at, isLink: false } }
  })
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    const times = (JSON.parse(e.text).windows as { at: string }[]).map(w => Date.parse(w.at))
    Object.assign(disk, { path: e.path, text: e.text, at: Math.max(...times), writes: disk.writes + 1 })

    return { value: undefined }
  })
  const read = () => Object.fromEntries((JSON.parse(disk.text).windows as { label: string; percentUsed: number }[]).map(w => [w.label, w.percentUsed]))

  return { disk, clock, read }
}

test('a change is written at once', async ($, on) => {
  const { disk, read } = world(on, () => usage([FIVE, MODEL]))
  await $.session.measure(measure(43))

  expect(disk.path.replaceAll('\\', '/')).toBe('C:/home/.claude-deck/limits.json')
  expect(read()).toEqual({ '5-hour limit': 43, 'Weekly · Fable': 54 })

  await $.session.measure(measure(41)) // the same figure, rounded up
  expect(read()['5-hour limit']).toBe(40)
})

test('without the app tool the other windows stay as they were', async ($, on) => {
  let isThere = true
  const { read } = world(on, () => {
    if (!isThere) throw new Error('no such server')

    return usage([FIVE, MODEL])
  })
  await $.session.measure(measure(41))
  isThere = false
  await $.session.measure(measure(43))

  expect(read()).toEqual({ '5-hour limit': 43, 'Weekly · Fable': 54 })
})

test('it is asked once a minute, unless the file is fresh', async ($, on) => {
  let percentUsed = 40
  const { clock, disk, read } = world(on, () => usage([{ ...FIVE, percentUsed }]))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(15_000)
  expect(read()).toEqual({ '5-hour limit': 40 })

  percentUsed = 47
  await clock.advance(45_000)
  expect(disk.writes).toBe(1)
  await clock.advance(15_000)
  expect(read()).toEqual({ '5-hour limit': 47 })

  const { writes } = disk
  disk.at += 60_000 // another session wrote it since
  await clock.advance(105_000)
  expect(disk.writes).toBe(writes)
})

test('no reading leaves the file alone', async ($, on) => {
  const { clock, disk } = world(on, () => usage([], 'unavailable'))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(120_000)

  expect(disk.writes).toBe(0)
})
