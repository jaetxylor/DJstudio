const published = 'https://phase-dj-studio.jaetxylor.chatgpt.site'

function roomCode(value) {
  // Match the room API. Messaging apps can insert non-breaking spaces and dashes.
  const compact = value.replace(/[\s\u200B\u2010-\u2015-]/g, '')
  return /^[a-zA-Z2-9]{6}$/.test(compact) ? compact.toUpperCase() : ''
}

export function parseInvite(value) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!/[?#]/.test(text)) return roomCode(text)
  // Accept a full link or just its search/hash. Never navigate to a pasted URL.
  let url
  try { url = new URL(text, published) } catch { return '' }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
  for (const params of [url.searchParams, new URLSearchParams(url.hash.slice(1))]) {
    for (const [key, raw] of params) {
      if (key.toLowerCase() === 'join') {
        const code = roomCode(raw)
        if (code) return code
      }
    }
  }
  return ''
}

export function inviteLink(origin, code) {
  const room = parseInvite(code)
  if (!room) return ''
  // Preserve the local relay for development. Hosted previews may have
  // temporary access restrictions, so always share the public app address.
  let base = published
  try {
    const url = new URL(origin)
    if (['http:', 'https:'].includes(url.protocol) &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) base = url.origin
  } catch { /* Unavailable or opaque browser origin. */ }
  return base + '/?join=' + room
}
