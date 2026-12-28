import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { waitFor } from './wait-for.ts'

/**
 * Shared dismissal for DSH's versioned preview notice.
 *
 * The notice is rendered from the `settings.onboarding` slot only after the
 * welcome settings scope finishes loading (`idle`/`loading` renders null). A
 * single "is the title in the body?" sample is therefore not proof the notice
 * is closed: on a slow host it can appear later and block the next click.
 *
 * Fresh isolated probes pass an `acknowledged` callback that reads the
 * profile's durable `welcomeNoticeVersion` patch. We only return after that
 * acknowledgement is written (or after we saw the notice close). Live-URL
 * probes, which cannot know the profile, use a short absence grace instead.
 */

export interface DismissWelcomeOptions {
  /** True once the profile has durably recorded the welcome acknowledgement. */
  acknowledged?: () => boolean
  /** Hard deadline for a fresh isolated profile (default 30s). */
  timeoutMs?: number
  /** How long a live-URL probe may see no notice before accepting absence (default 8s). */
  liveAbsentGraceMs?: number
  /** Injectable pause for tests (default timers/promises setTimeout). */
  pause?: (ms: number) => Promise<void>
}

/** Read the profile patch for the welcome acknowledgement written by the DSH notice. */
export function welcomeNoticeAcknowledged(home: string, profile: string): boolean {
  try {
    const text = readFileSync(join(home, 'profiles', profile, 'cordis.patch.yml'), 'utf8')
    return /^\s*welcomeNoticeVersion\s*:/m.test(text)
  } catch {
    return false
  }
}

/** The in-page check used by every probe (kept in one place so they cannot drift). */
export const WELCOME_NOTICE_PROBE_EXPRESSION = `(() => {
  const buttons = [...document.querySelectorAll('button')]
    .filter((element) => ['Continue', '继续'].includes((element.textContent || '').trim()));
  const button = buttons.find((element) => !element.disabled && element.getClientRects().length > 0);
  const present = /Preview Notice|预览版说明/.test(document.body?.innerText ?? '');
  if (!button) return { present, clicked: false };
  button.click();
  return { present, clicked: true };
})()`

/**
 * Dismiss the DSH preview notice, waiting for a delayed notice to appear and
 * close. Throws when a fresh profile never settles within the deadline.
 */
export async function dismissWelcomeNotice(
  evaluate: (expression: string) => Promise<unknown>,
  options: DismissWelcomeOptions = {},
): Promise<void> {
  const acknowledged = options.acknowledged
  const timeoutMs = options.timeoutMs ?? 30000
  const liveAbsentGraceMs = options.liveAbsentGraceMs ?? 8000
  const start = Date.now()
  let sawNotice = false
  let lastClicked = false

  await waitFor(
    async () => {
      const raw = await evaluate(WELCOME_NOTICE_PROBE_EXPRESSION)
      const state = (typeof raw === 'object' && raw !== null)
        ? (raw as { present?: unknown; clicked?: unknown })
        : undefined
      if (state?.present) sawNotice = true
      lastClicked = Boolean(state?.clicked)
      if (!state?.present) {
        if (acknowledged) {
          if (acknowledged()) return true
        } else if (sawNotice || Date.now() - start >= liveAbsentGraceMs) {
          return true
        }
      }
      return false
    },
    {
      timeoutMs,
      intervalMs: lastClicked ? 300 : 200,
      pause: options.pause,
      label: `Welcome notice did not settle (sawNotice=${sawNotice}, acknowledged=${acknowledged ? acknowledged() : 'live-url'})`,
    },
  )
}
