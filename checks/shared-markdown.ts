/**
 * Shared CommonMark fenced code block state machine for `checks/`.
 * Supports both backtick (```) and tilde (~~~) fences with >= opening length,
 * up to 3 leading spaces, and refuses to treat single-line inline backtick
 * spans (e.g. ```inline```) as opening fences.
 */

export function linesOutsideFences(text: string): string[] {
  let fenceChar = ''
  let fenceLen = 0
  return String(text).replace(/\r\n?/g, '\n').split('\n').filter((line) => {
    const trimmed = line.replace(/^ {0,3}/, '')
    if (fenceChar === '') {
      const open = /^(`{3,}|~{3,})/.exec(trimmed)
      if (open) {
        const char = open[1][0]
        const len = open[1].length
        // Per CommonMark, info strings of backtick fences cannot contain backticks.
        if (char === '`' && trimmed.slice(len).includes('`')) {
          return true
        }
        fenceChar = char
        fenceLen = len
        return false
      }
      return true
    }
    const close = /^(`{3,}|~{3,})[ \t]*$/.exec(trimmed)
    if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
      fenceChar = ''
      fenceLen = 0
    }
    return false
  })
}

export function stripFencedCode(text: string): string {
  return linesOutsideFences(text).join('\n')
}
