import { describe, expect, it } from 'vitest'
import {
  CSV_TEMPLATE,
  OUTLINE_TEMPLATE,
  hasErrors,
  parseCourse,
  parseCsv,
  parseOutline,
  totalLessons,
  totalQuestions,
} from './parse'

describe('parseOutline', () => {
  it('parses the shipped template with no errors', () => {
    const r = parseOutline(OUTLINE_TEMPLATE)
    expect(hasErrors(r)).toBe(false)
    expect(r.modules.map((m) => m.title)).toEqual(['How the web works', 'HTML and accessibility'])
    expect(totalLessons(r.modules)).toBe(4)
    expect(totalQuestions(r.modules)).toBe(1)
    const first = r.modules[0]!
    expect(first.description).toBe('A short tour of browsers, servers and requests.')
    expect(first.lessons[0]).toMatchObject({ type: 'video', minutes: 10 })
    expect(first.lessons[1]).toMatchObject({ type: 'text', text: expect.stringContaining('Write or paste') })
    expect(first.assignment).toMatchObject({ type: 'quiz', pass_mark: 70, max_attempts: 2 })
    expect(first.assignment!.questions[0]).toMatchObject({ correct_index: 1, options: ['A response', 'A request', 'A certificate'] })
    expect(r.modules[1]!.assignment).toMatchObject({ type: 'submission', pass_mark: 60 })
    expect(r.modules[1]!.assignment!.instructions).toMatch(/keyboard/)
  })

  it('reports a quiz question with no correct option as an error', () => {
    const r = parseOutline('# M one\n## Quiz: Check\nQ: Pick\n- [ ] a\n- [ ] b')
    expect(hasErrors(r)).toBe(true)
    expect(r.issues.some((i) => /correct option/.test(i.message))).toBe(true)
  })

  it('rejects two correct options and a second assignment in one module', () => {
    const r = parseOutline('# M one\n## Quiz: A one\nQ: x\n- [x] a\n- [x] b\n## Project: Another\nDo it')
    expect(r.issues.filter((i) => i.severity === 'error').length).toBe(2)
  })

  it('warns, but does not block, when a link or text is missing', () => {
    const r = parseOutline('# Module\n## Video: No link yet\n## Text: Empty reading')
    expect(hasErrors(r)).toBe(false)
    expect(r.issues.filter((i) => i.severity === 'warning')).toHaveLength(2)
  })

  it('flags a link that is not http(s) and bad minutes', () => {
    const r = parseOutline('# Module\n## Video: Clip | youtube.com/x | 5000')
    expect(r.issues.map((i) => i.message).join(' ')).toMatch(/http/)
    expect(r.issues.map((i) => i.message).join(' ')).toMatch(/minutes/)
  })

  it('errors on lessons above the first module, unknown kinds and empty input', () => {
    expect(hasErrors(parseOutline('## Video: Early | https://a.com'))).toBe(true)
    expect(hasErrors(parseOutline('# M\n## Podcast: x'))).toBe(true)
    expect(hasErrors(parseOutline('   '))).toBe(true)
  })

  it('strips "Module 3:" prefixes and handles Windows line endings', () => {
    const r = parseOutline('# Module 3: Databases\r\n## Text: Intro\r\nHello\r\n')
    expect(r.modules[0]!.title).toBe('Databases')
    expect(r.modules[0]!.lessons[0]!.text).toBe('Hello')
  })

  it('accepts numbered questions and a points line', () => {
    const r = parseOutline('# M one\n## Quiz: Q\n1. What?\n- [x] yes\n- no\npoints: 3')
    expect(r.modules[0]!.assignment!.questions[0]).toMatchObject({ points: 3, correct_index: 0 })
  })
})

describe('parseCsv', () => {
  it('parses the shipped template with no errors', () => {
    const r = parseCsv(CSV_TEMPLATE)
    expect(hasErrors(r)).toBe(false)
    expect(r.modules).toHaveLength(2)
    expect(totalLessons(r.modules)).toBe(3)
    expect(r.modules[0]!.assignment!.questions[0]).toMatchObject({ correct_index: 1 })
    expect(r.modules[1]!.assignment!.type).toBe('submission')
  })

  it('handles quoted commas and tab-separated paste', () => {
    const r = parseCsv('module\ttype\ttitle\tlink\nM one\tvideo\t"Hello, world"\thttps://a.com/x')
    expect(r.modules[0]!.lessons[0]!.title).toBe('Hello, world')
  })

  it('needs type and title columns', () => {
    expect(hasErrors(parseCsv('a,b\n1,2'))).toBe(true)
  })

  it('reports unknown types and orphan question rows', () => {
    const r = parseCsv('module,type,title\nM one,song,x\nM one,question,Why?')
    expect(r.issues.filter((i) => i.severity === 'error')).toHaveLength(2)
  })
})

describe('parseCourse', () => {
  it('picks the format by name or content', () => {
    expect(parseCourse(CSV_TEMPLATE, 'plan.csv').modules).toHaveLength(2)
    expect(parseCourse(CSV_TEMPLATE).modules).toHaveLength(2)
    expect(parseCourse(OUTLINE_TEMPLATE, 'outline.md').modules).toHaveLength(2)
  })
})
