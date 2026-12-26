/**
 * Reusable LLM-free DSH session seeder for E2E scenarios (`probes/e2e/`).
 *
 * Installs a tiny temporary Cordis plugin bundle inside `os.tmpdir()` (never
 * inside the repository) into an isolated harness profile. The bundle exposes
 * `GET /e2e-seed` (`auth: 'required'`) to list sessions and append realistic
 * `deals_quote` / `deals_audit_workflow` tool turns directly to v4 session logs.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { REPO_ROOT, tailRedacted } from '../shared/runtime-fixture.ts'
import { createReusableProfile, type ReusableProfile } from './session.ts'

export interface SeededProfile extends ReusableProfile {
  readonly seederDir: string
}

const SEEDER_PLUGIN_SOURCE = `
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
          // DSH sessionProjections.getProjections returns { asOfSeq, values, meta }:
          // expose the flat client-view values this seeder's callers consume.
          proj: ctx.sessionProjections.getProjections(s, ['agentPreset', 'dealsMatter', 'dealsCanvas', 'dealsAudit']).values,
        }))), { headers: { 'content-type': 'application/json' } });
      }
      const targetId = url.searchParams.get('sessionId') || list[list.length - 1]?.id;
      const session = list.find(s => s.id === targetId);
      if (!session) {
        return new Response(JSON.stringify({ ok: false, error: 'no session' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        });
      }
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
        } else if (mode === 'audit_turn') {
          const callId = 'call_e2e_audit_' + randomUUID().slice(0, 6);
          session.append('turn/start', { turn: 2 });
          session.append('user/message', {
            id: 'msg_u_' + randomUUID().slice(0, 8),
            role: 'user',
            createdAt: now,
            source: { kind: 'user' },
            content: [{ type: 'text', text: '启动江北机场固定包干双岗核查' }],
          }, { surfaceOp: 'append' });
          session.append('step/start', { turn: 2, step: 1 });
          session.append('tool/call', {
            turn: 2, step: 1, callId, name: 'deals_audit_workflow',
            arguments: JSON.stringify({ workflowId: 'wf-fixed-delivery-sow-audit', dealId: 'OPP-1101' }),
          });
          session.append('tool/result', {
            turn: 2, step: 1,
            message: {
              id: 'msg_t_' + randomUUID().slice(0, 8),
              role: 'tool',
              createdAt: now + 10,
              source: { kind: 'tool', callId },
              toolCallId: callId,
              content: [{ type: 'text', text: 'wf-fixed-delivery-sow-audit 核查完成：不能接（毛利低于底线）' }],
            },
            meta: {
              schemaVersion: 2,
              kind: 'workflow-audit',
              callId,
              workflowId: 'wf-fixed-delivery-sow-audit',
              title: '固定包干范围与毛利双岗核查',
              mode: 'live',
              status: 'completed',
              verdict: '不能接',
              archetypeId: 'fixed-delivery',
              dealId: 'OPP-1101',
              dealTitle: '江北机场智慧运维一期',
              customer: '江北机场',
              asOf,
              quarter: '2026Q4',
              ledgerSignature: sig,
              dataDir: '',
              evidenceRouteCompatible: true,
              headline: '江北机场固定包干双岗核查完成：真实毛利 8.86% 低于底线 12.00%',
              humanApprovalNeeded: false,
              steps: [
                {
                  stepId: 'scope-review',
                  roleId: 'delivery-lead',
                  titleZh: '交付范围核查',
                  titleEn: 'Scope review',
                  kind: 'llm-subagent',
                  wave: 1,
                  status: 'passed',
                  attempts: 1,
                  allowedEvidenceScopes: ['opportunity', 'quote'],
                  checks: [
                    {
                      checkId: 'sow-clarity',
                      phase: 'exit',
                      labelZh: '范围边界已书面确认',
                      labelEn: 'SOW boundary confirmed',
                      lockLevel: 'policy',
                      severity: 'warn',
                      passed: false,
                      action: 'downgrade',
                      detail: '范围边界字段为「否」',
                    },
                  ],
                },
                {
                  stepId: 'host-judge',
                  roleId: 'host-calculator',
                  titleZh: '确定性算账判定',
                  titleEn: 'Deterministic judge',
                  kind: 'host-deterministic',
                  wave: 2,
                  status: 'passed',
                  attempts: 1,
                  allowedEvidenceScopes: ['quote'],
                  checks: [
                    {
                      checkId: 'floor-margin',
                      phase: 'exit',
                      labelZh: '毛利率不低于底线',
                      labelEn: 'Margin meets floor',
                      lockLevel: 'invariant',
                      severity: 'blocker',
                      passed: false,
                      action: 'reject',
                      detail: '8.86% < 12.00%',
                    },
                  ],
                },
              ],
              gateSummary: {
                total: 2,
                passed: 0,
                retried: 0,
                downgraded: 1,
                escalated: 0,
                blocked: 1,
                invariantTotal: 1,
                policyTotal: 1,
              },
              clarifyQuestions: [],
              evidenceChips: [],
            },
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 2, step: 1 });
          session.append('step/start', { turn: 2, step: 2 });
          session.append('assistant/message', {
            turn: 2, step: 2,
            message: {
              id: 'msg_a_' + randomUUID().slice(0, 8),
              role: 'assistant',
              createdAt: now + 20,
              source: { kind: 'model', provider: 'deepseek-official', model: 'deepseek-chat' },
              content: [{ type: 'text', text: '双岗核查已完成，可在「决策研判」视图查看范围与毛利门禁明细。' }],
            },
            stream: [],
          }, { surfaceOp: 'append' });
          session.append('step/end', { turn: 2, step: 2 });
          session.append('turn/end', { turn: 2, reason: { kind: 'completed' } });
          await ctx.sessions.flush(session);
        }
      } catch (err) {
        return new Response(JSON.stringify({ ok: false, error: String(err) }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      }
      const proj = ctx.sessionProjections.getProjections(session, ['agentPreset', 'dealsMatter', 'dealsCanvas', 'dealsAudit']);
      return new Response(JSON.stringify({ ok: true, sessionId: session.id, proj }), {
        headers: { 'content-type': 'application/json' },
      });
    },
  }));
}
`

export function createSeededProfile(prefix = 'deals-e2e-seeded-', profileName = 'deals-e2e-seeded'): SeededProfile {
  const base = createReusableProfile(prefix, profileName)
  const seederDir = mkdtempSync(join(tmpdir(), 'deals-e2e-seeder-pkg-'))
  try {
    writeFileSync(join(seederDir, 'package.json'), JSON.stringify({
      name: '@local/e2e-deals-seeder',
      version: '0.0.1',
      type: 'module',
      exports: { '.': './index.js' },
      engines: { dsh: '^0.3.0-rc.4', node: '>=24.22.3' },
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    }, null, 2), 'utf8')
    writeFileSync(
      join(seederDir, 'cordis.patch.yml'),
      '- insert:\n    - id: e2e-deals-seeder\n      name: \'@local/e2e-deals-seeder\'\n',
      'utf8',
    )
    writeFileSync(join(seederDir, 'index.js'), SEEDER_PLUGIN_SOURCE, 'utf8')
    const res = spawnSync('dsh', ['plugin', '--profile', base.profile, 'add', `file:${seederDir}`], {
      cwd: REPO_ROOT,
      env: base.env,
      encoding: 'utf8',
    })
    if (res.status !== 0) {
      throw new Error(`Failed to install e2e-deals-seeder:\n${tailRedacted(`${res.stdout}\n${res.stderr}`)}`)
    }
  } catch (error) {
    base.cleanup()
    try { rmSync(seederDir, { recursive: true, force: true }) } catch { /* ignore */ }
    throw error
  }
  return {
    ...base,
    seederDir,
    cleanup: () => {
      base.cleanup()
      try { rmSync(seederDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }) } catch { /* ignore */ }
    },
  }
}
