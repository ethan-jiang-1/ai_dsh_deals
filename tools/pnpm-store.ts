/**
 * pnpm store pin shared by the harness and its probes.
 *
 * The DSH workspace-write sandbox cannot write ~/Library/pnpm/store; pnpm
 * then falls back to a project-local store and rejects node_modules that were
 * linked from the other store (ERR_PNPM_UNEXPECTED_STORE). Pinning one
 * repo-local store makes setup/start/probe behave the same in and out of the
 * sandbox. pnpm 11 reads its settings from pnpm_config_* environment variables.
 */
import { join } from 'node:path'

export function repoPnpmStoreDir(repoRoot: string): string {
  return join(repoRoot, '.pnpm-store')
}

export function repoPnpmStoreEnv(repoRoot: string): { pnpm_config_store_dir: string } {
  return { pnpm_config_store_dir: repoPnpmStoreDir(repoRoot) }
}
