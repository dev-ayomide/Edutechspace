/**
 * Bulk course import: turns a pasted outline or a spreadsheet (CSV) into modules, lessons and a quiz or project
 * per module. Pure functions, no network, so every rule is unit tested. Nothing here writes to the database.
 *
 * OUTLINE FORMAT (plain text or Markdown):
 *
 *   # HTML and accessibility                    <- a module
 *   One or two lines describing it.             <- its description (optional)
 *   ## Video: Semantic HTML | https://youtu.be/abc | 12    <- a lesson: type, title | link | minutes
 *   ## PDF: Cheat sheet | https://example.com/cheat.pdf
 *   ## Text: How to read the docs               <- a written lesson; the lines below it are the text
 *   Paste the reading here.
 *   ## Quiz: Check your understanding | pass 70 | attempts 2
 *   Q: Which element holds the page's main content?
 *   - [ ] <section>
 *   - [x] <main>
 *   - [ ] <div>
 *   ## Project: Build an accessible sign-up page | pass 60    <- a graded project instead of a quiz
 *   Describe what students must hand in.
 *
 * A module has at most one quiz or project (the platform allows one assignment per module).
 */
import type { LessonType } from '@/types/domain'

export interface ImportQuestion {
  prompt: string
  options: string[]
  correct_index: number
  points: number
}
export interface ImportLesson {
  title: string
  type: LessonType
  url: string | null
  minutes: number | null
  text: string | null
  line: number
}
export interface ImportAssignment {
  type: 'quiz' | 'submission'
  title: string
  instructions: string
  pass_mark: number
  max_attempts: number | null
  questions: ImportQuestion[]
  line: number
}
export interface ImportModule {
  title: string
  description: string
  lessons: ImportLesson[]
  assignment: ImportAssignment | null
  line: number
}
export interface ImportIssue {
  line: number
  severity: 'error' | 'warning'
  message: string
}
export interface ParsedCourse {
  modules: ImportModule[]
  issues: ImportIssue[]
}

const URL_RE = /^https?:\/\/\S+$/i
const LESSON_KINDS: Record<string, LessonType> = {
  video: 'video',
  watch: 'video',
  pdf: 'pdf',
  slides: 'pdf',
  document: 'pdf',
  text: 'text',
  reading: 'text',
  read: 'text',
  article: 'text',
}
const ASSIGNMENT_KINDS: Record<string, 'quiz' | 'submission'> = {
  quiz: 'quiz',
  test: 'quiz',
  project: 'submission',
  assignment: 'submission',
  submission: 'submission',
}

export const totalLessons = (modules: ImportModule[]) =>
  modules.reduce((n, m) => n + m.lessons.length, 0)
export const totalQuestions = (modules: ImportModule[]) =>
  modules.reduce((n, m) => n + (m.assignment?.questions.length ?? 0), 0)
export const hasErrors = (parsed: ParsedCourse) =>
  parsed.modules.length === 0 || parsed.issues.some((i) => i.severity === 'error')

function newModule(title: string, line: number): ImportModule {
  return { title: title.trim(), description: '', lessons: [], assignment: null, line }
}

function numberAfter(parts: string[], word: string): number | null {
  for (const p of parts) {
    const m = p.trim().match(new RegExp(`^${word}\\s*[:=]?\\s*(\\d+)`, 'i'))
    if (m) return Number(m[1])
  }
  return null
}

/** Validation shared by both input formats; adds warnings (saved as drafts) and errors (must be fixed). */
function validate(modules: ImportModule[], issues: ImportIssue[]) {
  if (modules.length === 0) {
    issues.push({ line: 1, severity: 'error', message: 'No modules found. Start a module with "# Module title".' })
  }
  const seen = new Set<string>()
  for (const m of modules) {
    if (m.title.length < 2) issues.push({ line: m.line, severity: 'error', message: 'A module needs a title of at least 2 characters.' })
    if (m.title.length > 160) issues.push({ line: m.line, severity: 'error', message: `"${m.title.slice(0, 30)}…" is longer than 160 characters.` })
    if (m.description.length > 2000) issues.push({ line: m.line, severity: 'error', message: `The description of "${m.title}" is over 2000 characters.` })
    const key = m.title.toLowerCase()
    if (seen.has(key)) issues.push({ line: m.line, severity: 'warning', message: `Two modules are called "${m.title}".` })
    seen.add(key)
    if (m.lessons.length === 0 && !m.assignment) {
      issues.push({ line: m.line, severity: 'warning', message: `"${m.title}" has no lessons or quiz yet.` })
    }
    for (const l of m.lessons) {
      if (l.title.length < 2 || l.title.length > 160) {
        issues.push({ line: l.line, severity: 'error', message: `Lesson titles must be 2 to 160 characters ("${l.title.slice(0, 30)}").` })
      }
      if (l.type !== 'text') {
        if (!l.url) issues.push({ line: l.line, severity: 'warning', message: `"${l.title}" has no link yet. It will be a draft until you add one.` })
        else if (!URL_RE.test(l.url)) issues.push({ line: l.line, severity: 'error', message: `"${l.title}": the link must start with http:// or https://.` })
      } else if (!l.text?.trim()) {
        issues.push({ line: l.line, severity: 'warning', message: `"${l.title}" has no text yet. It will be a draft until you write it.` })
      }
      if (l.minutes !== null && (l.minutes < 1 || l.minutes > 1000)) {
        issues.push({ line: l.line, severity: 'error', message: `"${l.title}": minutes must be between 1 and 1000.` })
      }
    }
    const a = m.assignment
    if (!a) continue
    if (a.title.length < 2 || a.title.length > 160) issues.push({ line: a.line, severity: 'error', message: 'The quiz or project title must be 2 to 160 characters.' })
    if (a.pass_mark < 1 || a.pass_mark > 100) issues.push({ line: a.line, severity: 'error', message: `"${a.title}": the pass mark must be 1 to 100.` })
    if (a.max_attempts !== null && (a.max_attempts < 1 || a.max_attempts > 20)) issues.push({ line: a.line, severity: 'error', message: `"${a.title}": attempts must be 1 to 20.` })
    if (a.type === 'submission' && !a.instructions.trim()) {
      issues.push({ line: a.line, severity: 'warning', message: `"${a.title}" has no instructions yet. It will be a draft until you write them.` })
    }
    if (a.type === 'quiz' && a.questions.length === 0) {
      issues.push({ line: a.line, severity: 'warning', message: `"${a.title}" has no questions yet. It will be a draft until you add some.` })
    }
    a.questions.forEach((q, i) => {
      const where = `${a.title}, question ${i + 1}`
      if (!q.prompt.trim()) issues.push({ line: a.line, severity: 'error', message: `${where}: write the question.` })
      if (q.prompt.length > 1000) issues.push({ line: a.line, severity: 'error', message: `${where}: keep it under 1000 characters.` })
      if (q.options.length < 2) issues.push({ line: a.line, severity: 'error', message: `${where}: add at least two options.` })
      if (q.options.length > 6) issues.push({ line: a.line, severity: 'error', message: `${where}: use at most six options.` })
      if (q.correct_index < 0) issues.push({ line: a.line, severity: 'error', message: `${where}: mark the correct option with [x].` })
    })
  }
}

// ---------------------------------------------------------------- outline

export function parseOutline(input: string): ParsedCourse {
  const modules: ImportModule[] = []
  const issues: ImportIssue[] = []
  const lines = input.replace(/\r\n?/g, '\n').split('\n')

  let mod: ImportModule | null = null
  let lesson: ImportLesson | null = null
  let assignment: ImportAssignment | null = null
  let question: ImportQuestion | null = null
  let body: string[] = []

  const flushBody = () => {
    const text = body.join('\n').trim()
    if (lesson && lesson.type === 'text') lesson.text = text || null
    else if (assignment?.type === 'submission') assignment.instructions = text
    else if (!lesson && !assignment && mod) mod.description = text
    body = []
  }

  lines.forEach((raw, idx) => {
    const n = idx + 1
    const line = raw.trimEnd()
    const trimmed = line.trim()

    const h1 = trimmed.match(/^#\s+(.*)$/)
    const h2 = trimmed.match(/^##\s+(.*)$/)
    if (h1 && !trimmed.startsWith('##')) {
      flushBody()
      lesson = assignment = question = null
      const title = h1[1]!.replace(/^module\s*\d*\s*[:.-]\s*/i, '')
      mod = newModule(title, n)
      modules.push(mod)
      return
    }
    if (h2) {
      flushBody()
      question = null
      if (!mod) {
        issues.push({ line: n, severity: 'error', message: 'This lesson is above the first module. Add "# Module title" first.' })
        lesson = assignment = null
        return
      }
      const head = h2[1]!
      const colon = head.indexOf(':')
      const kindWord = (colon > -1 ? head.slice(0, colon) : '').trim().toLowerCase()
      const rest = (colon > -1 ? head.slice(colon + 1) : head).split('|').map((s) => s.trim())
      const title = rest[0] ?? ''

      if (kindWord in ASSIGNMENT_KINDS) {
        const kind = ASSIGNMENT_KINDS[kindWord]!
        if (mod.assignment) {
          issues.push({ line: n, severity: 'error', message: `"${mod.title}" already has a quiz or project. A module can have only one.` })
          lesson = assignment = null
          return
        }
        assignment = {
          type: kind,
          title,
          instructions: '',
          pass_mark: numberAfter(rest.slice(1), 'pass') ?? 60,
          max_attempts: numberAfter(rest.slice(1), 'attempts') ?? (kind === 'quiz' ? 2 : null),
          questions: [],
          line: n,
        }
        mod.assignment = assignment
        lesson = null
        return
      }
      const type = LESSON_KINDS[kindWord]
      if (!type) {
        issues.push({
          line: n,
          severity: 'error',
          message: `Start lessons with Video:, PDF: or Text:, quizzes with Quiz:, projects with Project: (got "${kindWord || head.slice(0, 20)}").`,
        })
        lesson = assignment = null
        return
      }
      const url = rest.slice(1).find((p) => /^https?:\/\//i.test(p)) ?? null
      const minutesPart = rest.slice(1).find((p) => /^\d+(\s*(min|mins|minutes?))?$/i.test(p))
      lesson = {
        title,
        type,
        // Anything that is not the minutes counts as the link, so a typo like "youtube.com/x" is reported, not lost.
        url: type === 'text' ? null : (url ?? rest.slice(1).find((p) => p !== '' && p !== minutesPart) ?? null),
        minutes: minutesPart ? Number.parseInt(minutesPart, 10) : null,
        text: null,
        line: n,
      }
      assignment = null
      mod.lessons.push(lesson)
      return
    }

    if (assignment?.type === 'quiz') {
      const q = trimmed.match(/^(?:Q\s*\d*\s*[:.)]|\d+[.)])\s*(.+)$/i)
      if (q) {
        question = { prompt: q[1]!.trim(), options: [], correct_index: -1, points: 1 }
        assignment.questions.push(question)
        return
      }
      const opt = trimmed.match(/^[-*]\s*(?:\[( |x|X)\]\s*)?(.+)$/)
      if (opt && question) {
        if (opt[1] && opt[1].toLowerCase() === 'x') {
          if (question.correct_index >= 0) {
            issues.push({ line: n, severity: 'error', message: `Question "${question.prompt.slice(0, 40)}" has more than one correct option marked.` })
          } else question.correct_index = question.options.length
        }
        question.options.push(opt[2]!.trim())
        return
      }
      const pts = trimmed.match(/^points\s*[:=]?\s*(\d+)$/i)
      if (pts && question) {
        question.points = Math.min(100, Math.max(1, Number(pts[1])))
        return
      }
      if (trimmed && question && question.options.length === 0) {
        question.prompt += ` ${trimmed}`
        return
      }
      if (trimmed) issues.push({ line: n, severity: 'warning', message: `Ignored this line in the quiz: "${trimmed.slice(0, 50)}".` })
      return
    }

    if (mod || trimmed) {
      if (!mod) {
        issues.push({ line: n, severity: 'error', message: 'Text before the first module. Start with "# Module title".' })
        return
      }
      body.push(line)
    }
  })
  flushBody()

  // Questions whose [x] was never found are reported once per question (the line is the quiz heading).
  validate(modules, issues)
  issues.sort((a, b) => a.line - b.line)
  return { modules, issues }
}

// ---------------------------------------------------------------- questions only

/**
 * Just the questions, for filling a quiz or the final exam in one paste. Same "Q:" and "- [x]" lines as the
 * outline; any "#" heading lines are ignored, so a quiz copied out of a course outline pastes cleanly.
 */
export function parseQuestions(input: string): { questions: ImportQuestion[]; issues: ImportIssue[] } {
  const lines = input.replace(/\r\n?/g, '\n').split('\n')
  const body = lines.map((l) => (l.trimStart().startsWith('#') ? '' : l))
  const parsed = parseOutline(['# Questions', '## Quiz: Questions', ...body].join('\n'))
  const questions = parsed.modules[0]?.assignment?.questions ?? []
  // Problems inside a question are reported against the quiz heading (line 2); those keep no line of their own.
  const issues = parsed.issues
    .filter((i) => questions.length > 0 || !/has no questions yet/.test(i.message))
    .map((i) => ({ ...i, line: Math.max(0, i.line - 2), message: i.message.replace(/^Questions, q/, 'Q') }))
  if (questions.length === 0) {
    return { questions, issues: [{ line: 0, severity: 'error', message: 'No questions found. Start each one with "Q:".' }] }
  }
  return { questions, issues }
}

// ---------------------------------------------------------------- CSV

/** Minimal RFC 4180 parser: quoted fields, doubled quotes, commas or tabs (pasting from a sheet gives tabs). */
export function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const firstLine = text.split('\n', 1)[0] ?? ''
  const delim = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) {
      row.push(cell)
      cell = ''
    } else if (c === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

/**
 * CSV / spreadsheet format. Columns (header row required, order free, extra columns ignored):
 *   module, type, title, link, minutes, content
 * type is one of: module, video, pdf, text, quiz, project, question.
 * - "module" rows start a module (title = name, content = description).
 *   Lesson rows may instead fill the "module" column to say which module they belong to.
 * - "text" rows put the reading in content; "project" rows put the instructions in content.
 * - "quiz" rows start the module's quiz (content = "pass 70").
 * - "question" rows belong to the module's quiz: title = the question, content = options separated by | with the
 *   correct one starting with *   e.g.   <section> | *<main> | <div>
 */
export function parseCsv(input: string): ParsedCourse {
  const rows = parseCsvRows(input)
  const issues: ImportIssue[] = []
  const modules: ImportModule[] = []
  if (rows.length === 0) {
    return { modules, issues: [{ line: 1, severity: 'error', message: 'The file is empty.' }] }
  }
  const header = rows[0]!.map((h) => h.trim().toLowerCase())
  const col = (...names: string[]) => header.findIndex((h) => names.includes(h))
  const iModule = col('module', 'module title')
  const iType = col('type', 'kind')
  const iTitle = col('title', 'lesson', 'name')
  const iLink = col('link', 'url')
  const iMin = col('minutes', 'duration', 'mins')
  const iContent = col('content', 'text', 'notes', 'description')
  if (iType < 0 || iTitle < 0) {
    return {
      modules,
      issues: [{ line: 1, severity: 'error', message: 'The first row must name the columns, including "type" and "title".' }],
    }
  }
  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')

  let current: ImportModule | null = null
  const byName = new Map<string, ImportModule>()
  const ensureModule = (name: string, line: number) => {
    if (!name) return current
    const found = byName.get(name.toLowerCase())
    if (found) return (current = found)
    const created = newModule(name, line)
    modules.push(created)
    byName.set(name.toLowerCase(), created)
    return (current = created)
  }

  rows.slice(1).forEach((r, idx) => {
    const line = idx + 2
    const type = get(r, iType).toLowerCase()
    const title = get(r, iTitle)
    const content = get(r, iContent)
    if (type === 'module') {
      const m = ensureModule(title || get(r, iModule), line)
      if (m && content) m.description = content
      return
    }
    const m = ensureModule(get(r, iModule), line)
    if (!m) {
      issues.push({ line, severity: 'error', message: 'This row is above the first module. Add a "module" row first.' })
      return
    }
    if (type in LESSON_KINDS) {
      const lessonType = LESSON_KINDS[type]!
      const minutes = get(r, iMin)
      m.lessons.push({
        title,
        type: lessonType,
        url: lessonType === 'text' ? null : get(r, iLink) || null,
        minutes: /^\d+$/.test(minutes) ? Number(minutes) : null,
        text: lessonType === 'text' ? content || null : null,
        line,
      })
    } else if (type in ASSIGNMENT_KINDS) {
      if (m.assignment) {
        issues.push({ line, severity: 'error', message: `"${m.title}" already has a quiz or project.` })
        return
      }
      const kind = ASSIGNMENT_KINDS[type]!
      m.assignment = {
        type: kind,
        title,
        instructions: kind === 'submission' ? content : '',
        pass_mark: numberAfter([content], 'pass') ?? 60,
        max_attempts: kind === 'quiz' ? 2 : null,
        questions: [],
        line,
      }
    } else if (type === 'question') {
      if (m.assignment?.type !== 'quiz') {
        issues.push({ line, severity: 'error', message: 'A question row needs a quiz row above it in the same module.' })
        return
      }
      const options = content.split('|').map((o) => o.trim()).filter(Boolean)
      const correct = options.findIndex((o) => o.startsWith('*'))
      m.assignment.questions.push({
        prompt: title,
        options: options.map((o) => o.replace(/^\*\s*/, '')),
        correct_index: correct,
        points: 1,
      })
    } else {
      issues.push({ line, severity: 'error', message: `Unknown type "${type}". Use module, video, pdf, text, quiz, project or question.` })
    }
  })
  validate(modules, issues)
  issues.sort((a, b) => a.line - b.line)
  return { modules, issues }
}

/** Picks the format from the file name or the first characters. */
export function parseCourse(input: string, fileName = ''): ParsedCourse {
  const looksCsv = /\.(csv|tsv)$/i.test(fileName) || (!/^\s*#/.test(input) && /^\s*"?(module|type)"?\s*[,;\t]/i.test(input))
  return looksCsv ? parseCsv(input) : parseOutline(input)
}

// ---------------------------------------------------------------- templates the leads can download

export const OUTLINE_TEMPLATE = `# How the web works
A short tour of browsers, servers and requests.
## Video: Welcome to the stack | https://www.youtube.com/watch?v=UB1O30fR-EE | 10
## Text: Reading, the anatomy of a URL
Write or paste the reading here. Everything until the next ## line is the lesson text.
## Quiz: Check your understanding | pass 70 | attempts 2
Q: What does a browser send to a server?
- [ ] A response
- [x] A request
- [ ] A certificate

# HTML and accessibility
## Video: Semantic HTML | https://www.youtube.com/watch?v=UB1O30fR-EE | 15
## PDF: HTML cheat sheet | https://example.com/html-cheatsheet.pdf
## Project: Build an accessible sign-up page | pass 60
Build a sign-up form that works with a keyboard and a screen reader. Submit a link to your code.
`

export const CSV_TEMPLATE = `module,type,title,link,minutes,content
How the web works,module,How the web works,,,A short tour of browsers and servers.
How the web works,video,Welcome to the stack,https://www.youtube.com/watch?v=UB1O30fR-EE,10,
How the web works,text,Reading: the anatomy of a URL,,5,Write the reading here.
How the web works,quiz,Check your understanding,,,pass 70
How the web works,question,What does a browser send to a server?,,,A response | *A request | A certificate
HTML and accessibility,module,HTML and accessibility,,,
HTML and accessibility,video,Semantic HTML,https://www.youtube.com/watch?v=UB1O30fR-EE,15,
HTML and accessibility,project,Build an accessible sign-up page,,,Build a sign-up form that works with a keyboard. Submit a link to your code.
`
