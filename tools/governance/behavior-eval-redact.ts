/**
 * Shared secret/path redaction leaf for behavior-eval reports, live runner,
 * compare CLI, and failure-ingestion bundles.
 *
 * Reuses `redactErrorText` and `detectPlaintextSecret` from the engine without
 * duplicating secret regex catalogs or violating `tools/ !-> probes/`.
 */
import { homedir } from 'node:os'
import { detectPlaintextSecret } from '../../packages/dsh-deals-butler/src/engine/guard-policy.ts'
import { redactErrorText } from '../../packages/dsh-deals-butler/src/engine/schema-boundary.ts'

const PEM_BLOCK_RE = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi
const TOKEN_QUERY_RE = /token=[^\s&"']+/gi
const ENV_SECRET_RE = /\b([A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|CREDENTIAL)|api_key|password|secret|token)\s*=\s*[^\s&"']+/gi
const UNREDACTED_ENV_SECRET_RE = /\b(?:[A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|CREDENTIAL)|api_key|password|secret|token)\s*=\s*(?!<redacted>|\[REDACTED_SECRET\])[^\s&"']+/i
const UNREDACTED_TOKEN_RE = /token=(?!<redacted>|\[REDACTED_SECRET\])[^\s&"']+/i
const UNREDACTED_PEM_RE = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/i

export function redactSecrets(text: string): string {
  let out = redactErrorText(String(text ?? ''))
    .replace(PEM_BLOCK_RE, '<redacted-pem>')
    .replace(TOKEN_QUERY_RE, 'token=<redacted>')
    .replace(ENV_SECRET_RE, '$1=<redacted>')

  const home = homedir()
  if (typeof home === 'string' && home.length > 1) {
    out = out.replaceAll(home, '<HOME>')
    const normalizedHome = home.replaceAll('\\', '/')
    if (normalizedHome !== home) {
      out = out.replaceAll(normalizedHome, '<HOME>')
    }
  }
  return out
}

export function hasResidualSecret(text: string): boolean {
  const value = String(text ?? '')
  return detectPlaintextSecret(value)
    || UNREDACTED_PEM_RE.test(value)
    || UNREDACTED_TOKEN_RE.test(value)
    || UNREDACTED_ENV_SECRET_RE.test(value)
}
