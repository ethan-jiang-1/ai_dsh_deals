/**
 * Pure helpers for E2E dual-track oracles. They live outside runner.ts so the
 * "EN chrome has no Chinese" and "data may itself be Chinese" rules can be
 * tested without launching a browser.
 */

const CJK_RUN = /[\u4e00-\u9fff]+/g
const CJK_TEST = /[\u4e00-\u9fff]/

export function cjkTokens(text: string): string[] {
  return text.match(CJK_RUN) ?? []
}

/**
 * Business data (deal names, customers, notes) is allowed to be Chinese in an
 * English UI. Mask those observed data values before counting UI chrome leaks.
 */
export function residualCjkTokens(text: string, dataValues: Iterable<string | null | undefined>): string[] {
  const values = [...new Set(
    [...dataValues].filter((value): value is string =>
      typeof value === 'string' && value.trim() !== '' && CJK_TEST.test(value)),
  )].sort((a, b) => b.length - a.length)
  let masked = text
  for (const value of values) masked = masked.split(value).join(' ')
  return cjkTokens(masked)
}
