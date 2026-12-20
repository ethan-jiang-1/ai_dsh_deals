/**
 * GCB-05: isPathInside() builds its prefix as `${root}${sep}`. For root="/" the
 * prefix becomes "//", so every child path is classified outside the filesystem
 * root. With the session workspace at "/" the read boundary denies all reads
 * (and deals_* dataDir containment rejects everything) even though the paths
 * are inside the allowed workspace.
 *
 * Run from repo root: node runtime/hunt/guard-config-boundary/GCB-05-ispathinside-root.ts
 * Exit 1 = "/" reports its own descendants as outside and the guard denies them.
 */
import { isPathInside } from '../../../../packages/dsh-deals-butler/src/engine/safe-path.ts'
import { createReadBoundaryGuard } from '../../../../packages/dsh-deals-butler/src/tools/tooling.ts'

const root = '/'
const insideChild = '/tmp'
console.log('isPathInside("/", "/") =', isPathInside(root, root))
console.log('isPathInside("/", "/tmp") =', isPathInside(root, insideChild))
console.log('isPathInside("/tmp", "/tmp/x") =', isPathInside('/tmp', '/tmp/x'))

const guard = createReadBoundaryGuard({ workingDirectory: { get: () => '/' } }, { dataDir: '/' })
const decision = guard({ name: 'read', arguments: { file_path: 'tmp' }, agent: { session: {} } })
console.log('guard workspace="/" read "tmp" decision:', JSON.stringify(decision))

if (isPathInside('/', '/tmp') === false && decision !== undefined) {
  console.error('REPRO GCB-05: root workspace has all descendants classified outside because root+sep is "//"')
  process.exitCode = 1
} else {
  console.log('NOT REPRODUCED under this environment')
}
