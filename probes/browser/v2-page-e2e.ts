#!/usr/bin/env node
/**
 * Real-browser V2 E2E probe against isolated throwaway DSH harnesses.
 * Never touches user/global profiles or browser state; redacts harness tokens.
 *
 * Suites (empty-dir coldstart launcher and shared-profile New Session isolation live once
 * as superset checks in `probes/browser/interaction-invariants.ts` to avoid redundant cold starts):
 * 1. runDemoAssertions: icons bounded, ruler no overlap, 58yr unsolvable, dirty .stale,
 *    topbar no clip, Escape focus recovery, cold-boot no false activity bar, clean starter copy,
 *    session-bridge + Paste-to-Anchor BigInt preflight, mobile 390x844 no overflow.
 * 2. runSessionFusionE2E: v4-seeded active deals_quote session in a temp data copy verifying
 *    live SHELL_CSS styling (.dbt-tv-card/.dbt-delta-strip/.dbt-kv/.dbt-btn-primary),
 *    header capsule + 390px clamp, unanchored-free panel ledger, HoverCard dark-bg contrast,
 *    SQLite full-text body search, Home activity count=1, SmartRouter forceNew creates a real
 *    independent session, CSV mutation same-day Drift Banner & sidebar row drift chip, and
 *    390x844 mobile launcher no overflow.
 *
 * Each suite clones the single template profile via `cloneReusableProfile()` so installing
 * `@local/e2e-deals-seeder` or acknowledging welcome notices never leaks across suites.
 * Optional env: V2_E2E_SCREENSHOT_DIR=/abs/dir captures PNG screenshots for visual inspection.
 */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createReusableProfile, type ReusableProfile } from '../e2e/session.ts'
import {
  cloneReusableProfile,
  createCdpPage,
  cssContrastRatio as contrastRatio,
  parseCssRgbLuminance as parseRgbLuminance,
  startIsolatedHarness,
  type IsolatedHarnessHandle,
} from '../shared/cdp-driver.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { dismissWelcomeNotice, welcomeNoticeAcknowledged } from '../shared/page-welcome.ts'
import { findChromePath } from '../shared/runtime-fixture.ts'
import { waitFor, waitForDom, waitForFrames } from '../shared/wait-for.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const timeoutMs = Number(process.env.V2_E2E_TIMEOUT_MS ?? 90000)
const screenshotDir = process.env.V2_E2E_SCREENSHOT_DIR?.trim() || null
const CONSOLE_ERROR_RE = /deals-butler|dsh-deals-butler|Cannot read properties|ERR_MODULE_NOT_FOUND|Minified React error|Hooks/i

function chromePath(): string | null {
  return findChromePath()
}

function tail(text: string, lines = 30) {
  return redactToken(String(text)).split('\n').slice(-lines).join('\n')
}

async function startHarness(
  reusable: ReusableProfile,
  dataDir: string,
  demo: boolean,
  setupExtra?: (home: string, profile: string, env: NodeJS.ProcessEnv) => void,
) {
  const env: NodeJS.ProcessEnv = { ...reusable.env, DEALS_DATA_DIR: dataDir, DEALS_DEMO: demo ? '1' : '0' }
  if (setupExtra) setupExtra(reusable.home, reusable.profile, env)
  const harness: IsolatedHarnessHandle = await startIsolatedHarness({
    home: reusable.home,
    profile: reusable.profile,
    env,
    timeoutMs,
  })
  return { home: reusable.home, profile: reusable.profile, harness, url: harness.url }
}

async function openChrome(chromeBinary: string) {
  const page = await createCdpPage({
    chromeBinary,
    chromeDirPrefix: 'deals-v2-chrome-',
    consoleErrorFilter: (text) => CONSOLE_ERROR_RE.test(text),
    httpErrorFilter: (url) => url.includes('/deals-butler/'),
    enableDomains: false,
    screenshotDir,
  })
  await page.send('Network.enable')
  return {
    send: page.send,
    evaluate: page.evaluate,
    screenshot: async (name: string) => { await page.screenshot(name) },
    assertCleanRuntime: (suite: string) => page.runtimeGuard.assertClean(suite),
    close: page.close,
  }
}

async function dismissWelcome(evaluate: (expr: string) => Promise<unknown>, acknowledged?: () => boolean) {
  await dismissWelcomeNotice(evaluate, acknowledged ? { acknowledged } : {})
}

async function runDemoAssertions(chromeBinary: string, reusable: ReusableProfile) {
  const h = await startHarness(reusable, demoDataDir, true)
  const browser = await openChrome(chromeBinary)
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url: h.url })

    let ready = false
    await waitFor(
      async () => {
        const txt = await browser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 30_000, intervalMs: 300, label: 'demo initial paint' },
    )
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, h.profile))
    await waitForFrames(browser.evaluate, 4)
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, h.profile))

    await waitFor(
      async () => {
        const txt = await browser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        if (txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')) {
          ready = true
          return true
        }
        return false
      },
      { timeoutMs: 16_000, intervalMs: 300, label: 'demo landing ready' },
    )
    if (!ready) throw new Error('demo landing page did not render')

    // 0. Cold-boot untouched blank session must NOT produce a false HomeActivityBar
    const coldActivity = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-activity-bar"]'))`)
    if (coldActivity) throw new Error('cold-boot Home rendered false deals-home-activity-bar for untouched blank session')

    // 0.1 Alert card copy has no double punctuation
    const alertTexts: string[] = await browser.evaluate(`[...document.querySelectorAll('.dbt-alert-summary')].map((el) => el.textContent || '')`)
    for (const s of alertTexts) {
      if (/[。，]{2}|。。/.test(s)) throw new Error(`alert summary has double punctuation: ${s}`)
    }
    await browser.screenshot('01-cold-home-1440.png')

    // 1. assertIconsBounded
    const oversized = await browser.evaluate<string[]>(`(() => {
      const root = document.querySelector('.dbt-root');
      if (!root) return ['missing .dbt-root'];
      return [...root.querySelectorAll('svg')]
        .map((svg) => {
          const r = svg.getBoundingClientRect();
          return r.width > 48 || r.height > 48 ? Math.round(r.width) + 'x' + Math.round(r.height) : null;
        })
        .filter(Boolean);
    })()`)
    if (oversized.length > 0) throw new Error(`assertIconsBounded failed: ${oversized.join(', ')}`)

    // 1.5 Native sidebar workspace header & search remain visible (SHELL_CSS no longer hides them)
    const sidebarHeader = await browser.evaluate<{ found: boolean; display?: string; width?: number; height?: number }>(`(() => {
      const el = document.querySelector('[data-sidebar-workspace-header]');
      if (!el) return { found: false };
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { found: true, display: st.display, width: Math.round(r.width), height: Math.round(r.height) };
    })()`)
    if (!sidebarHeader.found || sidebarHeader.display === 'none' || sidebarHeader.width === 0 || sidebarHeader.height === 0) {
      throw new Error(`native sidebar workspace header hidden or missing: ${JSON.stringify(sidebarHeader)}`)
    }

    // 1.6 Home quick-ask bar visible on brief view
    const hasQuickAsk = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`)
    if (!hasQuickAsk) throw new Error('home quick-ask bar missing on brief view')

    // 2. V8.2: open OPP-1101 deal drawer -> expand L2 sandbox -> check ruler no overlap
    const clickedDeal = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-card-OPP-1101"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedDeal) throw new Error('OPP-1101 deal card not found on V8.2 board')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-toggle-sandbox-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'sandbox toggle button' })
    const clickedSandbox = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-toggle-sandbox-btn"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedSandbox) throw new Error('v8-toggle-sandbox-btn not found in OPP-1101 drawer')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="margin-ruler"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'margin-ruler' })

    const rulerOverlap = await browser.evaluate(`(() => {
      const checkGroup = (selector) => {
        const rects = [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect());
        for (let i = 0; i < rects.length; i += 1) {
          for (let j = i + 1; j < rects.length; j += 1) {
            const a = rects[i], b = rects[j];
            const overlapX = a.left < b.right - 1 && a.right > b.left + 1;
            const overlapY = a.top < b.bottom - 1 && a.bottom > b.top + 1;
            if (overlapX && overlapY) return { selector, a: [a.left, a.top, a.right, a.bottom], b: [b.left, b.top, b.right, b.bottom] };
          }
        }
        return null;
      };
      return checkGroup('[data-testid="margin-ruler"] .dbt-ruler-tag')
        || checkGroup('[data-testid="margin-ruler"] .dbt-ruler-labels-bottom span');
    })()`)
    if (rulerOverlap) throw new Error(`assertRulerNoOverlap failed: ${JSON.stringify(rulerOverlap)}`)

    // 3. Sandbox 58-year warranty triggers unsolvable-notice with zero NaN/Infinity/¥0.00
    await browser.evaluate(`(() => {
      const input = document.querySelector('[data-sandbox-field="warrantyYears"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '58');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="unsolvable-notice"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'unsolvable-notice' })
    const unsolvableCheck = await browser.evaluate<{ hasNotice: boolean; hasBad: boolean; text: string }>(`(() => {
      const box = document.querySelector('[data-testid="quote-sandbox"]');
      const notice = document.querySelector('[data-testid="unsolvable-notice"]');
      const text = box?.innerText ?? '';
      return { hasNotice: Boolean(notice), hasBad: /NaN|Infinity|¥0\\.00/.test(text), text: text.slice(0, 400) };
    })()`)
    if (!unsolvableCheck.hasNotice) throw new Error(`58-year unsolvable-notice missing: ${unsolvableCheck.text}`)
    if (unsolvableCheck.hasBad) throw new Error(`58-year sandbox showed NaN/Infinity/¥0.00: ${unsolvableCheck.text}`)

    // 4. Dirty input (-50 person-days) triggers dirty banner and .stale
    await browser.evaluate(`(() => {
      const input = document.querySelector('[data-sandbox-field="personDays"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, '-50');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="sandbox-dirty-banner"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'sandbox-dirty-banner' })
    const dirtyCheck = await browser.evaluate<{ hasBanner: boolean; hasStale: boolean }>(`(() => ({
      hasBanner: Boolean(document.querySelector('[data-testid="sandbox-dirty-banner"]')),
      hasStale: Boolean(document.querySelector('.dbt-sandbox-results.stale')),
    }))()`)
    if (!dirtyCheck.hasBanner || !dirtyCheck.hasStale) {
      throw new Error(`dirty input guard failed: ${JSON.stringify(dirtyCheck)}`)
    }

    // 4.5 V8.2 Battle card toggle inside sandbox
    const battleCardOk = await browser.evaluate(`(() => {
      const toggle = document.querySelector('[data-testid="v8-battle-card-toggle"]');
      if (!toggle) return false;
      toggle.click();
      return true;
    })()`)
    if (!battleCardOk) throw new Error('v8-battle-card-toggle missing in sandbox')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-battle-card"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-battle-card' })
    const hasBattleCard = await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-battle-card"]'))`)
    if (!hasBattleCard) throw new Error('v8-battle-card did not render after clicking toggle')

    // 5. Open single-layer inline original view inside drawer, check topbar no clip & zero stacked drawer, then Escape focus recovery
    const triggerCheck = await browser.evaluate<string | null>(`(() => {
      const btn = document.querySelector('[data-testid="v8-open-evidence-btn"]');
      if (!btn) return null;
      btn.focus();
      btn.click();
      return btn.id || null;
    })()`)
    if (!triggerCheck) throw new Error('evidence trigger button not found')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'v8-drawer-original-view' })

    const topbarClip = await browser.evaluate<{ missing: true } | { missing: false; overflow: boolean; scrollWidth: number; clientWidth: number; clippedButtons: Array<string | null>; hasInlineOrig: boolean; hasStackedDock: boolean }>(`(() => {
      const bar = document.querySelector('.dbt-topbar');
      if (!bar) return { missing: true };
      const barRect = bar.getBoundingClientRect();
      const buttons = [...bar.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0);
      const clippedButtons = buttons.filter((b) => b.getBoundingClientRect().right > barRect.right + 2).map((b) => b.textContent);
      return {
        missing: false,
        overflow: bar.scrollWidth > bar.clientWidth + 2,
        scrollWidth: bar.scrollWidth,
        clientWidth: bar.clientWidth,
        clippedButtons,
        hasInlineOrig: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
        hasStackedDock: Boolean(document.querySelector('.dbt-workbench-dock')),
      };
    })()`)
    if (topbarClip.missing || !topbarClip.hasInlineOrig || topbarClip.hasStackedDock || topbarClip.overflow || topbarClip.clippedButtons.length > 0) {
      throw new Error(`assertTopbarNoClip failed: ${JSON.stringify(topbarClip)}`)
    }

    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    let focusAfterEsc: { origStillOpen: boolean; activeId: string | null } | null = null
    await waitFor(
      async () => {
        const next = await browser.evaluate<{ origStillOpen: boolean; activeId: string | null }>(`({
          origStillOpen: Boolean(document.querySelector('[data-testid="v8-drawer-original-view"]')),
          activeId: document.activeElement?.id || null,
        })`)
        focusAfterEsc = next
        return !next.origStillOpen && next.activeId === triggerCheck
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'Escape focus recovery' },
    )
    const finalFocusAfterEsc = focusAfterEsc as { origStillOpen: boolean; activeId: string | null } | null
    if (!finalFocusAfterEsc || finalFocusAfterEsc.origStillOpen) throw new Error('Escape did not exit inline original view back to deal brief')
    if (finalFocusAfterEsc.activeId !== triggerCheck) {
      throw new Error(`Escape focus recovery failed: expected ${triggerCheck}, got ${finalFocusAfterEsc.activeId}`)
    }

    // Second Escape closes the single DealBriefDrawer and restores focus to the deal card.
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
    const secondEscState: { value: { readonly drawerOpen: boolean; readonly activeId: string | null } | null } = { value: null }
    await waitFor(
      async () => {
        const state: { readonly drawerOpen: boolean; readonly activeId: string | null } = await browser.evaluate(`({
          drawerOpen: Boolean(document.querySelector('[data-testid="v8-deal-drawer"]')),
          activeId: document.activeElement?.id || null,
        })`)
        secondEscState.value = state
        return !state.drawerOpen && state.activeId === 'dbt-v8-deal-btn-OPP-1101'
      },
      { timeoutMs: 4000, intervalMs: 100, label: 'second Escape closes drawer and restores deal-card focus' },
    )
    if (secondEscState.value?.drawerOpen) throw new Error('second Escape did not close the single DealBriefDrawer')
    if (secondEscState.value?.activeId !== 'dbt-v8-deal-btn-OPP-1101') {
      throw new Error(`second Escape focus recovery failed: expected dbt-v8-deal-btn-OPP-1101, got ${secondEscState.value?.activeId}`)
    }

    // Re-open the drawer for the remaining session-bridge assertions (the single drawer was closed by Esc).
    await browser.evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'reopened OPP-1101 drawer' })
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`))) {
      throw new Error('could not reopen OPP-1101 drawer after the Escape focus assertions')
    }
    await browser.evaluate(`document.querySelector('[data-testid="v8-toggle-sandbox-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="quote-sandbox"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quote-sandbox after reopen' })

    // 6. Session-bridge handoff probe + starter copy integrity + Paste-to-Anchor BigInt preflight
    const hasSessionBtn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="session-bridge-btn"]'))`)
    if (!hasSessionBtn) {
      throw new Error('session-bridge-btn missing on demo home sandbox; refusing to skip session-bridge/launcher/ConfigHub assertions')
    }
    {
      await browser.evaluate(`(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const pd = document.querySelector('[data-sandbox-field="personDays"]');
        const war = document.querySelector('[data-sandbox-field="warrantyYears"]');
        if (pd) { setter.call(pd, '1200'); pd.dispatchEvent(new Event('input', { bubbles: true })); }
        if (war) { setter.call(war, '2'); war.dispatchEvent(new Event('input', { bubbles: true })); }
      })()`)
      await waitForFrames(browser.evaluate, 3)
      await browser.evaluate(`document.querySelector('[data-testid="session-bridge-btn"]').click()`)
      let draftCheck = ''
      await waitFor(
        async () => {
          draftCheck = await browser.evaluate(`(() => {
            const els = [...document.querySelectorAll('[data-composer-input], textarea')];
            return els.map((el) => (el.value ?? el.innerText ?? el.textContent ?? '').trim()).filter(Boolean).join('\\n');
          })()`)
          return draftCheck.includes('BJ-2026-1201')
        },
        { timeoutMs: 6000, intervalMs: 150, label: 'session-bridge composer draft' },
      )
      if (!draftCheck.includes('BJ-2026-1201')) {
        throw new Error('session-bridge click did not fill composer draft with BJ-2026-1201: ' + draftCheck.slice(0, 200))
      }
      let launcherState: {
        hasLauncher: boolean
        hasComposerDock: boolean
        hasLedgerDock: boolean
        hasQuickLaunch: boolean
        hasRoPerm: boolean
        hasInputPlusBtn: boolean
        hasSettingsNav: boolean
        hasAnchor: boolean
        hasPreflight: boolean
        eyebrowCount: number
        arrowCount: number
        heroCardCount: number
        starterSubs: string[]
        bodyText: string
      } | null = null
      await waitFor(
        async () => {
          const next = await browser.evaluate<{ hasLauncher: boolean; hasComposerDock: boolean; hasLedgerDock: boolean; hasQuickLaunch: boolean; hasRoPerm: boolean; hasInputPlusBtn: boolean; hasSettingsNav: boolean; hasAnchor: boolean; hasPreflight: boolean; eyebrowCount: number; arrowCount: number; heroCardCount: number; starterSubs: string[]; bodyText: string }>(`(() => ({
            hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
            hasComposerDock: Boolean(document.querySelector('[data-testid="deals-composer-dock"]')),
            hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
            hasQuickLaunch: Boolean(document.querySelector('[data-testid="deals-quick-launch-trigger"]')),
            hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
            hasInputPlusBtn: Boolean(document.querySelector('[data-testid="deals-input-plus-btn"]')),
            hasSettingsNav: Boolean(document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')),
            hasAnchor: Boolean(document.querySelector('[data-testid="deals-detected-anchor"]')),
            hasPreflight: Boolean(document.querySelector('[data-testid="deals-preflight-preview"]')),
            eyebrowCount: document.querySelectorAll('.dbt-starter-eyebrow').length,
            arrowCount: document.querySelectorAll('.dbt-starter-arrow').length,
            heroCardCount: document.querySelectorAll('[data-hero-card]').length,
            starterSubs: [...document.querySelectorAll('.dbt-starter-sub')].map((el) => el.textContent || ''),
            bodyText: document.body?.innerText ?? '',
          }))()`)
          launcherState = next
          return next.hasLauncher && next.hasSettingsNav && next.hasAnchor
        },
        { timeoutMs: 4000, intervalMs: 150, label: 'launcher and detected anchor' },
      )
      const finalLauncher = launcherState as { hasLauncher: boolean; hasComposerDock: boolean; hasLedgerDock: boolean; hasQuickLaunch: boolean; hasRoPerm: boolean; hasInputPlusBtn: boolean; hasSettingsNav: boolean; hasAnchor: boolean; hasPreflight: boolean; eyebrowCount: number; arrowCount: number; heroCardCount: number; starterSubs: string[]; bodyText: string } | null
      if (!finalLauncher?.hasLauncher || !finalLauncher.hasSettingsNav || !finalLauncher.hasQuickLaunch) {
        throw new Error(`intent launcher, 知识地图 nav, or ⚡ quick-launch missing on standalone blank deals session: ${JSON.stringify(launcherState)}`)
      }
      if (finalLauncher.hasComposerDock) {
        throw new Error('standalone blank deals session must NOT duplicate inline composer dock footnote')
      }
      if (finalLauncher.hasLedgerDock || finalLauncher.hasRoPerm || finalLauncher.hasInputPlusBtn) {
        throw new Error(`V10 standalone blank session leaked retired dock/badge/plus-btn: ${JSON.stringify({ hasLedgerDock: finalLauncher.hasLedgerDock, hasRoPerm: finalLauncher.hasRoPerm, hasInputPlusBtn: finalLauncher.hasInputPlusBtn })}`)
      }
      if (finalLauncher.bodyText.includes('工作区内修改') || finalLauncher.bodyText.includes('新建终端')) {
        throw new Error('standalone shell leaked 工作区内修改 or 新建终端')
      }
      if (!finalLauncher.hasAnchor) {
        throw new Error(`Paste-to-Anchor pill did not detect BJ-2026-1201: ${JSON.stringify(launcherState)}`)
      }
      if (finalLauncher.eyebrowCount < 1 || finalLauncher.arrowCount < 1 || finalLauncher.heroCardCount < 2) {
        throw new Error(`hero starter cards/eyebrows/arrows missing: ${JSON.stringify(launcherState)}`)
      }
      // Exercise ⚡ quick-launch popover & Escape focus return, plus left-sidebar 管家设置 -> full-width Config Hub & return
      await browser.evaluate(`document.querySelector('[data-testid="deals-quick-launch-trigger"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-quick-launch-popover"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quick-launch popover' })
      const hasQuickPop = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-quick-launch-popover"]'))`)
      if (!hasQuickPop) throw new Error('quick-launch ⚡ popover did not open')
      await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
      await waitForFrames(browser.evaluate, 2)
      await browser.evaluate(`document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'deals-config-hub' })
      const hasConfigHub = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
      if (!hasConfigHub) throw new Error('left-sidebar 知识地图 did not jump directly to full-width deals-ledger')
      const directReturnBtn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="config-hub-return-btn"]'))`)
      if (directReturnBtn) throw new Error('direct left-nav entry to 知识地图 must not render config-hub-return-btn')
      await browser.evaluate(`document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]')?.click()`)
      await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'config hub closed' })
      await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 're-entered blank launcher' })
      const hubReturned = await browser.evaluate(`!document.querySelector('[data-testid="deals-config-hub"]')`)
      if (!hubReturned) throw new Error('left-sidebar 眼前生意 did not return from deals-config-hub')
      for (const sub of finalLauncher.starterSubs ?? []) {
        if (/[。，]{2}|。。/.test(sub)) throw new Error(`starter card sub has double punctuation: ${sub}`)
        if (/¥335(?!,165)/.test(sub)) throw new Error(`starter card sub sliced currency mid-number: ${sub}`)
      }
      await browser.evaluate(`(() => {
        const el = document.querySelector('[data-composer-input], textarea');
        if (!el) return;
        el.focus();
        if (el.tagName === 'TEXTAREA') {
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
          setter.call(el, '江北机场 850万 垫资180天');
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('selectAll', false, null);
          document.execCommand('insertText', false, '江北机场 850万 垫资180天');
        }
      })()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-preflight-preview"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'preflight preview' })
      const hasPreflightAfter = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-preflight-preview"]'))`)
      if (!hasPreflightAfter) {
        throw new Error('Paste-to-Anchor BigInt pre-flight preview did not render after typing quote parameters')
      }
      await browser.screenshot('02-blank-launcher-paste.png')
      // V10: weekly check-in quick action lives inside DSH native composer `+` menu via commandUi.register.
      await browser.evaluate(`document.querySelector('button[aria-label="添加文件或调用指令"], button[aria-label="Add files or run commands"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-trigger-menu] [role="option"]'))`, { timeoutMs: 5000, intervalMs: 50, label: 'native + menu options' })
      const clickedPlusWeekly = await browser.evaluate<{ ok: boolean; seen: string[] }>(`(() => {
        const items = [...document.querySelectorAll('[data-trigger-menu] [role="option"]')];
        const weekly = items.find((el) => /做一次全盘经营巡检|Run full business check-in|deals-weekly/i.test(el.textContent || ''));
        if (!weekly) return { ok: false, seen: items.map((el) => (el.textContent || '').trim()) };
        // DSH dsh-client-ui-input-trigger selects menu options on mousedown (to keep composer focus).
        weekly.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
        weekly.click();
        return { ok: true, seen: [] };
      })()`)
      if (!clickedPlusWeekly.ok) {
        throw new Error(`native + menu did not offer V10 deals-weekly command item; seen=${JSON.stringify(clickedPlusWeekly.seen)}`)
      }
      await waitForDom(browser.evaluate, `(() => { const els = [...document.querySelectorAll('[data-composer-input], textarea')]; return els.some((el) => ((el.value ?? el.innerText ?? el.textContent ?? '').trim()).startsWith('/deals-weekly')); })()`, { timeoutMs: 3000, intervalMs: 50, label: '/deals-weekly draft' })
      const weeklyDraft = await browser.evaluate<string>(`(() => {
        const els = [...document.querySelectorAll('[data-composer-input], textarea')];
        return els.map((el) => (el.value ?? el.innerText ?? el.textContent ?? '').trim()).filter(Boolean).join('\\n');
      })()`)
      if (!weeklyDraft.startsWith('/deals-weekly')) {
        throw new Error(`/deals-weekly via + menu did not write leading /deals-weekly draft: ${weeklyDraft.slice(0, 120)}`)
      }
      const clickedBackHome = await browser.evaluate(`(() => {
        const btn = document.querySelector('[data-testid="deals-launcher-pulse"] .dbt-pulse-link');
        if (!btn) return false;
        btn.click();
        return true;
      })()`)
      if (clickedBackHome) {
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'back to home quick-ask' })
        const backOk = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-home-quick-ask"]'))`)
        if (!backOk) throw new Error('pulse link did not navigate back to Home panel')
      }
    }

    // 7. Mobile 390x844 horizontal overflow check
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await browser.send('Page.navigate', { url: h.url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 12_000, intervalMs: 250, label: 'mobile home load' },
    )
    await waitForFrames(browser.evaluate, 3)
    const mobileOverflow = await browser.evaluate<{ scrollWidth: number; innerWidth: number; rootScrollWidth: number; rootClientWidth: number }>(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rootScrollWidth: document.querySelector('.dbt-scroll')?.scrollWidth ?? 0,
      rootClientWidth: document.querySelector('.dbt-scroll')?.clientWidth ?? 0,
    })`)
    if (mobileOverflow.scrollWidth > 392 || mobileOverflow.rootScrollWidth > mobileOverflow.rootClientWidth + 2) {
      throw new Error(`mobile 390x844 horizontal overflow: ${JSON.stringify(mobileOverflow)}`)
    }

    // V9 mobile bottom nav: real DOM, real hit targets, and real navigation (not just a CSS hide rule).
    const mobileNav = await browser.evaluate<{ present: false } | { present: true; display: string; visibility: string; bottom: number; viewportHeight: number; itemCount: number; labels: string[]; hitTestAll: boolean }>(`(() => {
      const nav = document.querySelector('[data-testid="deals-mobile-bottom-nav"]');
      if (!nav) return { present: false };
      const style = getComputedStyle(nav);
      const buttons = [...nav.querySelectorAll('button')];
      const hitTestAll = buttons.every((b) => {
        const r = b.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) return false;
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && (hit === b || b.contains(hit)));
      });
      return {
        present: true,
        display: style.display,
        visibility: style.visibility,
        bottom: Math.round(nav.getBoundingClientRect().bottom),
        viewportHeight: window.innerHeight,
        itemCount: buttons.length,
        labels: buttons.map((b) => (b.textContent || '').trim()),
        hitTestAll,
      };
    })()`)
    if (!mobileNav.present || mobileNav.display === 'none' || mobileNav.visibility === 'hidden' || mobileNav.itemCount !== 4 || !mobileNav.hitTestAll) {
      throw new Error(`390px mobile bottom nav not rendered/clickable: ${JSON.stringify(mobileNav)}`)
    }
    if (mobileNav.bottom > mobileNav.viewportHeight + 1) {
      throw new Error(`390px mobile bottom nav is below the viewport: ${JSON.stringify(mobileNav)}`)
    }
    const mobileConfigClicked = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('[data-testid="deals-mobile-bottom-nav"] button')]
        .find((b) => /^(知识地图|Map|Knowledge Map)$/.test((b.textContent || '').trim()));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!mobileConfigClicked) throw new Error('390px mobile bottom nav had no 知识地图 button')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'mobile bottom nav -> ConfigHub' })
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`))) {
      throw new Error('390px mobile bottom nav 管家设置 button did not open ConfigHub')
    }
    const mobileHomeClicked = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('[data-testid="deals-mobile-bottom-nav"] button')]
        .find((b) => (b.textContent || '').trim() === '眼前生意');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!mobileHomeClicked) throw new Error('ConfigHub mobile bottom nav had no 眼前生意 button')
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 5000, intervalMs: 100, label: 'mobile bottom nav -> home' })
    if (!(await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`))) {
      throw new Error('ConfigHub mobile bottom nav 眼前生意 button did not return to the deal board')
    }

    browser.assertCleanRuntime('demo')
    console.log(`v2-page-e2e: ok — demo (cold-boot no false activity bar, clean alert/starter copy, icons bounded, ruler no overlap, 58yr unsolvable, dirty .stale, topbar no clip, Escape focus -> ${triggerCheck}, 390px no overflow${hasSessionBtn ? ', session-bridge draft filled' : ''})`)
  } finally {
    await browser.close()
    await h.harness.stop()
  }
}

async function runSessionFusionE2E(chromeBinary: string, reusable: ReusableProfile) {
  const dataRoot = mkdtempSync(join(tmpdir(), 'deals-v2-fusion-data-'))
  const dataCopy = join(dataRoot, '生意管家')
  cpSync(demoDataDir, dataCopy, { recursive: true })
  const seederDir = mkdtempSync(join(tmpdir(), 'deals-v2-seeder-'))
  writeFileSync(join(seederDir, 'package.json'), JSON.stringify({
    name: '@local/e2e-deals-seeder',
    version: '0.0.1',
    private: true,
    type: 'module',
    main: './index.js',
    exports: { '.': './index.js' },
    engines: { dsh: '^0.3.0-rc.4', node: '>=24.22.3' },
    dsh: { bundle: { patch: './cordis.patch.yml' } },
  }), 'utf8')
  writeFileSync(join(seederDir, 'cordis.patch.yml'), `- insert:\n    - id: e2e-deals-seeder\n      name: '@local/e2e-deals-seeder'\n`, 'utf8')
  writeFileSync(join(seederDir, 'index.js'), `
import { randomUUID } from 'node:crypto';
export const name = 'e2e-deals-seeder';
export const inject = ['webServer', 'sessions', 'sessionProjections'];
export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/e2e-seed',
    auth: 'required',
    resource: async (request) => {
      const url = new URL(request.url);
      const mode = url.searchParams.get('mode') || 'list';
      const list = ctx.sessions.list();
      if (mode === 'list') {
        return new Response(JSON.stringify(list.map(s => ({
          id: s.id,
          cwd: s.header?.cwd ?? null,
          proj: ctx.sessionProjections.getProjections(s, ['agentPreset', 'dealsMatter']),
        }))), { headers: { 'content-type': 'application/json' } });
      }
      const targetId = url.searchParams.get('sessionId') || list[list.length - 1]?.id;
      const session = list.find(s => s.id === targetId);
      if (!session) return new Response(JSON.stringify({ ok: false, error: 'no session' }), { status: 404, headers: { 'content-type': 'application/json' } });
      const sig = url.searchParams.get('sig') || '0000000000000000';
      const asOf = url.searchParams.get('asOf') || '2026-12-20';
      const now = Date.now();
      try {
        if (mode === 'quote_turn') {
          const callId = 'call_e2e_quote_' + randomUUID().slice(0, 6);
          session.append('turn/start', { turn: 1 });
          session.append('user/message', {
            id: 'msg_u_' + randomUUID().slice(0, 8),
            role: 'user',
            createdAt: now,
            source: { kind: 'user' },
            content: [{ type: 'text', text: '复核江北机场报价，客户想压到 850 万垫资 180 天' }],
          }, { surfaceOp: 'append' });
          session.append('step/start', { turn: 1, step: 1 });
          session.append('tool/call', {
            turn: 1, step: 1, callId, name: 'deals_quote',
            arguments: JSON.stringify({ quoteId: 'BJ-2026-1201' }),
          });
          session.append('tool/result', {
            turn: 1, step: 1,
            message: {
              id: 'msg_t_' + randomUUID().slice(0, 8),
              role: 'tool',
              createdAt: now + 10,
              source: { kind: 'tool', callId },
              toolCallId: callId,
              content: [{ type: 'text', text: 'BJ-2026-1201 真实毛利 8.86%，不能接' }],
            },
            meta: {
              schemaVersion: 1,
              kind: 'quote',
              asOf,
              quarter: '2026Q4',
              ledgerSignature: sig,
              anchorType: 'quote',
              anchorId: 'BJ-2026-1201',
              anchorLabel: '江北机场智慧运维一期（BJ-2026-1201）',
              verdict: '不能接',
              headline: '江北机场报价 880 万真实毛利 8.86%，低于底线 12.00%',
              evidenceRouteCompatible: true,
              rows: [
                { label: '报价单', value: 'BJ-2026-1201' },
                { label: '真实毛利', value: '8.86%', tone: 'danger' },
                { label: '判定', value: '不能接', tone: 'danger' },
              ],
              compareRows: [
                { label: '报价金额', before: '880 万', after: '850 万', delta: '-30 万' },
                { label: '真实毛利', before: '8.86%', after: '5.84%', delta: '-3.02%' },
              ],
              evidenceChips: [],
            },
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 1, step: 1 });
          session.append('step/start', { turn: 1, step: 2 });
          session.append('assistant/message', {
            turn: 1, step: 2,
            message: {
              id: 'msg_a_' + randomUUID().slice(0, 8),
              role: 'assistant',
              createdAt: now + 20,
              source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-chat' },
              content: [{ type: 'text', text: '按只读口径核查，BJ-2026-1201 当前真实毛利 8.86% 低于底线 12.00%，压到 850 万会进一步掉到 5.84%。' }],
            },
            stream: [],
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 1, step: 2 });
          session.append('turn/end', { turn: 1, reason: { kind: 'completed' } });
          await ctx.sessions.flush(session);
        }
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: String(err) }), { status: 500, headers: { 'content-type': 'application/json' } });
      }
      const proj = ctx.sessionProjections.getProjections(session, ['agentPreset', 'dealsMatter']);
      return new Response(JSON.stringify({ ok: true, sessionId: session.id, proj }), { headers: { 'content-type': 'application/json' } });
    },
  }));
}
`, 'utf8')

  const h = await startHarness(reusable, dataCopy, true, (_home, profile, env) => {
    const res = spawnSync('dsh', ['plugin', '--profile', profile, 'add', `file:${seederDir}`], {
      cwd: repoRoot, env, encoding: 'utf8',
    })
    if (res.status !== 0) throw new Error(`add seeder failed:\n${tail(res.stdout + '\n' + res.stderr)}`)
  })
  const browser = await openChrome(chromeBinary)
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.send('Page.navigate', { url: h.url })
    await waitFor(
      async () => {
        const txt = await browser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('Continue') || txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 24_000, intervalMs: 300, label: 'fusion initial paint' },
    )
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, h.profile))
    await waitForFrames(browser.evaluate, 4)
    await dismissWelcome(browser.evaluate, () => welcomeNoticeAcknowledged(h.home, h.profile))
    await waitFor(
      async () => {
        const txt = await browser.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
        return txt.includes('在谈待拍板') || txt.includes('Negotiating') || txt.includes('已排期应收') || txt.includes('Scheduled to collect')
      },
      { timeoutMs: 12_000, intervalMs: 300, label: 'fusion landing ready' },
    )

    const snap1 = await browser.evaluate<{ ok?: boolean; ledgerSignature?: string; asOf?: string }>(`(async () => (await fetch('/deals-butler/snapshot')).json())()`)
    if (!snap1?.ok) throw new Error(`fusion snapshot failed: ${JSON.stringify(snap1)}`)

    // 1. Open blank deals session via sidebar guard and seed v4-valid completed quote turn
    const beforeList = await browser.evaluate(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)
    const beforeIds = new Set(
      Array.isArray(beforeList)
        ? beforeList.map((s) => (s && typeof s === 'object' ? (s as { id?: string }).id : undefined)).filter((id): id is string => Boolean(id))
        : [],
    )
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    const createdSession = await waitFor<{ id: string }>(
      async () => {
        const arr = await browser.evaluate<unknown>(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)
        if (!Array.isArray(arr) || arr.length === 0) return false
        const fresh = arr.find((s): s is { id: string } => Boolean(s && typeof s === 'object' && typeof (s as { id?: unknown }).id === 'string' && !beforeIds.has((s as { id: string }).id)))
        return fresh ?? false
      },
      { timeoutMs: 8000, intervalMs: 150, label: 'new session created after clicking guard' },
    )
    const s1Id = createdSession?.id
    if (!s1Id) throw new Error('no live session created after clicking New Session')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'blank session launcher mounted' })
    const seeded1 = await browser.evaluate<{ ok?: boolean; proj?: { values?: { dealsMatter?: { anchorId?: string } } } }>(`(async () => (await fetch('/e2e-seed?mode=quote_turn&sessionId=${s1Id}&sig=${snap1.ledgerSignature}&asOf=${snap1.asOf}')).json())()`)
    if (!seeded1?.ok || seeded1.proj?.values?.dealsMatter?.anchorId !== 'BJ-2026-1201') {
      throw new Error(`v4 quote seed failed: ${JSON.stringify(seeded1)}`)
    }
    await waitForDom(
      browser.evaluate,
      `Boolean(!document.querySelector('[data-testid="deals-intent-launcher"]') && document.querySelector('[data-testid="deals-header-anchor-capsule"]') && document.querySelector('[data-testid="deals-session-panel-ledger"]'))`,
      { timeoutMs: 8000, intervalMs: 150, label: 'seeded quote session rendered' },
    )

    // 2. Verify active session UI & live SHELL_CSS styling outside .dbt-root
    const activeAudit = await browser.evaluate<{ hasLauncher: boolean; composerDockCount: number; hasHeaderCapsule: boolean; hasDeltaStrip: boolean; hasPanelLedger: boolean; panelHasDuplicateHeading: boolean; panelText: string; cardBorderTop: string | null; headDisplay: string | null; kvDisplay: string | null }>(`(() => {
      const card = document.querySelector('.dbt-tv-card');
      const head = document.querySelector('.dbt-tv-head');
      const kv = document.querySelector('.dbt-kv');
      const panelLedger = document.querySelector('[data-testid="deals-session-panel-ledger"]');
      const panelHtml = panelLedger?.innerHTML ?? '';
      return {
        hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
        composerDockCount: document.querySelectorAll('[data-testid="deals-composer-dock"]').length,
        hasHeaderCapsule: Boolean(document.querySelector('[data-testid="deals-header-anchor-capsule"]')),
        hasDeltaStrip: Boolean(document.querySelector('[data-testid="deals-delta-strip"]')),
        hasPanelLedger: Boolean(panelLedger),
        panelHasDuplicateHeading: /<strong>\\s*(本单账本|Current item ledger|关联会话|Linked threads)\\s*<\\/strong>/.test(panelHtml),
        panelText: panelLedger?.innerText ?? '',
        cardBorderTop: card ? getComputedStyle(card).borderTopWidth : null,
        headDisplay: head ? getComputedStyle(head).display : null,
        kvDisplay: kv ? getComputedStyle(kv).display : null,
      };
    })()`)
    if (activeAudit.hasLauncher) throw new Error('active session with hasTurns=true still rendered blank launcher')
    if (activeAudit.composerDockCount !== 0) throw new Error(`standalone active session should omit duplicate composer dock, got ${activeAudit.composerDockCount}`)
    if (!activeAudit.hasHeaderCapsule || !activeAudit.hasDeltaStrip || !activeAudit.hasPanelLedger) {
      throw new Error(`active session missing fusion elements: ${JSON.stringify(activeAudit)}`)
    }
    if (activeAudit.panelHasDuplicateHeading) throw new Error('panel ledger duplicated section title 本单账本/关联会话')
    if (!activeAudit.panelText.includes('BJ-2026-1201') && !activeAudit.panelText.includes('江北机场')) {
      throw new Error(`panel ledger missing anchored subject: ${activeAudit.panelText}`)
    }
    if (activeAudit.cardBorderTop === '0px' || activeAudit.headDisplay !== 'flex' || activeAudit.kvDisplay !== 'grid') {
      throw new Error(`SHELL_CSS failed to style active session toolview: ${JSON.stringify(activeAudit)}`)
    }
    await browser.screenshot('03-active-quote-session.png')

    // 3. Check mobile 390x844 header capsule right-edge clipping
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 4)
    const capsuleRect = await browser.evaluate<{ right: number } | null>(`document.querySelector('[data-testid="deals-header-anchor-capsule"]')?.getBoundingClientRect().toJSON() ?? null`)
    if (!capsuleRect || capsuleRect.right > 391) {
      throw new Error(`mobile 390px header capsule clipped: ${JSON.stringify(capsuleRect)}`)
    }
    await browser.screenshot('04-mobile-active-capsule-390.png')
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await waitForFrames(browser.evaluate, 4)

    // 4. Hover sidebar session row -> verify HoverCard digest readable contrast on dark background
    const rowPos = await browser.evaluate<{ x: number; y: number } | null>(`(() => {
      const row = [...document.querySelectorAll('[data-row-key^="session:"]')].find((el) => (el.innerText || '').includes('江北机场'));
      if (!row) return null;
      const r = row.getBoundingClientRect();
      return { x: Math.round(r.left + 60), y: Math.round(r.top + r.height / 2) };
    })()`)
    if (!rowPos) throw new Error('sidebar session row for 江北机场 not found')
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rowPos.x, y: rowPos.y })
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-row-hover-digest"]'))`, { timeoutMs: 3000, intervalMs: 100, label: 'sidebar hover digest' })
    const hoverInfo = await browser.evaluate<{ text: string; strongColor: string | null } | null>(`(() => {
      const el = document.querySelector('[data-testid="deals-row-hover-digest"]');
      if (!el) return null;
      const strong = el.querySelector('strong');
      return {
        text: el.innerText,
        strongColor: strong ? getComputedStyle(strong).color : null,
      };
    })()`)
    if (!hoverInfo) throw new Error('sidebar hover digest did not render')
    const lum = parseRgbLuminance(hoverInfo.strongColor ?? '')
    if (lum === null || lum < 0.6) {
      throw new Error(`hover digest contrast too low on dark HoverCard: ${JSON.stringify(hoverInfo)} (luminance=${lum})`)
    }
    await browser.screenshot('05-sidebar-hover-digest.png')
    await browser.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 700, y: 100 })
    await waitForFrames(browser.evaluate, 3)

    // 5. SQLite full-text body search for body-only keyword "BJ-2026-1201"
    await browser.evaluate(`(() => {
      const hdr = document.querySelector('[data-sidebar-workspace-header]');
      const btn = [...(hdr?.querySelectorAll('button') || [])].find((b) => /search|搜索/i.test(b.getAttribute('aria-label') || ''));
      btn?.click();
    })()`)
    await waitForDom(browser.evaluate, `[...document.querySelectorAll('input')].some((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0)`, { timeoutMs: 4000, intervalMs: 100, label: 'sidebar search input' })
    await browser.evaluate(`(() => {
      const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0);
      if (!inp) throw new Error('sidebar search input missing');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'BJ-2026-1201');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    let searchText = ''
    await waitFor(
      async () => {
        searchText = await browser.evaluate<string>(`(() => {
          const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || ''));
          const sb = inp?.closest('[class*="sidebar"], aside, nav') || inp?.parentElement?.parentElement?.parentElement;
          return sb?.innerText ?? '';
        })()`)
        return searchText.includes('8.86%') || searchText.includes('BJ-2026-1201')
      },
      { timeoutMs: 15_000, intervalMs: 250, label: 'SQLite full-text body search' },
    )
    if (!searchText.includes('8.86%') && !searchText.includes('BJ-2026-1201')) {
      throw new Error(`full-text body search did not return assistant snippet for BJ-2026-1201: ${searchText}`)
    }
    await browser.evaluate(`(() => {
      const clearBtn = [...document.querySelectorAll('button')].find((b) => /清除搜索|clear search/i.test(b.getAttribute('aria-label') || ''));
      clearBtn?.click();
    })()`)
    await waitFor(async () => {
      const value = await browser.evaluate(`(() => {
        const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || ''));
        return inp ? (inp.value ?? '') : null;
      })()`)
      return value === '' ? true : null
    }, { timeoutMs: 5000, label: 'sidebar search cleared' })

    // 6. V9 Single-Anchor Nav: header anchor capsule opens rightbar 本单台账 directly; left sidebar 眼前生意 returns to Home with count=1 (not 2!) and matter badge
    await browser.evaluate(`document.querySelector('[data-testid="deals-header-anchor-capsule"]')?.click()`)
    await waitFor(async () => browser.evaluate(
      `Boolean(document.querySelector('[data-testid="deals-dossier-tab"]') && document.querySelector('[data-testid="dossier-subtab-files"]'))`,
    ), { timeoutMs: 5000, label: 'rightbar dossier after header anchor click' })
    await browser.evaluate(`([...document.querySelectorAll('button, [role="button"]')].find((b) => /^(眼前生意|Deals)$/.test((b.textContent || '').trim())))?.click()`)
    await waitFor(async () => browser.evaluate(
      `Boolean(document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText.includes('1 条活跃议题'))`,
    ), { timeoutMs: 5000, label: 'home activity bar after left sidebar single-anchor return' })
    const homeLinked = await browser.evaluate<{ activityText: string | null; badgeText: string | null }>(`({
      activityText: document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText ?? null,
      badgeText: document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.innerText ?? null,
    })`)
    if (!homeLinked.activityText || !homeLinked.activityText.includes('1 条活跃议题')) {
      throw new Error(`Home activity bar count mismatch (expected 1 active): ${JSON.stringify(homeLinked)}`)
    }
    if (!homeLinked.badgeText || !homeLinked.badgeText.includes('1 条核查')) {
      throw new Error(`BJ-2026-1201 reverse badge missing on Home: ${JSON.stringify(homeLinked)}`)
    }

    // 7. Home Quick-Ask -> SmartRouterModal -> forceNew ACTUALLY creates a fresh independent session
    await browser.evaluate(`(() => {
      const inp = document.querySelector('[data-testid="deals-home-quick-ask"] input');
      if (!inp) throw new Error('home quick-ask input missing');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(inp, 'BJ-2026-1201 再算一下820万');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await waitForFrames(browser.evaluate, 2)
    await browser.evaluate(`document.querySelector('[data-testid="deals-home-quick-ask"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-smart-router-modal"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'SmartRouterModal' })
    const modalText = await browser.evaluate<string>(`document.querySelector('[data-testid="deals-smart-router-modal"]')?.innerText ?? ''`)
    if (!modalText) throw new Error('SmartRouterModal did not open for existing anchored quote')
    if (!/口径|As of/.test(modalText) || !modalText.includes('不能接') || !/不混入历史对话|Keep prior context separate/.test(modalText)) {
      throw new Error(`SmartRouterModal missing enriched metadata or secondary subtitle: ${modalText}`)
    }
    await browser.screenshot('06-smart-router-modal.png')

    const beforeNewCount = (await browser.evaluate<unknown[]>(`(async () => (await fetch('/e2e-seed?mode=list')).json())()`)).length
    await browser.evaluate(`(() => {
      const opts = [...document.querySelectorAll('[data-testid="deals-smart-router-modal"] .dbt-router-opt')];
      opts[1]?.click();
    })()`)
    const afterForceNew = await waitFor(async () => {
      const value = await browser.evaluate<{ afterCount: number; draft: string; hasLauncher: boolean }>(`(async () => {
        const list = await (await fetch('/e2e-seed?mode=list')).json();
        const input = document.querySelector('[data-composer-input], textarea');
        return {
          afterCount: list.length,
          draft: input ? (input.value ?? input.innerText ?? '') : '',
          hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
        };
      })()`)
      return value.afterCount > beforeNewCount && value.draft.includes('BJ-2026-1201') && value.hasLauncher ? value : null
    }, { timeoutMs: 8000, label: 'SmartRouter forceNew fresh session' })
    if (afterForceNew.afterCount <= beforeNewCount) {
      throw new Error(`SmartRouter forceNew did not create a new session: before=${beforeNewCount}, after=${afterForceNew.afterCount}`)
    }
    if (!afterForceNew.draft.includes('BJ-2026-1201') || !afterForceNew.hasLauncher) {
      throw new Error(`SmartRouter fresh blank session missing draft or launcher: ${JSON.stringify(afterForceNew)}`)
    }

    // 8. Mutate 报价单.csv -> Refresh Home -> Drift across sidebar row, matter badge, and active session banner
    const quoteCsvPath = join(dataCopy, '报价', '报价单.csv')
    writeFileSync(quoteCsvPath, readFileSync(quoteCsvPath, 'utf8').replace('8800000', '9100000'), 'utf8')
    await browser.evaluate(`([...document.querySelectorAll('button')].find((b) => /眼前生意|Deals|本周三问|This week/.test(b.textContent || '')))?.click()`)
    await waitFor(async () => browser.evaluate(`Boolean(document.querySelector('.dbt-refresh'))`), {
      timeoutMs: 5000,
      label: 'home refresh button after switching back',
    })
    await browser.evaluate(`document.querySelector('.dbt-refresh')?.click()`)
    const driftHome = await waitFor(async () => {
      const value = await browser.evaluate<{ rowDrift: string | null; badgeText: string | null; activityText: string | null }>(`({
        rowDrift: document.querySelector('[data-testid="deals-row-drift"]')?.innerText ?? null,
        badgeText: document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.innerText ?? null,
        activityText: document.querySelector('[data-testid="deals-home-activity-bar"]')?.innerText ?? null,
      })`)
      return value.rowDrift && value.badgeText?.includes('底表变') ? value : null
    }, { timeoutMs: 8000, label: 'home drift indicators after CSV mutation' })
    if (!driftHome.rowDrift || !driftHome.badgeText?.includes('底表变')) {
      throw new Error(`CSV mutation did not trigger drift indicators on Home/sidebar: ${JSON.stringify(driftHome)}`)
    }
    await browser.screenshot('07-home-drift-sidebar.png')

    await browser.evaluate(`document.querySelector('[data-testid="deals-matter-badge-BJ-2026-1201"]')?.click()`)
    const driftSession = await waitFor(async () => {
      const value = await browser.evaluate<{ text: string; primaryBg: string | null }>(`(() => {
        const banner = document.querySelector('[data-testid="deals-drift-banner"]');
        const primaryBtn = banner?.querySelector('.dbt-btn-primary');
        return {
          text: banner?.innerText ?? '',
          primaryBg: primaryBtn ? getComputedStyle(primaryBtn).backgroundColor : null,
        };
      })()`)
      return value.text ? value : null
    }, { timeoutMs: 5000, label: 'drift banner in session' })
    if (!driftSession.text) throw new Error('drift banner missing in drifted session')
    if (driftSession.text.includes(`${snap1.asOf} → ${snap1.asOf}`)) {
      throw new Error(`same-day drift banner repeated identical dates: ${driftSession.text}`)
    }
    if (!driftSession.primaryBg || driftSession.primaryBg === 'rgba(0, 0, 0, 0)' || driftSession.primaryBg === 'transparent') {
      throw new Error(`drift banner .dbt-btn-primary lost background styling: ${JSON.stringify(driftSession)}`)
    }
    await browser.screenshot('08-drifted-session-banner.png')
    await browser.evaluate(`document.querySelector('[data-testid="deals-drift-continue-btn"]')?.click()`)
    const driftDraft = await waitFor(async () => {
      const value = await browser.evaluate<string>(`(() => {
        const el = document.querySelector('[data-composer-input], textarea');
        return el ? (el.value ?? el.innerText ?? '') : '';
      })()`)
      return value.includes('BJ-2026-1201') ? value : null
    }, { timeoutMs: 5000, label: 'drift continue composer prefill' })
    if (!driftDraft.includes('BJ-2026-1201')) {
      throw new Error(`drift banner continue button did not fill composer: ${driftDraft}`)
    }

    // 9. Mobile 390x844 horizontal overflow check on blank deals session Intent Launcher
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'blank intent launcher' })
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 4)
    const mobileLauncher = await browser.evaluate<{ scrollWidth: number; innerWidth: number; hasLauncher: boolean }>(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
    })`)
    if (!mobileLauncher.hasLauncher || mobileLauncher.scrollWidth > 392) {
      throw new Error(`mobile 390x844 blank launcher overflow or missing: ${JSON.stringify(mobileLauncher)}`)
    }
    await browser.screenshot('09-mobile-launcher-390.png')

    // 10. Real Dark Mode pass: WCAG contrast >= 4.5 on primary buttons, expanded ToolView, and narrow-rail search focus
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] })
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await browser.evaluate(`([...document.querySelectorAll('button')].find((b) => /眼前生意|Deals|本周三问|This week/.test(b.textContent || '')))?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('.dbt-quick-ask-bar .dbt-btn-primary'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark mode home' })
    interface ContrastSample { readonly fg: string; readonly bg: string; readonly text?: string }
    const darkHomeButtons = await browser.evaluate<Record<string, ContrastSample | null>>(`(() => {
      const readBtn = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const st = getComputedStyle(el);
        return { fg: st.color, bg: st.backgroundColor, text: el.textContent?.trim() };
      };
      return {
        quickAskPrimary: readBtn('.dbt-quick-ask-bar .dbt-btn-primary'),
      };
    })()`)
    for (const [label, btn] of Object.entries(darkHomeButtons)) {
      if (!btn) throw new Error(`dark mode Home missing ${label}`)
      const ratio = contrastRatio(btn.fg, btn.bg)
      if (ratio === null || ratio < 4.5) {
        throw new Error(`dark mode Home ${label} failed WCAG 4.5:1 contrast: ${JSON.stringify(btn)} (ratio=${ratio?.toFixed(2)})`)
      }
    }
    // Also verify dark-mode primary button inside OPP-1101 DealBriefDrawer meets WCAG >= 4.5:1
    await browser.evaluate(`document.querySelector('[data-testid="v8-deal-card-OPP-1101"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'dark OPP-1101 drawer' })
    const darkDrawerBtn = await browser.evaluate<ContrastSample | null>(`(() => {
      const el = document.querySelector('[data-testid="v8-deal-drawer"] .dbt-btn-primary');
      if (!el) return null;
      const st = getComputedStyle(el);
      return { fg: st.color, bg: st.backgroundColor, text: el.textContent?.trim() };
    })()`)
    if (darkDrawerBtn) {
      const ratio = contrastRatio(darkDrawerBtn.fg, darkDrawerBtn.bg)
      if (ratio === null || ratio < 4.5) {
        throw new Error(`dark mode drawer .dbt-btn-primary failed WCAG 4.5:1 contrast: ${JSON.stringify(darkDrawerBtn)} (ratio=${ratio?.toFixed(2)})`)
      }
    }
    const closedDarkDrawer = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-testid="v8-deal-drawer-close"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!closedDarkDrawer) throw new Error('dark mode drawer missing v8-deal-drawer-close button')
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="v8-deal-drawer"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'dark drawer closed' })
    if (await browser.evaluate(`Boolean(document.querySelector('[data-testid="v8-deal-drawer"]'))`)) {
      throw new Error('dark mode v8-deal-drawer stayed mounted after close click')
    }
    await browser.screenshot('10-dark-home-1440.png')

    // 10.1 Dark mode Blank Launcher with quote paste, eyebrow badges, and /deals-weekly quick pill
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-composer-input], textarea'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark launcher composer' })
    await browser.evaluate(`(() => {
      const el = document.querySelector('[data-composer-input], textarea');
      if (!el) return;
      el.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, '江北机场 850万 质保3年 垫资180天');
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]') || document.querySelector('[data-testid="deals-preflight-preview"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'dark paste preflight' })
    const darkLauncherCheck = await browser.evaluate<{ eyebrows: number; hasQuickLaunch: boolean; hasRoPerm: boolean; hasLedgerDock: boolean; hasHubNav: boolean; hasPasteToSandbox: boolean }>(`({
      eyebrows: document.querySelectorAll('.dbt-starter-eyebrow').length,
      hasQuickLaunch: Boolean(document.querySelector('[data-testid="deals-quick-launch-trigger"]')),
      hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
      hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
      hasHubNav: Boolean(document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')),
      hasPasteToSandbox: Boolean(document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]')),
    })`)
    if (darkLauncherCheck.eyebrows < 1 || !darkLauncherCheck.hasQuickLaunch || !darkLauncherCheck.hasHubNav || darkLauncherCheck.hasRoPerm || darkLauncherCheck.hasLedgerDock) {
      throw new Error(`dark mode launcher V10 cockpit controls invalid: ${JSON.stringify(darkLauncherCheck)}`)
    }
    if (darkLauncherCheck.hasPasteToSandbox) {
      await browser.evaluate(`document.querySelector('[data-testid="deals-paste-to-sandbox-btn"]')?.click()`)
      await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-sandbox-tab"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'deals-sandbox-tab' })
      const sandboxOpen = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-sandbox-tab"]'))`)
      if (!sandboxOpen) throw new Error('Paste-to-Sandbox did not open right-sidebar deals-sandbox tab')
    }
    // 10.1b Live V10 Clean Settings check: standalone Settings modal must NOT contain deals-settings-section or 生意管家 nav item
    const openedSettingsViaNav = await browser.evaluate(`(() => {
      const btn = document.querySelector('[data-slot="sidebar.settings"] button[aria-haspopup="menu"]')
        || document.querySelector('button[aria-haspopup="menu"][aria-label="账号菜单"], button[aria-haspopup="menu"][aria-label="Account menu"]')
        || document.querySelector('[data-slot="sidebar.settings"] button')
        || [...document.querySelectorAll('aside button, [data-slot="sidebar"] button')].find((b) => /更多|More|设置|Settings/i.test(b.textContent || b.getAttribute('aria-label') || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!openedSettingsViaNav) throw new Error('clean Settings check: sidebar Settings/More trigger button not found')
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-shortcut-modal="settings"]') || [...document.querySelectorAll('[role="menuitem"]')].some((el) => /设置|Settings/i.test(el.textContent || '')))`, { timeoutMs: 3000, intervalMs: 100, label: 'settings menu or modal' })
    await browser.evaluate(`(() => {
      const menuItem = [...document.querySelectorAll('[role="menuitem"]')].find((el) => /设置|Settings/i.test(el.textContent || ''))
        || [...document.querySelectorAll('button')].find((el) => /^(设置|Settings)\b/i.test((el.textContent || '').trim()));
      if (menuItem && !document.querySelector('[data-shortcut-modal="settings"]')) menuItem.click();
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-shortcut-modal="settings"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'settings modal open' })
    await waitForFrames(browser.evaluate, 2)
    const settingsAudit = await browser.evaluate<{ hasSection: boolean; hasDealsNav: boolean; navLabels: string[] }>(`(() => {
      const dlg = document.querySelector('[data-shortcut-modal="settings"]');
      const navBtns = dlg ? [...dlg.querySelectorAll('nav button, [role="tab"]')] : [];
      return {
        hasSection: Boolean(dlg?.querySelector('[data-testid="deals-settings-section"]')),
        hasDealsNav: navBtns.some((b) => /生意管家|Business butler|管家设置|Butler Settings|Minke/i.test((b.textContent || '').trim())),
        navLabels: navBtns.map((b) => (b.textContent || '').trim()).filter(Boolean),
      };
    })()`)
    if (settingsAudit.hasSection || settingsAudit.hasDealsNav) {
      throw new Error(`V10 standalone Settings modal must omit deals-butler section: ${JSON.stringify(settingsAudit)}`)
    }
    await browser.screenshot('18-slim-settings-modal.png')
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForDom(browser.evaluate, `!document.querySelector('[data-shortcut-modal="settings"]')`, { timeoutMs: 3000, intervalMs: 80, label: 'settings modal closed' })
    await browser.screenshot('11-dark-launcher-paste.png')

    // 10.2 Dark mode drifted active session: expand BOTH "已完成" and "已调用工具" to verify visible ToolView + DeltaStrip + Drift contrast
    await browser.evaluate(`([...document.querySelectorAll('[data-row-key^="session:"]')].find((el) => (el.innerText || '').includes('江北机场')))?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-drift-banner"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'dark drifted session' })
    await browser.evaluate(`(() => {
      const doneBtn = [...document.querySelectorAll('button')].find((b) => /已完成|Completed/.test(b.textContent || ''));
      doneBtn?.click();
    })()`)
    await waitForDom(browser.evaluate, `[...document.querySelectorAll('button')].some((b) => /已调用工具|Called tools/.test(b.textContent || ''))`, { timeoutMs: 4000, intervalMs: 100, label: 'called tools button' })
    await browser.evaluate(`(() => {
      const toolBtn = [...document.querySelectorAll('button')].find((b) => /已调用工具|Called tools/.test(b.textContent || ''));
      toolBtn?.click();
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('.dbt-tv-card') && document.querySelector('[data-testid="deals-delta-strip"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'expanded toolview and delta strip' })
    const expandedDark = await browser.evaluate<{ cardRect: { w: number; h: number } | null; deltaRect: { w: number; h: number } | null; driftBtn: ContrastSample | null }>(`(() => {
      const card = document.querySelector('.dbt-tv-card');
      const delta = document.querySelector('[data-testid="deals-delta-strip"]');
      const driftBtn = document.querySelector('[data-testid="deals-drift-banner"] .dbt-btn-primary');
      const cr = card ? card.getBoundingClientRect() : null;
      const dr = delta ? delta.getBoundingClientRect() : null;
      return {
        cardRect: cr ? { w: Math.round(cr.width), h: Math.round(cr.height) } : null,
        deltaRect: dr ? { w: Math.round(dr.width), h: Math.round(dr.height) } : null,
        driftBtn: driftBtn ? { fg: getComputedStyle(driftBtn).color, bg: getComputedStyle(driftBtn).backgroundColor } : null,
      };
    })()`)
    if (!expandedDark.driftBtn) throw new Error('dark mode drift banner .dbt-btn-primary missing')
    const driftRatio = contrastRatio(expandedDark.driftBtn.fg, expandedDark.driftBtn.bg)
    if (driftRatio === null || driftRatio < 4.5) {
      throw new Error(`dark mode drift banner button failed WCAG 4.5:1 contrast: ${JSON.stringify(expandedDark.driftBtn)} (ratio=${driftRatio?.toFixed(2)})`)
    }
    if (!expandedDark.cardRect || expandedDark.cardRect.h <= 40 || expandedDark.cardRect.w <= 200) {
      throw new Error(`dark mode expanded .dbt-tv-card not visibly open: ${JSON.stringify(expandedDark)}`)
    }
    if (!expandedDark.deltaRect || expandedDark.deltaRect.h <= 40 || expandedDark.deltaRect.w <= 200) {
      throw new Error(`dark mode expanded delta strip not visibly open: ${JSON.stringify(expandedDark)}`)
    }
    await browser.screenshot('12-dark-expanded-toolview-and-drift.png')

    // 10.3 Narrow-rail sidebar collapse & magnifying glass click expands sidebar and focuses search input (Card 01 AC #3)
    await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /收起侧边栏|collapse sidebar|toggle sidebar/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || ''));
      btn?.click();
    })()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]') && document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]') && document.querySelector('button[aria-label="生意规矩"], button[aria-label="Deal Rules"]') && document.querySelector('button[aria-label="数据助手"], button[aria-label="Data Assistant"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'collapsed rail 4 panellist entries' })
    const railDockCheck = await browser.evaluate(`Boolean(document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]') && document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]') && document.querySelector('button[aria-label="生意规矩"], button[aria-label="Deal Rules"]') && document.querySelector('button[aria-label="数据助手"], button[aria-label="Data Assistant"]'))`)
    if (!railDockCheck) throw new Error('narrow-rail collapsed sidebar missing Scheme A 4 panellist buttons')
    await browser.screenshot('13-dark-collapsed-rail.png')
    const clickedRailSearch = await browser.evaluate(`(() => {
      const btn = [...document.querySelectorAll('button')].find((b) => /搜索会话|search sessions/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || ''));
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedRailSearch) throw new Error('narrow-rail search button not found')
    await waitForDom(
      browser.evaluate,
      `[...document.querySelectorAll('input')].some((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0 && i === document.activeElement)`,
      { timeoutMs: 4000, intervalMs: 100, label: 'rail search expanded and focused' },
    )
    const railSearch = await browser.evaluate<{ inputVisible: boolean; focused: boolean }>(`(() => {
      const inp = [...document.querySelectorAll('input')].find((i) => /search|搜索/i.test(i.placeholder || i.getAttribute('aria-label') || '') && i.getClientRects().length > 0);
      return { inputVisible: Boolean(inp), focused: inp === document.activeElement };
    })()`)
    if (!railSearch.inputVisible || !railSearch.focused) {
      throw new Error(`narrow-rail search did not expand and focus search input: ${JSON.stringify(railSearch)}`)
    }
    await browser.screenshot('14-dark-narrow-rail-search.png')

    // 10.4 Issue 02 Layer A: Zero Boss-Jargon Gate (21 terms) on Layer 1 & Layer 2 + Layer 3 AI Concierge & IT Console
    const BANNED_BOSS_JARGON = [
      'MCP', 'CLI', 'BigInt', '血缘', 'Schema', 'streamable-http', '${credential:',
      '放行', '写拦', '.json', '.csv', 'CRM', '锚点', '全库', '搬迁',
      '实体别名', '跨源仲裁', '缺口 #3A', 'Codex', 'Claude Code', '@deepseek-ai/',
    ]
    const assertNoBossJargon = (text: string, label: string) => {
      const lower = text.toLowerCase()
      for (const term of BANNED_BOSS_JARGON) {
        if (lower.includes(term.toLowerCase())) {
          throw new Error(`${label} leaked banned boss jargon "${term}": ${text.slice(0, 300)}`)
        }
      }
    }
    // Open a clean standalone blank session for Layer 1 check
    await browser.evaluate(`document.querySelector('[data-deals-new-session-guard="standalone"] button')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-intent-launcher"]'))`, { timeoutMs: 5000, intervalMs: 100, label: 'Layer 1 launcher' })
    const l1LauncherText = await browser.evaluate<string>(`document.querySelector('[data-testid="deals-intent-launcher"]')?.innerText ?? ''`)
    assertNoBossJargon(l1LauncherText, 'Layer 1 blank cockpit launcher')

    // Check native `+` menu V10 boss-friendly command items & zero jargon
    await browser.evaluate(`document.querySelector('button[aria-label="添加文件或调用指令"], button[aria-label="Add files or run commands"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-trigger-menu] [role="option"]'))`, { timeoutMs: 5000, intervalMs: 50, label: 'Layer 1 native + menu options' })
    const l1PlusAudit = await browser.evaluate<{ present: boolean; dealsItems: string[] }>(`(() => {
      const menu = document.querySelector('[data-trigger-menu]');
      const opts = menu ? [...menu.querySelectorAll('[role="option"]')].map((o) => (o.textContent || '').trim()) : [];
      const dealsItems = opts.filter((t) => /做一次全盘经营巡检|打开报价底线试算|引用一单商机|Run full business check-in|Open quote margin sandbox|Mention a deal or quote/i.test(t));
      return { present: Boolean(menu), dealsItems };
    })()`)
    if (!l1PlusAudit.present || l1PlusAudit.dealsItems.length < 3) {
      throw new Error(`Layer 1 native + menu missing V10 boss-friendly commands: ${JSON.stringify(l1PlusAudit)}`)
    }
    assertNoBossJargon(l1PlusAudit.dealsItems.join('\n'), 'Layer 1 native + menu deals items')
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForFrames(browser.evaluate, 2)

    // Click left-sidebar 知识地图 -> verify UI/UX 1.0 Knowledge Map panel (hero ring + 5 domains + local hero + collapsed raw lineage, zero jargon, zero overflow)
    const l1DockBtnText = await browser.evaluate<string>(`document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')?.getAttribute('aria-label') ?? ''`)
    assertNoBossJargon(l1DockBtnText, 'Layer 1 left-sidebar 知识地图 nav')
    await browser.evaluate(`document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="knowledge-map-hero"]') && document.querySelector('[data-testid="deals-common-intake"]') && document.querySelector('[data-testid="lineage-card-view"]'))`, { timeoutMs: 4000, intervalMs: 100, label: 'UI/UX 1.0 Knowledge Map panel' })
    const l2Audit = await browser.evaluate<{ hubPresent: boolean; present: boolean; lineagePresent: boolean; hasOldTabs: boolean; rawPathsCollapsed: boolean; hasConnectCta: boolean; overflow: number; text: string }>(`(() => {
      const hub = document.querySelector('[data-testid="deals-config-hub"]');
      const el = document.querySelector('[data-testid="deals-common-intake"]');
      const rawPaths = document.querySelector('[data-testid="lineage-raw-paths"]');
      const overflow = hub ? (hub.scrollWidth - hub.clientWidth) : 999;
      return {
        hubPresent: Boolean(hub),
        present: Boolean(el),
        lineagePresent: Boolean(document.querySelector('[data-testid="lineage-card-view"]')),
        hasOldTabs: Boolean(document.querySelector('[data-testid="config-hub-tab-sources"]')),
        rawPathsCollapsed: Boolean(rawPaths && rawPaths.open === false),
        hasConnectCta: Boolean(document.querySelector('[data-testid="ledger-connect-more-btn"]')),
        overflow,
        text: hub?.innerText ?? '',
      };
    })()`)
    if (!l2Audit.hubPresent || !l2Audit.present || !l2Audit.lineagePresent || l2Audit.hasOldTabs || !l2Audit.rawPathsCollapsed || !l2Audit.hasConnectCta || l2Audit.overflow > 2) {
      throw new Error(`V11 Ledger panel check failed: ${JSON.stringify(l2Audit)}`)
    }
    assertNoBossJargon(l2Audit.text, 'V11 Ledger panel')
    if (l2Audit.text.includes('Notion') || l2Audit.text.includes('Linear')) {
      throw new Error(`Ledger panel must omit Notion/Linear: ${l2Audit.text.slice(0, 300)}`)
    }
    // Dark-mode WCAG >= 4.5 contrast guard on Ledger header refresh and connect CTA
    const darkHubContrast = await browser.evaluate<Record<string, ContrastSample | null>>(`(() => {
      const readStyle = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const parse = (c) => {
          if (!c || (c.indexOf('rgb(') !== 0 && c.indexOf('rgba(') !== 0)) return null;
          const open = c.indexOf('(');
          const close = c.indexOf(')', open);
          if (open < 0 || close < 0) return null;
          const p = c.slice(open + 1, close).split(',').map((v) => parseFloat(v));
          if (p.length < 3 || p.some((v) => Number.isNaN(v))) return null;
          return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
        };
        const layers = [];
        for (let cur = el; cur; cur = cur.parentElement) {
          const c = parse(getComputedStyle(cur).backgroundColor);
          if (c && c.a > 0) {
            layers.push(c);
            if (c.a >= 1) break;
          }
        }
        let out = { r: 255, g: 255, b: 255 };
        for (let i = layers.length - 1; i >= 0; i -= 1) {
          const c = layers[i];
          out = {
            r: c.r * c.a + out.r * (1 - c.a),
            g: c.g * c.a + out.g * (1 - c.a),
            b: c.b * c.a + out.b * (1 - c.a),
          };
        }
        const bg = 'rgb(' + Math.round(out.r) + ', ' + Math.round(out.g) + ', ' + Math.round(out.b) + ')';
        return { fg: getComputedStyle(el).color, bg, text: (el.textContent || '').trim() };
      };
      return {
        refreshBtn: readStyle('[data-testid="deals-ledger-quick-refresh"]'),
        connectBtn: readStyle('[data-testid="ledger-connect-more-btn"]'),
        hubTitle: readStyle('.dbt-hub-title'),
      };
    })()`)
    for (const [k, s] of Object.entries(darkHubContrast)) {
      if (!s) throw new Error(`dark mode Ledger contrast probe missing ${k}`)
      const r = contrastRatio(s.fg, s.bg)
      if (r === null || r < 4.5) {
        throw new Error(`dark mode Ledger ${k} failed WCAG 4.5:1 contrast: ${JSON.stringify(s)} (ratio=${r?.toFixed(2)})`)
      }
    }
    await browser.screenshot('15-layer2-common-intake.png')

    // Click left-sidebar 生意规矩 -> verify Deals Rules panel renders full-width with 0 horizontal overflow
    await browser.evaluate(`document.querySelector('button[aria-label="生意规矩"], button[aria-label="Deal Rules"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="archetype-hub-view"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'archetype-hub-view' })
    const rulesAudit = await browser.evaluate<{ present: boolean; archPresent: boolean; cardCount: number; drawerPresent: boolean; drawerCollapsed: boolean; leaked: string[]; overflow: number }>(`(() => {
      const hub = document.querySelector('[data-testid="deals-config-hub"]');
      const archHub = document.querySelector('[data-testid="archetype-hub-view"]');
      const cardCount = document.querySelectorAll('[data-testid^="archetype-card-"]').length;
      const drawer = document.querySelector('[data-testid="archetype-consultant-drawer"]');
      const banned = ['mcp', 'cli', 'bigint', 'schema', '.json', '.csv', 'crm', 'oauth', 'token', '血缘', 'archetype', 'override'];
      let bossText = '';
      if (archHub) {
        const clone = archHub.cloneNode(true);
        const cloneDrawer = clone.querySelector?.('[data-testid="archetype-consultant-drawer"]');
        if (cloneDrawer && cloneDrawer.remove) cloneDrawer.remove();
        bossText = (clone.textContent || '').toLowerCase();
      }
      const leaked = banned.filter((term) => bossText.includes(term));
      return {
        present: Boolean(document.querySelector('[data-testid="rules-json-preview"]')),
        archPresent: Boolean(archHub),
        cardCount,
        drawerPresent: Boolean(drawer),
        drawerCollapsed: Boolean(drawer && drawer.open === false),
        leaked,
        overflow: hub ? (hub.scrollWidth - hub.clientWidth) : 999,
      };
    })()`)
    if (
      !rulesAudit.present
      || !rulesAudit.archPresent
      || rulesAudit.cardCount !== 7
      || !rulesAudit.drawerPresent
      || !rulesAudit.drawerCollapsed
      || rulesAudit.leaked.length > 0
      || rulesAudit.overflow > 2
    ) {
      throw new Error(`Config Hub Tab 3 rules/archetypes failed or overflowed: ${JSON.stringify(rulesAudit)}`)
    }
    await browser.evaluate(`document.querySelector('[data-testid="archetype-card-trade-epc"]')?.click()`)
    await waitForDom(browser.evaluate, `document.querySelector('[data-testid="archetype-card-trade-epc"]')?.getAttribute('aria-selected') === 'true'`, { timeoutMs: 3000, intervalMs: 50, label: 'trade-epc selected' })
    const tradeSwitchAudit = await browser.evaluate<{ selected: boolean; hasTradeName: boolean; hasCode02: boolean }>(`(() => {
      const card = document.querySelector('[data-testid="archetype-card-trade-epc"]');
      const detail = document.querySelector('[data-testid="archetype-detail-panel"]');
      const text = detail?.innerText ?? '';
      return {
        selected: card?.getAttribute('aria-selected') === 'true',
        hasTradeName: text.includes('设备分销'),
        hasCode02: text.includes('02'),
      };
    })()`)
    if (!tradeSwitchAudit.selected || !tradeSwitchAudit.hasTradeName || !tradeSwitchAudit.hasCode02) {
      throw new Error(`Config Hub Tab 3 card switch to trade-epc failed: ${JSON.stringify(tradeSwitchAudit)}`)
    }

    // Return to Knowledge Map and click "+ 接入办公软件 / 企业系统 →" -> Data Assistant workbench + quiet office connectors
    await browser.evaluate(`document.querySelector('button[aria-label="知识地图"], button[aria-label="Knowledge Map"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="ledger-connect-more-btn"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'ledger-connect-more-btn' })
    await browser.evaluate(`document.querySelector('[data-testid="ledger-connect-more-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="deals-config-bay"] [data-testid="bay-ai-pane"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'bay-ai-pane' })
    const aiPresent = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-bay"] [data-testid="bay-ai-pane"]') && document.querySelector('[data-testid="quiet-office-connectors"]'))`)
    if (!aiPresent) throw new Error('Integrations Connect wizard or quiet office connectors did not open')

    // Secret interception test on real Live Read-Only Wizard (zero fake yonyou_fin proposal card)
    const noFakeProposal = await browser.evaluate(`Boolean(
      document.querySelector('[data-testid="bay-live-wizard"]')
      && document.querySelector('[data-testid="wizard-persisted-controls"]')
      && !document.querySelector('[data-testid="ai-proposal-card"]')
    )`)
    if (!noFakeProposal) throw new Error('Tab 4 must render real Live Read-Only Wizard without fake yonyou_fin proposal card')
    await browser.evaluate(`(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      for (const [sel, val] of [
        ['[data-testid="wizard-server-name"]', 'demo_crm'],
        ['[data-testid="wizard-endpoint-url"]', 'https://example.com/mcp'],
        ['[data-testid="wizard-cred-ref"]', 'sk-live-secret123456'],
      ]) {
        const inp = document.querySelector(sel);
        setter.call(inp, val);
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()`)
    await waitForFrames(browser.evaluate, 2)
    await browser.evaluate(`document.querySelector('[data-testid="wizard-probe-btn"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="ai-secret-error"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'ai-secret-error' })
    const secretBlocked = await browser.evaluate(`Boolean(document.querySelector('[data-testid="ai-secret-error"]'))`)
    if (!secretBlocked) throw new Error('Live Wizard did not block plaintext secret sk-live-secret123456 locally')
    await browser.screenshot('16-layer3-ai-concierge.png')

    // Switch to IT Advanced Console and verify all 4 tabs
    await browser.evaluate(`document.querySelector('[data-testid="bay-perspective-it"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-tab-systems"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'IT console tabs' })
    for (const tabKey of ['systems', 'mapping', 'conflicts', 'firewall'] as const) {
      await browser.evaluate(`document.querySelector('[data-testid="bay-tab-${tabKey}"]')?.click()`)
      await waitForFrames(browser.evaluate, 3)
      const tabText = await browser.evaluate<string>(`document.querySelector('[data-testid="bay-it-pane"]')?.innerText ?? ''`)
      if (tabKey === 'systems' && (!tabText.includes('Notion') || !tabText.includes('Linear'))) {
        throw new Error('IT Console systems tab missing Notion/Linear')
      }
      if (tabKey === 'mapping' && !tabText.includes('1,200')) {
        throw new Error('IT Console mapping tab missing formatted 1,200 dry-run row')
      }
      if (tabKey === 'conflicts' && !tabText.includes('江北机场')) {
        throw new Error('IT Console conflicts tab missing real OPP-1101 conflict')
      }
      if (tabKey === 'firewall') {
        const redteamCollapsed = await browser.evaluate(`(() => {
          const det = document.querySelector('[data-testid="bay-redteam-details"]');
          return Boolean(det && det.open === false);
        })()`)
        if (!redteamCollapsed) throw new Error('IT Console firewall 6 red-team checks must be collapsed by default')
        await browser.evaluate(`document.querySelector('[data-testid="bay-redteam-details"] > summary')?.click()`)
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-redteam-details"]')?.open)`, { timeoutMs: 2000, intervalMs: 50, label: 'redteam details open' })
        const overlayCollapsed = await browser.evaluate<boolean>(`(() => {
          const det = document.querySelector('[data-testid="bay-overlay-details"]');
          return Boolean(det && det.open === false);
        })()`)
        if (!overlayCollapsed) throw new Error('IT Console hardened overlay card must be collapsed by default')
        await browser.evaluate(`document.querySelector('[data-testid="bay-overlay-details"] > summary')?.click()`)
        await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-overlay-details"]')?.open)`, { timeoutMs: 2000, intervalMs: 50, label: 'overlay details open' })
        const expandedFwText = await browser.evaluate<string>(`document.querySelector('[data-testid="bay-it-pane"]')?.innerText ?? ''`)
        if (!expandedFwText.includes('真引擎拦截') || !expandedFwText.includes('dsh-mcp-client') || !expandedFwText.includes('maxInstructionBytes: 1')) {
          throw new Error('IT Console firewall tab missing real-engine label or hardened dsh-mcp-client overlay')
        }
      }
    }
    await browser.screenshot('17-layer3-it-firewall.png')

    // Mobile 390px zero-horizontal-overflow check across all 3 V11 Scheme A panels via mobile 4-tab bottom nav
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
    await waitForFrames(browser.evaluate, 3)
    for (const [tabKey, mobileLabel] of [['sources', '知识地图'], ['rules', '生意规矩'], ['advanced', '数据助手']] as const) {
      await browser.evaluate(`(() => {
        const btn = [...document.querySelectorAll('[data-testid="deals-mobile-bottom-nav"] button')]
          .find((b) => (b.textContent || '').trim() === ${JSON.stringify(mobileLabel)});
        btn?.click();
      })()`)
      await waitForFrames(browser.evaluate, 3)
      if (tabKey === 'advanced') {
        await browser.evaluate(`document.querySelector('[data-testid="bay-tab-mapping"]')?.click()`)
        await waitForFrames(browser.evaluate, 2)
      }
      const mobOverflow = await browser.evaluate<{ tab: string; docOverflow: number; hubOverflow: number }>(`(() => {
        const hub = document.querySelector('[data-testid="deals-config-hub"]');
        return {
          tab: '${tabKey}',
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          hubOverflow: hub ? (hub.scrollWidth - hub.clientWidth) : 999,
        };
      })()`)
      if (mobOverflow.docOverflow > 2 || mobOverflow.hubOverflow > 2) {
        throw new Error(`V11 panel 390px mobile overflow on tab=${tabKey}: ${JSON.stringify(mobOverflow)}`)
      }
    }
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await waitForFrames(browser.evaluate, 3)

    // Connector bundle is absent in this isolated harness (BUG-108): quiet office connectors inside Integrations
    // stay collapsed by default and once expanded, the connect button must be disabled and must not fake-connect.
    await browser.evaluate(`document.querySelector('button[aria-label="数据助手"], button[aria-label="Data Assistant"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="bay-perspective-ai"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'bay-perspective-ai' })
    await browser.evaluate(`document.querySelector('[data-testid="bay-perspective-ai"]')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="quiet-office-connectors"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'quiet-office-connectors' })
    await browser.evaluate(`document.querySelector('[data-testid="quiet-office-connectors"] > summary')?.click()`)
    await waitForDom(browser.evaluate, `Boolean(document.querySelector('[data-testid="intake-toggle-tencent-docs"]'))`, { timeoutMs: 3000, intervalMs: 50, label: 'intake-toggle-tencent-docs' })
    const missingBundleAudit = await browser.evaluate<{ disabled: boolean; label: string }>(`(() => {
      const btn = document.querySelector('[data-testid="intake-toggle-tencent-docs"]');
      return { disabled: Boolean(btn && btn.disabled), label: btn?.textContent ?? '' };
    })()`)
    if (!missingBundleAudit.disabled) throw new Error(`missing connector bundle connect button must be disabled (BUG-108): ${JSON.stringify(missingBundleAudit)}`)
    await browser.evaluate(`document.querySelector('button[aria-label="眼前生意"], button[aria-label="Deals"]')?.click()`)
    await waitForDom(browser.evaluate, `!document.querySelector('[data-testid="deals-config-hub"]')`, { timeoutMs: 3000, intervalMs: 50, label: 'returned from hub' })
    const hubAfterReturn = await browser.evaluate(`Boolean(document.querySelector('[data-testid="deals-config-hub"]'))`)
    if (hubAfterReturn) throw new Error('left-sidebar 眼前生意 did not return from deals-config-hub')
    await browser.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForFrames(browser.evaluate, 2)

    browser.assertCleanRuntime('session-fusion')
    console.log('v2-page-e2e: ok — session-fusion E2E (v4 toolview CSS, capsule 390px clamp, dark hover contrast, SQLite FTS body search, activity count=1, SmartRouter forceNew + metadata, same-day drift banner, mobile launcher, dark mode WCAG>=4.5 + expanded ToolView + narrow-rail search focus + Issue 02 Layer 1/2 21-term zero-jargon + Layer 3 AI Concierge & IT 4-tab console)')
  } finally {
    const cleanupStep = async (label: string, fn: () => unknown) => {
      try {
        await fn()
      } catch (cleanupErr) {
        console.warn(`v2-page-e2e cleanup warning (${label}): ${cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr)}`)
      }
    }
    await cleanupStep('browser.close', () => browser.close())
    await cleanupStep('harness.stop', () => h.harness.stop())
    await cleanupStep('rmDataRoot', () => rmSync(dataRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
    await cleanupStep('rmSeederDir', () => rmSync(seederDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }))
  }
}

async function main() {
  const chromeBinary = chromePath()
  if (!chromeBinary) throw new Error('Chrome not found; set CHROME_PATH')
  const template = createReusableProfile('deals-v2-tpl-', 'v2-e2e-suite')
  try {
    const demoClone = cloneReusableProfile(template, 'deals-v2-demo-')
    try {
      await runDemoAssertions(chromeBinary, demoClone)
    } finally {
      demoClone.cleanup()
    }
    const fusionClone = cloneReusableProfile(template, 'deals-v2-fusion-')
    try {
      await runSessionFusionE2E(chromeBinary, fusionClone)
    } finally {
      fusionClone.cleanup()
    }
  } finally {
    template.cleanup()
  }
}

main().catch((err) => {
  console.error(`v2-page-e2e: failed — ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
})
