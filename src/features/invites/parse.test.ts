import { describe, expect, it } from 'vitest'
import { INVITE_TEMPLATE, parseInvites } from './parse'

describe('parseInvites', () => {
  it('reads the template', () => {
    const r = parseInvites(INVITE_TEMPLATE)
    expect(r.rows.map((x) => [x.email, x.full_name])).toEqual([
      ['ada.obi@example.com', 'Ada Obi'],
      ['chidi.okafor@example.com', 'Chidi Okafor'],
    ])
  })

  it('reads a plain column, lowercases, trims and drops duplicates', () => {
    const r = parseInvites('  A@x.com \nb@x.com\n\nA@X.com')
    expect(r.rows.map((x) => x.email)).toEqual(['a@x.com', 'b@x.com'])
    expect(r.duplicates).toBe(1)
  })

  it('reads "Name <email>" lines and a Gmail style To: field', () => {
    expect(parseInvites('Ada Obi <ada@x.com>').rows[0]).toMatchObject({ email: 'ada@x.com', full_name: 'Ada Obi' })
    const many = parseInvites('ada@x.com, "Obi, Chidi" <chidi@x.com>; tunde@x.com')
    expect(many.rows.map((x) => x.email)).toEqual(['ada@x.com', 'chidi@x.com', 'tunde@x.com'])
  })

  it('reports lines without a usable email', () => {
    const r = parseInvites('ada@x.com\nnot an email\nbroken@gmail')
    expect(r.rows).toHaveLength(1)
    expect(r.invalid.map((i) => i.line)).toEqual([2, 3])
  })

  it('handles headers in any order, first/last name columns, tabs and semicolons', () => {
    expect(parseInvites('Name\tEmail Address\nAda Obi\tada@x.com').rows[0]).toMatchObject({ full_name: 'Ada Obi', email: 'ada@x.com' })
    expect(parseInvites('first name;last name;email\nAda;Obi;ada@x.com').rows[0]).toMatchObject({ full_name: 'Ada Obi' })
    expect(parseInvites('Email,Name\r\nada@x.com,"Obi, Ada"\r\n').rows[0]!.full_name).toBe('Obi Ada')
  })

  it('returns nothing for empty input', () => {
    expect(parseInvites('  \n ').rows).toEqual([])
  })
})
