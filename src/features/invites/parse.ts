/**
 * Turns whatever a person pastes (a column of emails, "Name <email>" lines, a Gmail "To:" field, or a CSV/Excel export
 * with an email column) into a clean list. Pure functions, no network.
 */
export interface InviteRow {
  email: string
  full_name: string
  line: number
}
export interface InviteParse {
  rows: InviteRow[]
  /** Lines that contained text but no usable email address. */
  invalid: { line: number; text: string }[]
  duplicates: number
}

const EMAIL_RE = /[^\s,;<>"'()[\]]+@[^\s,;<>"'()[\]]+\.[A-Za-z]{2,}/g
const strict = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cleanName = (s: string) => s.replace(/[<>"'(),;]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)

function splitCells(line: string, delim: string): string[] {
  const out: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === delim) {
      out.push(cell)
      cell = ''
    } else cell += c
  }
  out.push(cell)
  return out.map((c) => c.trim())
}

export function parseInvites(input: string): InviteParse {
  const lines = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const rows: InviteRow[] = []
  const invalid: InviteParse['invalid'] = []
  const seen = new Set<string>()
  let duplicates = 0

  const add = (email: string, name: string, line: number) => {
    const e = email.trim().toLowerCase()
    if (!strict.test(e)) {
      invalid.push({ line, text: email })
      return
    }
    if (seen.has(e)) {
      duplicates++
      return
    }
    seen.add(e)
    rows.push({ email: e, full_name: cleanName(name), line })
  }

  // A header row (first non-empty line that names an email column) switches to column mode.
  const firstIdx = lines.findIndex((l) => l.trim() !== '')
  const first = firstIdx >= 0 ? lines[firstIdx]! : ''
  const delim = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ','
  const header = splitCells(first, delim).map((h) => h.toLowerCase().replace(/[\s_-]+/g, ''))
  const emailCol = header.findIndex((h) => ['email', 'emailaddress', 'mail'].includes(h))
  if (firstIdx >= 0 && emailCol >= 0 && !first.includes('@')) {
    const nameCol = header.findIndex((h) => ['name', 'fullname'].includes(h))
    const firstCol = header.findIndex((h) => ['firstname', 'first'].includes(h))
    const lastCol = header.findIndex((h) => ['lastname', 'last', 'surname'].includes(h))
    lines.slice(firstIdx + 1).forEach((raw, i) => {
      if (!raw.trim()) return
      const cells = splitCells(raw, delim)
      const name =
        nameCol >= 0 ? (cells[nameCol] ?? '') : [cells[firstCol] ?? '', cells[lastCol] ?? ''].join(' ')
      add(cells[emailCol] ?? '', name, firstIdx + i + 2)
    })
    return { rows, invalid, duplicates }
  }

  lines.forEach((raw, i) => {
    const text = raw.trim()
    if (!text) return
    const found = text.match(EMAIL_RE) ?? []
    if (found.length === 0) {
      invalid.push({ line: i + 1, text: text.slice(0, 60) })
    } else if (found.length === 1) {
      add(found[0]!, text.replace(found[0]!, ''), i + 1)
    } else {
      found.forEach((e) => add(e, '', i + 1))
    }
  })
  return { rows, invalid, duplicates }
}

export const INVITE_TEMPLATE = `email,full_name
ada.obi@example.com,Ada Obi
chidi.okafor@example.com,Chidi Okafor
`
