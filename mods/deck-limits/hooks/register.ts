// Writes the plan limits to a file that the Claude Deck keys read. The numbers
// come from the engine and from the app's own usage tool, never from the model.
import type { EngineInterface, Register, SessionRateLimit } from 'claude-code'

type Window = { label: string; percentUsed: number; resetsAt?: string; at?: string }

const EVERY_MS = 60_000 // how old the file may get
const LOOK_MS = 15_000
const LABELS: Record<string, string> = { five_hour: '5-hour limit', seven_day: 'Weekly · all models' }

// Every limit as the app shows it, the one per model included. Only the Claude
// app has this tool: in a terminal the answer is no windows.
async function ask($: EngineInterface): Promise<Window[]> {
  try {
    const { content, isError } = await $.mcp.call('ccd_session_mgmt', 'get_usage')
    if (isError) return []
    const text = content.map(b => (b.type === 'text' ? b.text : '')).join('')
    const { plan } = JSON.parse(text)

    return plan.status === 'ok' ? plan.windows : []
  } catch {
    return []
  }
}

async function save($: EngineInterface, file: string, fresh: Window[]) {
  if (fresh.length === 0) return
  const at = new Date(await $.clock.now()).toISOString()
  let old: Window[] = []
  try {
    old = JSON.parse(await $.fs.read(file)).windows ?? []
  } catch {
    // none yet, or caught half written
  }
  // A window this session cannot read stays as another one left it, with its time.
  const windows = new Map(old.map(w => [w.label, w]))
  for (const { label, percentUsed, resetsAt } of fresh) windows.set(label, { label, percentUsed, resetsAt, at })
  await $.fs.write(file, `${JSON.stringify({ windows: [...windows.values()] }, null, 2)}\n`)
}

async function fileOf($: EngineInterface, chosen: string) {
  return chosen || `${(await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))}/.claude-deck/limits.json`
}

const measured = (limits: readonly SessionRateLimit[]): Window[] =>
  limits.flatMap(({ kind, percentUsed, resetsAt }) => (LABELS[kind] ? [{ label: LABELS[kind], percentUsed, resetsAt }] : []))

export const register: Register = (on, options) => {
  const chosen = String(options.file || '')

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    const file = await fileOf($, chosen)
    // One of the open sessions asks: the others find the file fresh.
    const tick = async () => {
      const stat = await $.fs.stat(file).catch(() => null)
      if (stat && (await $.clock.now()) - stat.mtimeMs < EVERY_MS) return
      await save($, file, await ask($))
    }
    $.clock.every(LOOK_MS, () => void tick().catch(() => {}))

    return result
  })

  // The two round differently, so the app's figure stands unless the one of the
  // last answer is more than a point away: then the app's is the older.
  on('session.measure', async ($, e, next) => {
    const now = measured(e.rateLimits)
    if (now.length > 0) {
      const shown = await ask($)
      const moved = now.filter(w => !shown.some(s => s.label === w.label && Math.abs(s.percentUsed - w.percentUsed) <= 1))
      await save($, await fileOf($, chosen), [...shown, ...moved]).catch(() => {})
    }

    return next(e)
  })
}
