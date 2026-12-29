#!/usr/bin/env node
/**
 * 5th Pillar Browser Physical Invariants Engine (zero external deps, zero sleep()).
 *
 * Audits 7 deterministic physical invariants across:
 *   - 9 surface classes: Home, DealBriefDrawer, ConfigHub (4 tabs), Blank Hero,
 *     12-turn long active conversation, Decision Desk, Rightbar (dossier/files/
 *     sandbox/guide/evidence split), shared profile mode, and coldstart empty state.
 *   - 4 viewports: 1346x779, 1440x900, 1024x700, 390x844.
 *   - 2 real themes: light + real DSH body[data-ds-dark-theme].
 *
 *   pnpm probe:invariants
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { materializeFixture, type FixtureId } from '../e2e/fixtures.ts'
import {
  evaluateContrastThresholdOracle,
  evaluateEmptySvgOracle,
  evaluateHorizontalOverflowOracle,
  evaluateScrollabilityOracle,
  evaluateViewportAndClipOracle,
  type ScrollabilitySample,
  type SvgIconSample,
  type ViewportAndClipSample,
} from '../e2e/oracles.ts'
import { E2eRecorder } from '../e2e/recorder.ts'
import { createSeededProfile } from '../e2e/seeder.ts'
import {
  createSharedWebProfile,
  openE2eSession,
  startScenarioServer,
  type E2eSession,
  type ReusableProfile,
} from '../e2e/session.ts'
import { cloneReusableProfile } from '../shared/cdp-driver.ts'
import { FAVICON_URL } from '../../packages/dsh-deals-butler/src/client/helpers.ts'
import { redactToken } from '../shared/page-diagnostics.ts'
import { waitFor, waitForFrames } from '../shared/wait-for.ts'

interface SurfaceAuditSpec {
  readonly scrollSelectors?: readonly string[]
  readonly requireScrollOverflow?: boolean
  readonly keySelectors?: readonly string[]
  readonly contrastSelectors?: readonly string[]
  readonly fullDomContrast?: boolean
  readonly checkMobileLayers?: boolean
  readonly requireLightAndDark?: boolean
}

interface SnapshotMini {
  readonly ok?: boolean
  readonly shellMode?: string
  readonly asOf?: string
  readonly ledgerSignature?: string
  readonly dealBoard?: {
    readonly deals?: readonly {
      readonly id?: string
      readonly evidences?: readonly { readonly evidenceId?: string; readonly file?: string }[]
    }[]
  }
}

async function sampleEmptySvgs(session: E2eSession): Promise<readonly SvgIconSample[]> {
  return await session.evaluate<SvgIconSample[]>(`(() => {
    const out = [];
    const svgs = [...document.querySelectorAll('svg')];
    for (const svg of svgs) {
      const style = getComputedStyle(svg);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const r = svg.getBoundingClientRect();
      if (r.width === 0 && r.height === 0 && svg.closest('[hidden], [aria-hidden="true"]')) continue;
      const inPlugin = Boolean(
        svg.closest('[data-testid], [class*="dbt-"], button[aria-label*="眼前"], button[aria-label*="Deals"], [data-panel-id="deals"]')
      );
      if (!inPlugin) continue;
      const primitives = svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse, use').length;
      const btn = svg.closest('button, [data-testid]');
      const label = btn?.getAttribute('data-testid')
        || btn?.getAttribute('aria-label')
        || (typeof svg.className === 'string' ? svg.className : svg.getAttribute('class'))
        || 'plugin-svg';
      out.push({ label: String(label).slice(0, 60), width: r.width, height: r.height, primitiveCount: primitives });
    }
    return out;
  })()`)
}

async function sampleViewportAndClip(
  session: E2eSession,
  selectors: readonly string[],
): Promise<readonly ViewportAndClipSample[]> {
  const out: ViewportAndClipSample[] = []
  for (const selector of selectors) {
    const vp = await session.assertInViewport(selector)
    const clip = vp.present ? await session.assertNotClipped(selector) : { ok: false, clippedBy: 'missing' }
    out.push({
      selector,
      present: vp.present,
      width: vp.width,
      height: vp.height,
      left: vp.left,
      top: vp.top,
      right: vp.right,
      bottom: vp.bottom,
      viewportWidth: vp.viewportWidth,
      viewportHeight: vp.viewportHeight,
      clippedBy: clip.clippedBy,
    })
  }
  return out
}

async function sampleScrollability(
  session: E2eSession,
  selectors: readonly string[],
): Promise<readonly ScrollabilitySample[]> {
  const out: ScrollabilitySample[] = []
  for (const selector of selectors) {
    const metrics = await session.evaluate<{ readonly exists: boolean; readonly scrollTop: number; readonly scrollHeight: number; readonly clientHeight: number }>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { exists: false, scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
      return { exists: true, scrollTop: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
    })()`)
    if (!metrics.exists) {
      throw new Error(`Inv1(scroll): required scroll selector missing: ${selector}`)
    }
    const nearBottom = metrics.scrollHeight > metrics.clientHeight + 8
      && metrics.scrollTop >= metrics.scrollHeight - metrics.clientHeight - 4
    if (nearBottom) {
      const up = await session.wheelScroll(selector, -420)
      const down = await session.wheelScroll(selector, 600)
      out.push({
        selector,
        scrollHeight: down.scrollHeight,
        clientHeight: down.clientHeight,
        before: up.after,
        afterDown: down.after,
        afterUp: up.after,
      })
    } else {
      const down = await session.wheelScroll(selector, 420)
      const up = await session.wheelScroll(selector, -600)
      out.push({
        selector,
        scrollHeight: down.scrollHeight,
        clientHeight: down.clientHeight,
        before: down.before,
        afterDown: down.after,
        afterUp: up.after,
      })
    }
  }
  return out
}

async function auditFullDomContrast(session: E2eSession): Promise<Array<{ readonly sel: string; readonly text: string; readonly ratio: number }>> {
  return await session.evaluate<Array<{ readonly sel: string; readonly text: string; readonly ratio: number }>>(`(() => {
    const isVisible = (el) => {
      if (!el || !(el instanceof Element)) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    };
    const isPluginEl = (el) => Boolean(
      el.closest('[class*="dbt-"], [data-testid^="deals-"], [data-testid^="v8-"], [data-testid^="config-hub"], [data-panel-id="deals"], [data-panel-id="deals-config-hub"]')
    );
    const canvas = document.createElement('canvas');
    canvas.width = 1; canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const parseColor = (s) => {
      const m = /rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?\\)/.exec(s || '');
      if (m) return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
      if (ctx && s && s !== 'transparent') {
        try {
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = '#000';
          ctx.fillStyle = s;
          ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          return { r: d[0], g: d[1], b: d[2], a: Math.round((d[3] / 255) * 1000) / 1000 };
        } catch { return null; }
      }
      return null;
    };
    const composite = (fg, bg) => {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    };
    const effectiveBg = (el) => {
      const stack = [];
      let cur = el;
      while (cur && cur instanceof Element) {
        const bg = parseColor(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0) stack.push(bg);
        if (bg && bg.a >= 0.999) break;
        cur = cur.parentElement;
      }
      const isDark = document.body.hasAttribute('data-ds-dark-theme');
      let acc = isDark ? { r: 21, g: 21, b: 23, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
      for (let i = stack.length - 1; i >= 0; i--) acc = composite(stack[i], acc);
      return acc;
    };
    const lum = (c) => {
      const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const failures = [];
    for (const el of document.querySelectorAll('span, p, h1, h2, h3, h4, button, a, label, strong, small, td, th, li')) {
      if (!isVisible(el) || !isPluginEl(el)) continue;
      if (el.matches(':disabled, [aria-disabled="true"]')) continue;
      const directText = [...el.childNodes].filter((n) => n.nodeType === 3 && (n.textContent || '').trim().length > 0).map((n) => n.textContent.trim()).join(' ');
      if (!directText) continue;
      const st = getComputedStyle(el);
      const fs = parseFloat(st.fontSize) || 14;
      const fw = parseInt(st.fontWeight, 10) || 400;
      const threshold = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3.0 : 4.5;
      const fgRaw = parseColor(st.color);
      if (!fgRaw) continue;
      const bg = effectiveBg(el);
      const fg = fgRaw.a < 0.999 ? composite(fgRaw, bg) : fgRaw;
      const l1 = lum(fg), l2 = lum(bg);
      const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
      if (ratio < threshold) {
        failures.push({ sel: el.getAttribute('data-testid') || el.className.toString().slice(0, 40), text: directText.slice(0, 32), ratio });
      }
    }
    return failures.slice(0, 12);
  })()`)
}

async function auditSurfaceInvariants(
  session: E2eSession,
  surfaceLabel: string,
  spec: SurfaceAuditSpec,
): Promise<void> {
  const failures: string[] = []

  // Inv 1: Overflowing scroll areas must respond to real CDP wheel scroll.
  if (spec.scrollSelectors && spec.scrollSelectors.length > 0) {
    const scrollSamples = await sampleScrollability(session, spec.scrollSelectors)
    const res = evaluateScrollabilityOracle(scrollSamples, 8, {
      requireChecked: true,
      requireOverflow: spec.requireScrollOverflow,
    })
    if (!res.ok) failures.push(`Inv1(scroll): ${res.summary}`)
  }

  // Inv 2: Key inputs / CTAs / return buttons must be in viewport and unclipped.
  if (spec.keySelectors && spec.keySelectors.length > 0) {
    const vpSamples = await sampleViewportAndClip(session, spec.keySelectors)
    const res = evaluateViewportAndClipOracle(vpSamples)
    if (!res.ok) failures.push(`Inv2(viewport/clip): ${res.summary}`)
  }

  // Inv 4: Zero empty <svg> icons.
  const svgSamples = await sampleEmptySvgs(session)
  const svgRes = evaluateEmptySvgOracle(svgSamples)
  if (!svgRes.ok) failures.push(`Inv4(svg): ${svgRes.summary}`)

  // Inv 5: Zero horizontal overflow (+ mobile drawer z-index above bottom nav).
  const ov = await session.checkOverflow()
  let mobileDrawerZ: number | null = null
  let mobileNavZ: number | null = null
  if (spec.checkMobileLayers) {
    const zInfo = await session.evaluate<{ readonly drawerZ: number | null; readonly navZ: number | null }>(`(() => {
      const parseZ = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const n = Number(getComputedStyle(el).zIndex);
        return Number.isFinite(n) ? n : null;
      };
      return {
        drawerZ: parseZ('.dbt-v8-drawer-backdrop'),
        navZ: parseZ('.dbt-mobile-bottom-nav'),
      };
    })()`)
    mobileDrawerZ = zInfo.drawerZ
    mobileNavZ = zInfo.navZ
  }
  const ovRes = evaluateHorizontalOverflowOracle({
    scrollWidth: ov.scrollWidth,
    clientWidth: ov.clientWidth,
    mobileDrawerZ,
    mobileNavZ,
  })
  if (!ovRes.ok) failures.push(`Inv5(overflow/z): ${ovRes.summary}`)

  // Inv 3: Real light + real body[data-ds-dark-theme] WCAG AA >= 4.5:1 contrast.
  if (spec.contrastSelectors && spec.contrastSelectors.length > 0) {
    const lightItems = await session.auditContrast(spec.contrastSelectors)
    const lightRes = evaluateContrastThresholdOracle(lightItems, 4.5)
    if (!lightRes.ok) failures.push(`Inv3(contrast-light): ${lightRes.summary}`)

    if (spec.requireLightAndDark) {
      await session.setColorScheme('dark')
      await waitForFrames(session.evaluate, 2)
      const darkItems = await session.auditContrast(spec.contrastSelectors)
      const darkRes = evaluateContrastThresholdOracle(darkItems, 4.5)
      if (!darkRes.ok) failures.push(`Inv3(contrast-dark): ${darkRes.summary}`)
      await session.setColorScheme('light')
      await waitForFrames(session.evaluate, 2)
    }
  }

  if (spec.fullDomContrast) {
    const lightAll = await auditFullDomContrast(session)
    if (lightAll.length > 0) failures.push(`Inv3(full-dom-light): ${JSON.stringify(lightAll)}`)
    if (spec.requireLightAndDark) {
      await session.setColorScheme('dark')
      await waitForFrames(session.evaluate, 2)
      const darkAll = await auditFullDomContrast(session)
      if (darkAll.length > 0) failures.push(`Inv3(full-dom-dark): ${JSON.stringify(darkAll)}`)
      await session.setColorScheme('light')
      await waitForFrames(session.evaluate, 2)
    }
  }

  if (failures.length > 0) {
    throw new Error(`[${surfaceLabel}] invariant failure(s):\n  - ${failures.join('\n  - ')}`)
  }
  console.log(`  ok - ${surfaceLabel}`)
}

function makeTempRecorder(runBase: string, id: string, fixtureId: FixtureId): E2eRecorder {
  return new E2eRecorder({
    runDir: join(runBase, id),
    runId: id,
    scenarioId: id,
    fixtureId,
    viewport: { width: 1346, height: 779 },
    theme: 'light',
    locale: 'zh',
    inspectorEnabled: false,
    demo: fixtureId !== 'v8-empty',
  })
}

const PROBE_TIMEOUT_SCALE = Math.max(1, Number(process.env.DEALS_PROBE_TIMEOUT_SCALE ?? 1) || 1)
const scaledTimeout = (baseMs: number): number => Math.round(baseMs * PROBE_TIMEOUT_SCALE)

async function waitForMainDealsLoaded(session: E2eSession): Promise<void> {
  await session.waitForReady()
  await session.waitForSelector('[data-testid="v8-deal-board"], [data-testid="v8-day0-coldstart"]', scaledTimeout(25_000))
  await waitForFrames(session.evaluate, 3)
}

async function runStandaloneMatrix(runBase: string, templateProfile: ReusableProfile): Promise<void> {
  const profile = cloneReusableProfile(templateProfile, 'deals-inv-standalone-')
  const dataRoot = mkdtempSync(join(tmpdir(), 'deals-inv-data-'))
  const fixture = materializeFixture('v8-demo', dataRoot)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  try {
    server = await startScenarioServer({ profile, dataDir: fixture.dataDir, demo: true, shellMode: 'standalone', inspector: false })
    session = await openE2eSession({
      url: server.url,
      recorder: makeTempRecorder(runBase, 'standalone', 'v8-demo'),
      home: profile.home,
      profile: profile.profile,
      viewport: { width: 1346, height: 779 },
    })
    await session.navigate(session.url)
    await waitForMainDealsLoaded(session)

    // Verify both V10 sidebar.panellist buttons render non-empty SVG icons.
    const navIconRes = await session.evaluate<SvgIconSample[]>(`(() => {
      const checkBtn = (label, sel) => {
        const btn = document.querySelector(sel);
        if (!btn) return { label, width: 0, height: 0, primitiveCount: 0 };
        const svg = btn.querySelector('svg');
        if (!svg) return { label, width: 0, height: 0, primitiveCount: 0 };
        const r = svg.getBoundingClientRect();
        return { label, width: r.width, height: r.height, primitiveCount: svg.querySelectorAll('path,rect,circle,line,polyline,polygon,ellipse,use').length };
      };
      return [
        checkBtn('sidebar.panellist:deals', 'button[aria-label="眼前生意"], button[aria-label="Deals"]'),
        checkBtn('sidebar.panellist:deals-config-hub', 'button[aria-label="管家设置"], button[aria-label="Butler Settings"]'),
      ];
    })()`)
    const navIconCheck = evaluateEmptySvgOracle(navIconRes)
    if (!navIconCheck.ok) throw new Error(`[sidebar.panellist] ${navIconCheck.summary}`)

    // 1. Home @ 1346x779 (laptop viewport), 1440x900, 1024x700, 390x844 (light + true dark).
    const retiredHomeChecks = await session.evaluate<{ gear: boolean; ledgerDock: boolean; roPerm: boolean }>(`({
      gear: Boolean(document.querySelector('[data-testid="deals-ledger-config-gear"]')),
      ledgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
      roPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
    })`)
    if (retiredHomeChecks.gear || retiredHomeChecks.ledgerDock || retiredHomeChecks.roPerm) {
      throw new Error(`V10 retired Home controls leaked: ${JSON.stringify(retiredHomeChecks)}`)
    }
    await auditSurfaceInvariants(session, 'home@1346x779', {
      keySelectors: ['[data-testid="v8-search-input"]', 'button[aria-label="管家设置"], button[aria-label="Butler Settings"]'],
      contrastSelectors: ['.dbt-v8-title', '.dbt-v8-w-label', '.dbt-v8-pill', '.dbt-v8-urgent-meta'],
      fullDomContrast: true,
      requireLightAndDark: true,
    })

    for (const vp of [
      { w: 1440, h: 900, mobile: false, keys: ['[data-testid="v8-search-input"]'], scroll: [] as readonly string[] },
      { w: 1024, h: 700, mobile: false, keys: ['[data-testid="v8-search-input"]'], scroll: [] as readonly string[] },
      { w: 390, h: 844, mobile: true, keys: ['[data-testid="deals-mobile-bottom-nav"]'], scroll: ['.dbt-scroll'] as readonly string[] },
    ]) {
      await session.setViewport(vp.w, vp.h, vp.mobile)
      await auditSurfaceInvariants(session, `home@${vp.w}x${vp.h}`, {
        scrollSelectors: vp.scroll.length > 0 ? vp.scroll : undefined,
        keySelectors: vp.keys,
        contrastSelectors: ['.dbt-v8-title', '.dbt-v8-w-label'],
      })
    }

    // 2. DealBriefDrawer @ 1346x779 & 390x844 (mobile z-index above bottom nav).
    await session.setViewport(1346, 779, false)
    const firstCardSelector = '[data-testid="v8-deal-card-OPP-1101"]'
    await session.realClick(firstCardSelector)
    await session.waitForSelector('[data-testid="v8-deal-drawer-close"]', 8000)
    await auditSurfaceInvariants(session, 'deal-drawer@1346x779', {
      scrollSelectors: ['.dbt-v8-drawer-body'],
      keySelectors: ['[data-testid="v8-deal-drawer-close"]', '[data-testid="v8-toggle-sandbox-btn"]'],
      contrastSelectors: ['.dbt-v8-drawer-title', '.dbt-v8-drawer-body button'],
      fullDomContrast: true,
      requireLightAndDark: true,
    })
    await session.setViewport(390, 844, true)
    await auditSurfaceInvariants(session, 'deal-drawer@390x844', {
      scrollSelectors: ['.dbt-v8-drawer-body'],
      keySelectors: ['[data-testid="v8-deal-drawer-close"]'],
      checkMobileLayers: true,
      contrastSelectors: ['.dbt-v8-drawer-title', '.dbt-v8-drawer-body button'],
      requireLightAndDark: true,
    })
    await session.setViewport(1346, 779, false)
    await session.realClick('[data-testid="v8-deal-drawer-close"]')
    await waitFor(
      async () => !(await session!.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-drawer-close"]'))`)),
      { timeoutMs: 4000, intervalMs: 100, label: 'drawer closed' },
    )

    // 3. ConfigHub (V10: 3 tabs via left-sidebar 管家设置 / Butler Settings) @ 1346x779 light + true dark.
    await session.realClick('button[aria-label="管家设置"], button[aria-label="Butler Settings"]')
    await session.waitForSelector('[data-testid="deals-config-hub"]', 8000)
    const directReturnBtn = await session.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="config-hub-return-btn"]'))`)
    if (directReturnBtn) throw new Error('V10: direct left-nav entry to 管家设置 must not render config-hub-return-btn')
    // Verify quick-refresh transient .is-done state inside ConfigHub header renders a real SVG checkmark (emptySvg === 0).
    await session.realClick('[data-testid="deals-ledger-quick-refresh"]')
    await waitFor(
      async () => await session!.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-ledger-quick-refresh"].is-done'))`),
      { timeoutMs: 6000, intervalMs: 50, label: 'quick-refresh .is-done transient' },
    )
    const doneSvgs = await sampleEmptySvgs(session)
    const doneSvgRes = evaluateEmptySvgOracle(doneSvgs)
    if (!doneSvgRes.ok) throw new Error(`FIX-02(quick-refresh.is-done): ${doneSvgRes.summary}`)
    interface HubGeometry {
      readonly topbar: { readonly top: number; readonly bottom: number; readonly height: number }
      readonly title: { readonly right: number; readonly top: number; readonly bottom: number }
      readonly refresh: { readonly left: number; readonly top: number; readonly bottom: number; readonly height: number }
      readonly tabs: { readonly top: number; readonly bottom: number; readonly height: number }
      readonly body: { readonly top: number }
      readonly scrollTop: number
      readonly scrollHeight: number
      readonly clientHeight: number
      readonly bayHead: { readonly top: number; readonly bottom: number } | null
      readonly bayPane: { readonly top: number } | null
    }
    const sampleHubGeometry = async (): Promise<HubGeometry> => session!.evaluate<HubGeometry>(`(() => {
      const rect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
      };
      const root = document.querySelector('[data-testid="deals-config-hub"]');
      const topbar = rect('[data-testid="studio-mode-topbar"]');
      const title = rect('.dbt-hub-title');
      const refresh = rect('[data-testid="deals-ledger-quick-refresh"]');
      const tabs = rect('.dbt-hub-tabs');
      const body = rect('.dbt-hub-body');
      const bayHead = rect('.dbt-overlay-head');
      const bayPane = rect('[data-testid="bay-ai-pane"], [data-testid="bay-it-pane"]');
      if (!root || !topbar || !title || !refresh || !tabs || !body) {
        throw new Error('ConfigHub geometry probe missing required element: ' + JSON.stringify({
          root: Boolean(root), topbar: Boolean(topbar), title: Boolean(title),
          refresh: Boolean(refresh), tabs: Boolean(tabs), body: Boolean(body),
        }));
      }
      return {
        topbar: { top: topbar.top, bottom: topbar.bottom, height: topbar.height },
        title: { right: title.right, top: title.top, bottom: title.bottom },
        refresh: { left: refresh.left, top: refresh.top, bottom: refresh.bottom, height: refresh.height },
        tabs: { top: tabs.top, bottom: tabs.bottom, height: tabs.height },
        body: { top: body.top },
        scrollTop: root.scrollTop,
        scrollHeight: root.scrollHeight,
        clientHeight: root.clientHeight,
        bayHead: bayHead ? { top: bayHead.top, bottom: bayHead.bottom } : null,
        bayPane: bayPane ? { top: bayPane.top } : null,
      };
    })()`)
    const hubFailures: string[] = []
    let baseTabsTop: number | null = null
    let baseBodyTop: number | null = null
    for (const tabId of ['sources', 'rules', 'advanced'] as const) {
      if (tabId === 'rules') {
        const scrollCheck = await session.evaluate<{ readonly scrollHeight: number; readonly clientHeight: number; readonly scrollTop: number }>(`(() => {
          const el = document.querySelector('[data-testid="deals-config-hub"]');
          if (!el) throw new Error('ConfigHub root missing before scroll-reset check');
          el.scrollTop = 240;
          return { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight, scrollTop: el.scrollTop };
        })()`)
        if (!(scrollCheck.scrollHeight > scrollCheck.clientHeight && scrollCheck.scrollTop > 0)) {
          throw new Error(`ConfigHub(sources): expected vertical overflow for scroll-reset check, got ${JSON.stringify(scrollCheck)}`)
        }
        // Trigger the tab switch while scrolled down (the tab strip scrolls under the sticky topbar at scrollTop=240).
        await session.evaluate<void>(`(() => {
          const btn = document.querySelector('[data-testid="config-hub-tab-rules"]');
          if (!btn) throw new Error('config-hub-tab-rules missing');
          btn.click();
        })()`)
      } else {
        await session.realClick(`[data-testid="config-hub-tab-${tabId}"]`)
      }
      await waitForFrames(session.evaluate, 2)
      const geom = await sampleHubGeometry()
      if (tabId === 'sources') {
        const refreshCenterY = geom.refresh.top + geom.refresh.height / 2
        const topbarCenterY = geom.topbar.top + geom.topbar.height / 2
        if (geom.refresh.left < geom.title.right) {
          hubFailures.push(`topbar-wrap(sources): refresh.left=${geom.refresh.left.toFixed(1)} < title.right=${geom.title.right.toFixed(1)}`)
        }
        if (Math.abs(refreshCenterY - topbarCenterY) > 12) {
          hubFailures.push(`topbar-valign(sources): |refreshCenterY=${refreshCenterY.toFixed(1)} - topbarCenterY=${topbarCenterY.toFixed(1)}| > 12`)
        }
        const tabGap = geom.tabs.top - geom.topbar.bottom
        if (tabGap < 0 || tabGap > 36) {
          hubFailures.push(`tabs-gap(sources): tabs.top - topbar.bottom = ${tabGap.toFixed(1)} (expected 0..36)`)
        }
        baseTabsTop = geom.tabs.top
        baseBodyTop = geom.body.top
      } else {
        if (tabId === 'rules' && geom.scrollTop !== 0) {
          hubFailures.push(`scroll-reset(rules): expected scrollTop=0 after switching from scrolled sources, got ${geom.scrollTop}`)
        }
        if (baseTabsTop !== null && Math.abs(geom.tabs.top - baseTabsTop) > 2) {
          hubFailures.push(`tabs-y-jump(${tabId}): tabs.top=${geom.tabs.top.toFixed(1)} vs base=${baseTabsTop.toFixed(1)}`)
        }
        if (baseBodyTop !== null && Math.abs(geom.body.top - baseBodyTop) > 2) {
          hubFailures.push(`body-y-jump(${tabId}): body.top=${geom.body.top.toFixed(1)} vs base=${baseBodyTop.toFixed(1)}`)
        }
      }
      if (tabId === 'advanced') {
        const checkBayGap = (label: string, g: HubGeometry) => {
          if (!g.bayHead || !g.bayPane) {
            hubFailures.push(`bay-missing(${label}): bayHead=${Boolean(g.bayHead)} bayPane=${Boolean(g.bayPane)}`)
            return
          }
          const bayGap = g.bayPane.top - g.bayHead.bottom
          if (bayGap > 32) {
            hubFailures.push(`bay-void(${label}): bayPane.top - bayHead.bottom = ${bayGap.toFixed(1)} > 32`)
          }
        }
        checkBayGap('advanced-ai', geom)
        await session.realClick('[data-testid="bay-perspective-it"]')
        await waitForFrames(session.evaluate, 2)
        const itGeom = await sampleHubGeometry()
        if (baseTabsTop !== null && Math.abs(itGeom.tabs.top - baseTabsTop) > 2) {
          hubFailures.push(`tabs-y-jump(advanced-it): tabs.top=${itGeom.tabs.top.toFixed(1)} vs base=${baseTabsTop.toFixed(1)}`)
        }
        if (baseBodyTop !== null && Math.abs(itGeom.body.top - baseBodyTop) > 2) {
          hubFailures.push(`body-y-jump(advanced-it): body.top=${itGeom.body.top.toFixed(1)} vs base=${baseBodyTop.toFixed(1)}`)
        }
        checkBayGap('advanced-it', itGeom)
        await session.realClick('[data-testid="bay-perspective-ai"]')
        await waitForFrames(session.evaluate, 2)
      }
      await auditSurfaceInvariants(session, `config-hub-${tabId}@1346x779`, {
        keySelectors: [`[data-testid="config-hub-tab-${tabId}"]`],
        contrastSelectors: ['.dbt-hub-title', '.dbt-hub-tab'],
        requireLightAndDark: tabId === 'sources' || tabId === 'rules',
      })
    }
    if (hubFailures.length > 0) {
      throw new Error(`ConfigHub Y-axis/topbar invariants failed: ${hubFailures.join('; ')}`)
    }

    // 4. Blank Hero (new session) — diff session IDs before vs after creation (no length-1 assumption).
    const beforeSessions = await session.evaluate<Array<{ readonly id: string }>>(`(async () => {
      const r = await fetch('/e2e-seed?mode=list', { cache: 'no-store' });
      return await r.json();
    })()`)
    const beforeIds = new Set(beforeSessions.map((s) => s.id))
    // Use the guarded sidebar.session.action button (the brand logo button shares aria-label="新建会话" without the guard).
    await session.realClick('[data-deals-new-session-guard="standalone"] button')
    await session.waitForSelector('[data-testid="deals-intent-launcher"], [data-testid="deals-composer-dock"]', scaledTimeout(20_000))
    await auditSurfaceInvariants(session, 'blank-hero@1346x779', {
      keySelectors: ['textarea, [contenteditable="true"]'],
      contrastSelectors: ['.dbt-hero-title, .dbt-starter-eyebrow, .dbt-btn'],
      requireLightAndDark: true,
    })

    // V10: composer must omit dead read-only pill & duplicate Quick button, keep borderless companion button,
    // and open DSH native `+` trigger menu cleanly inside viewport bounds.
    const composerCheck = await session.evaluate<{
      readonly hasRoPerm: boolean
      readonly hasInputPlus: boolean
      readonly companionBorderTransparent: boolean
      readonly hasNativePlus: boolean
    }>(`(() => {
      const comp = document.querySelector('[data-testid="deals-companion-toggle-btn"]');
      const bc = comp ? getComputedStyle(comp).borderTopColor : '';
      const transparent = bc === 'transparent' || bc === 'rgba(0, 0, 0, 0)';
      return {
        hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
        hasInputPlus: Boolean(document.querySelector('[data-testid="deals-input-plus-btn"]')),
        companionBorderTransparent: Boolean(comp && transparent),
        hasNativePlus: Boolean(document.querySelector('button[aria-label="添加文件或调用指令"], button[aria-label="Add files or run commands"]')),
      };
    })()`)
    if (composerCheck.hasRoPerm || composerCheck.hasInputPlus || !composerCheck.companionBorderTransparent || !composerCheck.hasNativePlus) {
      throw new Error(`V10 composer invariant failed: ${JSON.stringify(composerCheck)}`)
    }
    await session.realClick('button[aria-label="添加文件或调用指令"], button[aria-label="Add files or run commands"]')
    await session.waitForSelector('[data-trigger-menu]', 5000)
    await waitForFrames(session.evaluate, 2)
    const popMetrics = await session.evaluate<{ readonly height: number; readonly top: number; readonly bottom: number; readonly vh: number }>(`(() => {
      const el = document.querySelector('[data-trigger-menu]');
      const r = el.getBoundingClientRect();
      return { height: r.height, top: r.top, bottom: r.bottom, vh: window.innerHeight };
    })()`)
    if (popMetrics.height <= 40 || popMetrics.top < 0 || popMetrics.bottom > popMetrics.vh + 1) {
      throw new Error(`V10(native + menu): invalid geometry ${JSON.stringify(popMetrics)}`)
    }
    await session.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`)
    await waitForFrames(session.evaluate, 2)

    // 5. Seed 12-turn long active conversation (quote + audit + turn-12 action card + drift banner).
    const snapRes = await session.fetchSnapshot<SnapshotMini>()
    const asOf = snapRes.payload?.asOf || '2026-12-20'
    const firstEv = snapRes.payload?.dealBoard?.deals?.flatMap((d) => d.evidences ?? []).find((e) => typeof e.evidenceId === 'string' && e.evidenceId)
    const afterSessions = await session.evaluate<Array<{ readonly id: string }>>(`(async () => {
      const r = await fetch('/e2e-seed?mode=list', { cache: 'no-store' });
      return await r.json();
    })()`)
    const targetSession = afterSessions.find((s) => !beforeIds.has(s.id)) ?? afterSessions[afterSessions.length - 1]
    if (!targetSession?.id) throw new Error('long_thread seed: no newly created session found')
    const evParams = firstEv?.evidenceId
      ? `&evidenceId=${encodeURIComponent(firstEv.evidenceId)}&evidenceFile=${encodeURIComponent(firstEv.file ?? '销售/报价单.csv')}`
      : ''
    const seedRes = await session.evaluate<{ readonly ok: boolean; readonly error?: string }>(`(async () => {
      const r = await fetch('/e2e-seed?mode=long_thread&turns=12&sessionId=' + encodeURIComponent(${JSON.stringify(targetSession.id)}) + '&sig=stale-sig-drift&asOf=' + encodeURIComponent(${JSON.stringify(asOf)}) + ${JSON.stringify(evParams)}, { cache: 'no-store' });
      return await r.json();
    })()`)
    if (!seedRes.ok) throw new Error(`long_thread seed failed: ${seedRes.error ?? 'unknown'}`)

    // Reload active conversation and verify Inv 7: NOT kicked back to Home panel!
    await session.reload()
    await waitFor(
      async () => await session!.evaluate<boolean>(`(document.body?.innerText || '').includes('第 12 轮只读复核结论')`),
      { timeoutMs: scaledTimeout(25_000), intervalMs: 200, label: 'reloaded 12-turn conversation visible' },
    )
    const kickedHome = await session.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="v8-deal-board"]'))`)
    if (kickedHome) throw new Error('Inv7(reload): active 12-turn conversation was hijacked back to Home on reload')
    console.log('  ok - reload-keeps-active-conversation')

    // Dynamically find the actual scrollable thread container from the deepest matching text node.
    const threadScrollClass = await session.evaluate<string | null>(`(() => {
      const matches = [...document.querySelectorAll('div, p, span, li')].filter((el) => (el.textContent || '').includes('第 12 轮只读复核结论'));
      const marker = matches[matches.length - 1];
      if (!marker) return null;
      for (let cur = marker.parentElement; cur && cur !== document.body; cur = cur.parentElement) {
        const cs = getComputedStyle(cur);
        if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 50) {
          cur.setAttribute('data-inv-thread-scroll', '1');
          return '[data-inv-thread-scroll="1"]';
        }
      }
      return null;
    })()`)
    if (!threadScrollClass) {
      throw new Error('Inv1(scroll): 12-turn conversation has no overflowing scrollable ancestor')
    }
    await session.waitForSelector('.dbt-ac-card', 8000)
    await auditSurfaceInvariants(session, 'long-thread-12-turns@1346x779', {
      scrollSelectors: [threadScrollClass],
      requireScrollOverflow: true,
      keySelectors: ['textarea, [contenteditable="true"]'],
      contrastSelectors: ['.dbt-ac-card .dbt-btn', '.dbt-ac-card .dbt-btn-primary', '.dbt-tv-card'],
      requireLightAndDark: true,
    })

    // 6. Decision Desk (决策研判) via real CDP click + real wheel scroll + composer in viewport.
    await waitFor(
      async () => await session!.evaluate<boolean>(`(() => {
        const el = [...document.querySelectorAll('button, [role="tab"]')]
          .find((node) => /^(决策研判|Decision desk)$/i.test((node.textContent || '').trim()));
        if (!el) return false;
        el.setAttribute('data-inv-desk-tab', '1');
        return true;
      })()`),
      { timeoutMs: 8000, intervalMs: 150, label: 'Decision Desk tab button mounted' },
    )
    await session.realClick('[data-inv-desk-tab="1"]')
    await session.waitForSelector('[data-testid="deals-session-desk"]', 8000)
    const hasOverlayAttr = await session.evaluate<boolean>(`Boolean(document.querySelector('[data-testid="deals-session-desk"][data-conversation-composer-overlay]'))`)
    if (!hasOverlayAttr) throw new Error('Inv7(desk): Decision Desk missing data-conversation-composer-overlay')
    await auditSurfaceInvariants(session, 'decision-desk@1346x779', {
      scrollSelectors: ['[data-testid="deals-session-desk"]'],
      keySelectors: ['textarea, [contenteditable="true"]'],
      contrastSelectors: ['.dbt-desk-kpi-val', '.dbt-desk-card'],
      requireLightAndDark: true,
    })

    // Switch back to chat via real CDP click so Rightbar can be opened cleanly.
    const chatTabTagged = await session.evaluate<boolean>(`(() => {
      const el = [...document.querySelectorAll('button, [role="tab"]')]
        .find((node) => /^(对话|Chat)$/i.test((node.textContent || '').trim()));
      if (!el) return false;
      el.setAttribute('data-inv-chat-tab', '1');
      return true;
    })()`)
    if (!chatTabTagged) throw new Error('Inv7(desk): could not locate Chat tab button')
    await session.realClick('[data-inv-chat-tab="1"]')
    await waitForFrames(session.evaluate, 2)

    // 7. Rightbar: ALL 5 sub-surfaces (dossier, files, guide, sandbox, evidence-split) — fail loud on missing trigger.
    const toggleSel = '[data-testid="deals-companion-toggle-btn"]'
    await session.waitForSelector(toggleSel, 6000)
    await session.realClick(toggleSel)
    await session.waitForSelector('[data-testid="deals-dossier-tab"]', 6000)
    await waitFor(
      async () => (await session!.assertInViewport('[data-testid="dossier-subtab-files"]')).ok,
      { timeoutMs: 2500, intervalMs: 100, label: 'rightbar dossier settled in viewport' },
    )
    // FIX-05: assert rightbar controls never overflow past window.innerWidth.
    const rbOverflow = await session.evaluate<Array<{ readonly label: string; readonly right: number; readonly vw: number }>>(`(() => {
      const vw = window.innerWidth;
      const out = [];
      for (const el of document.querySelectorAll('[data-testid="deals-dossier-tab"] button, [data-testid="deals-dossier-tab"] a')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 1) out.push({ label: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30), right: Math.round(r.right), vw });
      }
      return out;
    })()`)
    if (rbOverflow.length > 0) throw new Error(`FIX-05(rightbar-overflow): ${JSON.stringify(rbOverflow)}`)
    await auditSurfaceInvariants(session, 'rightbar-dossier@1346x779', {
      scrollSelectors: ['.dbt-dossier-scroll'],
      contrastSelectors: ['.dbt-dossier'],
      fullDomContrast: true,
      requireLightAndDark: true,
    })

    await session.realClick('[data-testid="dossier-subtab-files"]')
    await session.waitForSelector('[data-testid="dossier-business-files"]', 5000)
    await auditSurfaceInvariants(session, 'rightbar-files@1346x779', {
      scrollSelectors: ['.dbt-dossier-scroll'],
      contrastSelectors: ['[data-testid="dossier-business-files"]'],
    })

    // Rightbar evidence split (open an evidence tab from visible dossier ledger `原文` button, verify split button, realClick)
    await session.realClick('[data-testid="dossier-subtab-ledger"]')
    await session.waitForSelector('.dbt-dossier-switcher', 5000)
    const evBtnTagged = await session.evaluate<boolean>(`(() => {
      const pickVisible = () => [...document.querySelectorAll('[data-testid="deals-dossier-tab"] button.dbt-evidence-btn, [data-testid="dossier-bottom-dock"] button')]
        .find((node) => {
          const r = node.getBoundingClientRect();
          const text = (node.textContent || '').trim();
          return r.width > 0 && r.height > 0 && (node.classList.contains('dbt-evidence-btn') || /原文|Original/i.test(text));
        });
      const existing = pickVisible();
      if (existing) { existing.setAttribute('data-inv-open-ev', '1'); return true; }
      return false;
    })()`)
    if (!evBtnTagged) {
      const chipTagged = await session.evaluate<boolean>(`(() => {
        const chip = [...document.querySelectorAll('.dbt-dossier-switcher button')]
          .find((node) => /BJ-|OPP-/.test((node.textContent || '').trim()) && node.getBoundingClientRect().width > 0);
        if (!chip) return false;
        chip.setAttribute('data-inv-ev-chip', '1');
        return true;
      })()`)
      if (!chipTagged) throw new Error('Inv7(rightbar-evidence-split): could not locate quote/deal switcher chip in dossier')
      await session.realClick('[data-inv-ev-chip="1"]')
      await waitForFrames(session.evaluate, 2)
      const evAfterChip = await session.evaluate<boolean>(`(() => {
        const btn = [...document.querySelectorAll('[data-testid="deals-dossier-tab"] button.dbt-evidence-btn, [data-testid="dossier-bottom-dock"] button')]
          .find((node) => {
            const r = node.getBoundingClientRect();
            const text = (node.textContent || '').trim();
            return r.width > 0 && r.height > 0 && (node.classList.contains('dbt-evidence-btn') || /原文|Original/i.test(text));
          });
        if (!btn) return false;
        btn.setAttribute('data-inv-open-ev', '1');
        return true;
      })()`)
      if (!evAfterChip) throw new Error('Inv7(rightbar-evidence-split): could not locate visible openOriginal button in dossier')
    }
    await session.evaluate<void>(`document.querySelector('[data-inv-open-ev="1"]')?.scrollIntoView({ block: 'center' })`)
    await waitFor(
      async () => (await session!.assertInViewport('[data-inv-open-ev="1"]')).ok,
      { timeoutMs: 2500, intervalMs: 100, label: 'evidence button settled in viewport' },
    )
    await session.realClick('[data-inv-open-ev="1"]')
    await session.waitForSelector('[data-testid="evidence-split-original-btn"]', 6000)
    await waitFor(
      async () => (await session!.assertInViewport('[data-testid="evidence-split-original-btn"]')).ok,
      { timeoutMs: 2500, intervalMs: 100, label: 'evidence-split-original-btn in viewport' },
    )
    await auditSurfaceInvariants(session, 'rightbar-evidence-split@1346x779', {
      scrollSelectors: ['.dbt-sidebar-evidence'],
      keySelectors: ['[data-testid="evidence-split-original-btn"]'],
      contrastSelectors: ['[data-testid="evidence-split-original-btn"]'],
    })
    await session.realClick('[data-testid="evidence-split-original-btn"]')
    await waitForFrames(session.evaluate, 2)

    // Rightbar guide (`+` New tab)
    const addTabSel = 'button[aria-label="新标签页"], button[aria-label="New tab"]'
    await session.waitForSelector(addTabSel, 5000)
    await waitFor(
      async () => (await session!.assertInViewport(addTabSel)).ok,
      { timeoutMs: 2500, intervalMs: 100, label: 'rightbar add-tab button in viewport' },
    )
    await session.realClick(addTabSel)
    await session.waitForSelector('[data-testid="deals-companion-guide"]', 6000)
    await auditSurfaceInvariants(session, 'rightbar-guide@1346x779', {
      scrollSelectors: ['.dbt-companion-guide'],
      keySelectors: ['[data-guide-card="sandbox"]'],
      contrastSelectors: ['[data-testid="deals-companion-guide"]'],
      requireLightAndDark: true,
    })

    // Rightbar sandbox (opened by replacing guide card)
    await session.realClick('[data-guide-card="sandbox"]')
    await session.waitForSelector('[data-testid="deals-sandbox-tab"]', 6000)
    await auditSurfaceInvariants(session, 'rightbar-sandbox@1346x779', {
      scrollSelectors: ['.dbt-sidebar-sandbox'],
      contrastSelectors: ['[data-testid="deals-sandbox-tab"] button', '[data-testid="deals-sandbox-tab"]'],
      requireLightAndDark: true,
    })

    // Inv 6: Verify runtime stayed completely clean through all real clicks & scrolls.
    session.runtimeGuard.assertClean('interaction-invariants-standalone')
    console.log('  ok - runtime-clean-after-real-clicks')
  } catch (error) {
    if (session) {
      const issues = session.runtimeGuard.list()
      const text = await session.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      const snap = await session.fetchSnapshot<SnapshotMini>().catch(() => null)
      console.error(redactToken(`DIAGNOSTIC(standalone): issues=${JSON.stringify(issues.slice(0, 8))} consoleTail=${JSON.stringify(session.recorder.consoleTail(10))} snapStatus=${snap?.status ?? 'none'} shellMode=${snap?.payload?.shellMode ?? 'none'} body=${JSON.stringify(text.slice(0, 300))}`))
    }
    throw error
  } finally {
    if (session) await session.close()
    if (server) await server.stop()
    profile.cleanup()
    try { rmSync(dataRoot, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

async function runColdstartCheck(runBase: string, templateProfile: ReusableProfile): Promise<void> {
  const profile = cloneReusableProfile(templateProfile, 'deals-inv-empty-')
  const dataRoot = mkdtempSync(join(tmpdir(), 'deals-inv-empty-data-'))
  const fixture = materializeFixture('v8-empty', dataRoot)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  try {
    server = await startScenarioServer({ profile, dataDir: fixture.dataDir, demo: false, shellMode: 'standalone', inspector: false })
    session = await openE2eSession({
      url: server.url,
      recorder: makeTempRecorder(runBase, 'coldstart', 'v8-empty'),
      home: profile.home,
      profile: profile.profile,
      viewport: { width: 1346, height: 779 },
    })
    await session.navigate(session.url)
    await waitForMainDealsLoaded(session)
    const homeText = await session.evaluate<string>('document.body?.innerText ?? ""')
    const leaked = ['演示数据', '2026Q4', '2026-12-18', 'BJ-2026-1201', 'OPP-1102'].filter((s) => homeText.includes(s))
    if (leaked.length > 0) throw new Error(`Inv7(coldstart): empty-dir home leaked demo strings: ${leaked.join(', ')}`)
    await auditSurfaceInvariants(session, 'coldstart@1346x779', {
      contrastSelectors: ['[data-testid="v8-day0-coldstart"] h1, [data-testid="v8-day0-coldstart"] h2, [data-testid="v8-day0-coldstart"] button'],
      requireLightAndDark: true,
    })
    // Empty-dir New Session launcher zero demo leakage (absorbed from v2-page-e2e).
    const clickedNew = await session.evaluate<boolean>(`(() => {
      const btn = document.querySelector('[data-deals-new-session-guard="standalone"] button');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedNew) throw new Error('Inv7(coldstart): empty-dir New Session guard button missing')
    await session.waitForSelector('[data-testid="deals-launcher-coldstart"]', 6000)
    const coldLauncher = await session.evaluate<string>(`document.querySelector('[data-testid="deals-launcher-coldstart"]')?.innerText ?? ''`)
    const coldLeaked = ['江北机场', '岚山港', '宁海化工', 'BJ-2026-1201', 'OPP-1102'].filter((s) => coldLauncher.includes(s))
    if (coldLeaked.length > 0) throw new Error(`Inv7(coldstart): empty-dir launcher leaked demo names: ${coldLeaked.join(', ')}`)
    console.log('  ok - coldstart-launcher-zero-demo-leak')
    session.runtimeGuard.assertClean('interaction-invariants-coldstart')
  } catch (error) {
    if (session) {
      const issues = session.runtimeGuard.list()
      const text = await session.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      const snap = await session.fetchSnapshot<SnapshotMini>().catch(() => null)
      console.error(redactToken(`DIAGNOSTIC(coldstart): issues=${JSON.stringify(issues.slice(0, 8))} consoleTail=${JSON.stringify(session.recorder.consoleTail(10))} snapStatus=${snap?.status ?? 'none'} shellMode=${snap?.payload?.shellMode ?? 'none'} body=${JSON.stringify(text.slice(0, 300))}`))
    }
    throw error
  } finally {
    if (session) await session.close()
    if (server) await server.stop()
    profile.cleanup()
    try { rmSync(dataRoot, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

async function runSharedIsolationCheck(runBase: string): Promise<void> {
  const profile = createSharedWebProfile('deals-inv-shared-')
  const dataRoot = mkdtempSync(join(tmpdir(), 'deals-inv-shared-data-'))
  const fixture = materializeFixture('v8-demo', dataRoot)
  let server: Awaited<ReturnType<typeof startScenarioServer>> | undefined
  let session: E2eSession | undefined
  try {
    server = await startScenarioServer({ profile, dataDir: fixture.dataDir, demo: true, shellMode: 'shared', inspector: false })
    session = await openE2eSession({
      url: server.url,
      recorder: makeTempRecorder(runBase, 'shared', 'v8-demo'),
      home: profile.home,
      profile: profile.profile,
      viewport: { width: 1346, height: 779 },
    })
    await session.navigate(session.url)
    await session.waitForReady()
    const snap = await session.fetchSnapshot<SnapshotMini>()
    if (snap.payload?.shellMode !== 'shared') {
      throw new Error(`shared mode returned shellMode=${String(snap.payload?.shellMode)}`)
    }
    const hijack = await session.evaluate<{
      readonly title: string
      readonly iconHrefs: readonly string[]
      readonly hasGuard: boolean
      readonly hasBoardHome: boolean
      readonly hasBrandOverride: boolean
    }>(`({
      title: document.title || '',
      iconHrefs: [...document.querySelectorAll('link[rel="icon"]')].map((el) => el.getAttribute('href') || ''),
      hasGuard: Boolean(document.querySelector('[data-deals-new-session-guard]')),
      hasBoardHome: Boolean(document.querySelector('[data-testid="v8-deal-board"]')),
      hasBrandOverride: Boolean(document.querySelector('[data-testid="deals-brand-mark"], [data-testid="deals-brand-name"]')),
    })`)
    if (hijack.title.includes('生意管家') || hijack.title.includes('Business butler')) {
      throw new Error(`Inv7(shared): hijacked document.title=${hijack.title}`)
    }
    if (hijack.iconHrefs.includes(FAVICON_URL)) {
      throw new Error(`Inv7(shared): hijacked favicon=${JSON.stringify(hijack.iconHrefs)}`)
    }
    if (hijack.hasGuard || hijack.hasBoardHome || hijack.hasBrandOverride) {
      throw new Error(`Inv7(shared): leaked standalone UI ${JSON.stringify(hijack)}`)
    }
    // New Session -> Standard preset isolation (absorbed from v2-page-e2e).
    const clickedSharedNew = await session.evaluate<boolean>(`(() => {
      const btn = document.querySelector('button[aria-label="新建会话"], button[aria-label="New session"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`)
    if (!clickedSharedNew) throw new Error('Inv7(shared): New Session button not found')
    await waitFor(
      async () => {
        const text = await session!.evaluate<string>('document.body?.innerText ?? ""')
        return text.includes('标准模式') || text.includes('Standard')
      },
      { timeoutMs: 6000, intervalMs: 150, label: 'shared standard preset loaded' },
    )
    const afterNew = await session.evaluate<{
      readonly hasLauncher: boolean
      readonly hasComposerDock: boolean
      readonly hasLedgerDock: boolean
      readonly hasRoPerm: boolean
      readonly hasCommonIntake: boolean
      readonly hasConfigBay: boolean
      readonly hasConfigGear: boolean
      readonly hasHubNav: boolean
    }>(`({
      hasLauncher: Boolean(document.querySelector('[data-testid="deals-intent-launcher"]')),
      hasComposerDock: Boolean(document.querySelector('[data-testid="deals-composer-dock"]')),
      hasLedgerDock: Boolean(document.querySelector('[data-testid="deals-ledger-dock"]')),
      hasRoPerm: Boolean(document.querySelector('[data-testid="deals-readonly-permission-badge"]')),
      hasCommonIntake: Boolean(document.querySelector('[data-testid="deals-common-intake"]')),
      hasConfigBay: Boolean(document.querySelector('[data-testid="deals-config-bay"]')),
      hasConfigGear: Boolean(document.querySelector('[data-testid="deals-ledger-config-gear"]')),
      hasHubNav: Boolean(document.querySelector('button[aria-label="管家设置"], button[aria-label="Butler Settings"]')),
    })`)
    if (afterNew.hasLauncher || afterNew.hasComposerDock || afterNew.hasLedgerDock || afterNew.hasRoPerm || afterNew.hasCommonIntake || afterNew.hasConfigBay || afterNew.hasConfigGear || afterNew.hasHubNav) {
      throw new Error(`Inv7(shared): leaked deals slots into standard session: ${JSON.stringify(afterNew)}`)
    }
    session.runtimeGuard.assertClean('interaction-invariants-shared')
    console.log('  ok - shared-zero-hijack-and-standard-session@1346x779')
  } catch (error) {
    if (session) {
      const issues = session.runtimeGuard.list()
      const text = await session.evaluate<string>('document.body?.innerText ?? ""').catch(() => '')
      const snap = await session.fetchSnapshot<SnapshotMini>().catch(() => null)
      console.error(redactToken(`DIAGNOSTIC(shared): issues=${JSON.stringify(issues.slice(0, 8))} consoleTail=${JSON.stringify(session.recorder.consoleTail(10))} snapStatus=${snap?.status ?? 'none'} shellMode=${snap?.payload?.shellMode ?? 'none'} body=${JSON.stringify(text.slice(0, 300))}`))
    }
    throw error
  } finally {
    if (session) await session.close()
    if (server) await server.stop()
    profile.cleanup()
    try { rmSync(dataRoot, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

async function main(): Promise<void> {
  const startedAt = Date.now()
  const runBase = mkdtempSync(join(tmpdir(), 'deals-inv-runs-'))
  const templateProfile = createSeededProfile('deals-inv-tpl-', 'deals-inv-tpl')
  try {
    await runStandaloneMatrix(runBase, templateProfile)
    await runColdstartCheck(runBase, templateProfile)
    await runSharedIsolationCheck(runBase)
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(`interaction-invariants: ok — 7 physical invariants across 9 surface classes (including 5 rightbar sub-surfaces), 4 viewports, light + body[data-ds-dark-theme] (${elapsedSec}s)`)
  } finally {
    templateProfile.cleanup()
    try { rmSync(runBase, { recursive: true, force: true }) } catch { /* ignore */ }
  }
}

main().catch((error) => {
  console.error(`interaction-invariants: failed — ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
})
