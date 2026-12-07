function timestampSeconds(label) {
  const values = label.split(':').map(Number)
  if (values.at(-1) >= 60 || (values.length === 3 && values[1] >= 60)) return null
  const seconds = values.reduce((total, value) => total * 60 + value, 0)
  return Number.isSafeInteger(seconds) ? seconds : null
}

function timestampLink(label, seconds) {
  return {
    type: 'link',
    raw: label,
    href: `#video-t=${seconds}`,
    title: null,
    text: label,
    tokens: [{ type: 'text', raw: label, text: label }],
  }
}

/** Only transform prose tokens; code and existing links must retain their original meaning. */
export function linkTimestampTokens(tokens) {
  let literalDepth = 0
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token.type === 'html') {
      for (const match of token.raw.matchAll(/<(\/?)(?:a|code|pre)\b[^>]*>/gi)) {
        literalDepth = Math.max(0, literalDepth + (match[1] ? -1 : 1))
      }
      continue
    }
    if (literalDepth || ['link', 'image', 'code', 'codespan', 'escape'].includes(token.type))
      continue
    if (token.tokens) linkTimestampTokens(token.tokens)
    else if (token.type === 'text' && !token.escaped) {
      const parts = []
      let cursor = 0
      const timestamps = /\[(\d+:\d{2}(?::\d{2})?)(?:(\s*[-–—]\s*)(\d+:\d{2}(?::\d{2})?))?\]/g
      for (const match of token.text.matchAll(timestamps)) {
        const [, startLabel, separator, endLabel] = match
        const start = timestampSeconds(startLabel)
        const end = endLabel ? timestampSeconds(endLabel) : null
        if (start === null || (endLabel && (end === null || end < start))) continue
        if (match.index > cursor)
          parts.push({ ...token, text: token.text.slice(cursor, match.index) })
        parts.push(timestampLink(startLabel, start))
        if (endLabel) {
          parts.push(
            { type: 'text', raw: separator, text: separator },
            timestampLink(endLabel, end),
          )
        }
        cursor = match.index + match[0].length
      }
      if (parts.length) {
        if (cursor < token.text.length) parts.push({ ...token, text: token.text.slice(cursor) })
        tokens.splice(index, 1, ...parts)
        index += parts.length - 1
      }
    }
    if (token.type === 'list') token.items.forEach((item) => linkTimestampTokens(item.tokens))
    if (token.type === 'table') {
      for (const cell of [...token.header, ...token.rows.flat()]) linkTimestampTokens(cell.tokens)
    }
  }
  return tokens
}
