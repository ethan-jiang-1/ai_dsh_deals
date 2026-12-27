/**
 * Shared strict organic-workspace file traversal and zero-exam-word checks
 * (including `.xlsx` headers and rows via the real engine reader).
 * Strictly zero explicit `any` and zero external dependencies.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { readXlsxTable } from '../../packages/dsh-deals-butler/src/engine/xlsx.ts'
import { assertNoExamWords } from './exam-words.ts'

const BINARY_EXTS = new Set(['.xls', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.zip', '.zstd'])

export function collectFilesStrict(root: string): string[] {
  const out: string[] = []
  const stack = [root]
  while (stack.length > 0) {
    const dir = stack.pop()!
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isSymbolicLink()) {
        throw new Error(`symlink forbidden inside organic workspace: ${relative(root, full)}`)
      }
      if (entry.isDirectory()) stack.push(full)
      else if (entry.isFile()) out.push(full)
      else throw new Error(`unsupported non-regular entry in organic workspace: ${relative(root, full)}`)
    }
  }
  return out
}

export function verifyWorkspaceNoExamWords(workspaceDir: string, prompt: string, labelPrefix: string): void {
  assertNoExamWords(prompt, `prompt:${labelPrefix}`)
  assertNoExamWords(workspaceDir, `workspaceDir:${labelPrefix}`)
  for (const file of collectFilesStrict(workspaceDir)) {
    const rel = relative(workspaceDir, file)
    assertNoExamWords(rel, `path:${labelPrefix}:${rel}`)
    const ext = extname(file).toLowerCase()
    if (ext === '.xlsx') {
      const parsedXlsx = readXlsxTable(readFileSync(file))
      assertNoExamWords(parsedXlsx.headers.join('\n'), `xlsx-headers:${labelPrefix}:${rel}`)
      for (const rec of parsedXlsx.records) {
        assertNoExamWords(rec.values.join('\t'), `xlsx-row:${labelPrefix}:${rel}:${rec.rowNumber}`)
      }
    } else if (!BINARY_EXTS.has(ext)) {
      assertNoExamWords(readFileSync(file, 'utf8'), `content:${labelPrefix}:${rel}`)
    }
  }
}
