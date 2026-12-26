/** Shared text sanitization for model-visible labels and bounded reasons. */
export function sanitizeShortLabel(raw: string, maxLen = 80): string {
  const limit = Math.min(raw.length, Math.max(256, maxLen * 16))
  let out = ''
  let i = 0
  while (i < limit) {
    const ch = raw.charCodeAt(i)
    if (ch === 60) { // '<'
      const closeIdx = raw.indexOf('>', i + 1)
      if (closeIdx >= 0 && closeIdx < limit) {
        const innerOpen = raw.indexOf('<', i + 1)
        if (innerOpen >= 0 && innerOpen < closeIdx) {
          // Skip unclosed outer '<' linearly so `<<script>>` strips cleanly.
          i = innerOpen
          continue
        }
        i = closeIdx + 1
        continue
      }
      i += 1
      continue
    }
    if (ch === 62) { // '>'
      i += 1
      continue
    }
    if (ch < 32 || ch === 127) {
      out += ' '
    } else {
      out += raw[i]
    }
    i += 1
  }
  const clean = out.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  let end = maxLen
  const unit = clean.charCodeAt(end - 1)
  if (unit >= 0xD800 && unit <= 0xDBFF) end -= 1
  return clean.slice(0, end)
}

