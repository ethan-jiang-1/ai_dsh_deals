/**
 * Zero-import leaf module enforcing exam-word hygiene on model-visible
 * prompts, skills, archetypes, and workspaces.
 *
 * Kept dependency-free so static gates (`checks/rules/bundle.ts` and
 * `checks/rules/archetypes.ts`) never pull `packages/dsh-deals-butler/src/engine/*`
 * into `checks/verify.ts` at module-load time.
 */

const INVISIBLE_FORMAT_RE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g
const EXAM_WORD_EN_RE = /(?:^|[^A-Za-z])(eval|evals|evaluation|test|tests|testing|judge|judging|experiment|experiments|rubric|rubrics|score|scoring|compare|comparison|benchmark|benchmarks|candidate|candidates|arena)(?=$|[^A-Za-z])/i
const EXAM_WORD_ZH_RE = /(评\s*测|考\s*场|打\s*分|对\s*照\s*实\s*验|裁\s*判|盲\s*评|盲\s*测|基\s*准\s*测\s*试|基\s*准\s*题|评\s*估\s*表|对\s*照\s*组|实\s*验\s*组)/

export function normalizeForCheck(raw: string): string {
  return raw.normalize('NFKC').replace(INVISIBLE_FORMAT_RE, '')
}

export function assertNoExamWords(text: string, label: string): void {
  const clean = normalizeForCheck(text)
  const enMatch = EXAM_WORD_EN_RE.exec(clean)
  if (enMatch) {
    throw new Error(`exam word detected in ${label}: "${enMatch[1]}"`)
  }
  const zhMatch = EXAM_WORD_ZH_RE.exec(clean)
  if (zhMatch) {
    throw new Error(`exam word detected in ${label}: "${zhMatch[1]}"`)
  }
}
