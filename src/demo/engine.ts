/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO MODE ONLY. A small in-memory imitation of the parts of Supabase (PostgREST + row level security) that the
 * app uses, so the real screens run with made-up data and no backend. It lives in the browser tab: changes last
 * until the page is reloaded, and no request ever leaves the page.
 */
import { buildSeed, uid, type Db, type Row } from './seed'

export class PgError extends Error {
  code: string
  constructor(message: string, code = 'P0001') {
    super(message)
    this.code = code
  }
}
export const fail = (message: string, code = 'check_violation'): never => {
  // The app maps these to friendly text exactly as it does for real database errors.
  throw new PgError(message, code === 'insufficient_privilege' ? '42501' : code === 'check_violation' ? '23514' : code)
}

export const state: { db: Db; userId: string | null } = { db: buildSeed(), userId: null }
export const table = (name: string): Row[] => (state.db[name] ??= [])

// ---------------------------------------------------------------- who is asking

export const me = () => (state.userId ? (table('profiles').find((p) => p.id === state.userId) ?? null) : null)
export const roleOf = () => me()?.role ?? null
export const isAdmin = () => roleOf() === 'admin'
export const leadStackIds = (user = state.userId) =>
  table('stack_leads').filter((l) => l.user_id === user).map((l) => l.stack_id as string)
export const isLeadOf = (stackId: string) => leadStackIds().includes(stackId)
export const isManager = (stackId: string) => isAdmin() || isLeadOf(stackId)
export const memberRows = (user = state.userId) => table('stack_members').filter((m) => m.user_id === user)
export const isActiveMemberOf = (stackId: string, user = state.userId) =>
  memberRows(user).some((m) => m.stack_id === stackId && m.status === 'active')
export const isMemberOf = (stackId: string, user = state.userId) =>
  memberRows(user).some((m) => m.stack_id === stackId && ['active', 'completed'].includes(m.status))

export function audit(action: string, entity: string, entityId: string | null, meta: Row = {}) {
  const log = table('audit_log')
  log.push({ id: log.length + 1, actor_id: state.userId, action, entity, entity_id: entityId, meta, created_at: new Date().toISOString() })
}

// ---------------------------------------------------------------- learning rules (mirror the SQL functions)

const find = (name: string, id: string) => table(name).find((r) => r.id === id)

export function assignmentPassed(user: string, assignmentId: string): boolean {
  const a = find('assignments', assignmentId)
  if (!a) return false
  return table('assignment_submissions').some(
    (s) => s.assignment_id === assignmentId && s.user_id === user && s.status === 'graded' && s.score !== null && s.score * 100 >= a.pass_mark * a.max_score,
  )
}

export function moduleComplete(user: string, moduleId: string): boolean {
  const lessons = table('lessons').filter((l) => l.module_id === moduleId && l.is_published && l.is_required)
  const done = new Set(table('lesson_completions').filter((c) => c.user_id === user).map((c) => c.lesson_id))
  if (lessons.some((l) => !done.has(l.id))) return false
  return !table('assignments').some((a) => a.module_id === moduleId && a.is_published && !assignmentPassed(user, a.id))
}

export function moduleUnlocked(user: string, moduleId: string): boolean {
  const cur = find('modules', moduleId)
  if (!cur) return false
  if (table('stack_members').some((m) => m.user_id === user && m.stack_id === cur.stack_id && m.status === 'completed')) return true
  return !table('modules').some((p) => p.stack_id === cur.stack_id && p.is_published && p.order_index < cur.order_index && !moduleComplete(user, p.id))
}

export const allModulesComplete = (user: string, stackId: string) =>
  table('modules').filter((m) => m.stack_id === stackId && m.is_published).every((m) => moduleComplete(user, m.id))

export function extraAttempts(user: string, assignmentId: string | null, examId: string | null): number {
  return table('attempt_grants')
    .filter((g) => g.user_id === user && (assignmentId ? g.assignment_id === assignmentId : g.exam_id === examId))
    .reduce((n, g) => n + g.extra, 0)
}

// ---------------------------------------------------------------- row level security

function canRead(name: string, row: Row): boolean {
  if (name === 'stacks') return true
  const user = me()
  if (!user) return false
  if (user.role === 'admin') return true
  const lead = user.role === 'stack_lead'
  const stackOfModule = (moduleId: string) => find('modules', moduleId)?.stack_id as string | undefined
  const stackOfAssignment = (id: string) => {
    const a = find('assignments', id)
    return a ? stackOfModule(a.module_id) : undefined
  }
  switch (name) {
    case 'profiles':
      if (row.id === user.id) return true
      return lead && table('stack_members').some((m) => m.user_id === row.id && isLeadOf(m.stack_id))
    case 'stack_members':
      return row.user_id === user.id || (lead && isLeadOf(row.stack_id))
    case 'stack_leads':
      return row.user_id === user.id || (lead && isLeadOf(row.stack_id))
    case 'stack_applications':
      return lead && isLeadOf(row.stack_id)
    case 'modules':
      return lead ? isLeadOf(row.stack_id) : row.is_published && isMemberOf(row.stack_id)
    case 'lessons': {
      const stack = stackOfModule(row.module_id)
      if (!stack) return false
      if (lead) return isLeadOf(stack)
      return row.is_published && !!find('modules', row.module_id)?.is_published && isMemberOf(stack) && moduleUnlocked(user.id, row.module_id)
    }
    case 'assignments': {
      const stack = stackOfModule(row.module_id)
      if (!stack) return false
      if (lead) return isLeadOf(stack)
      return row.is_published && !!find('modules', row.module_id)?.is_published && isMemberOf(stack) && moduleUnlocked(user.id, row.module_id)
    }
    case 'assignment_questions': {
      const a = find('assignments', row.assignment_id)
      return !!a && canRead('assignments', a)
    }
    case 'assignment_answer_keys': {
      const q = find('assignment_questions', row.question_id)
      const stack = q ? stackOfAssignment(q.assignment_id) : undefined
      return lead && !!stack && isLeadOf(stack)
    }
    case 'assignment_submissions': {
      const stack = stackOfAssignment(row.assignment_id)
      return row.user_id === user.id || (lead && !!stack && isLeadOf(stack))
    }
    case 'lesson_completions':
    case 'attempt_grants':
      return row.user_id === user.id
    case 'exams':
      return lead ? isLeadOf(row.stack_id) : row.is_published && isMemberOf(row.stack_id)
    case 'exam_questions': {
      const e = find('exams', row.exam_id)
      if (!e) return false
      if (lead) return isLeadOf(e.stack_id)
      return table('exam_attempts').some((a) => a.exam_id === e.id && a.user_id === user.id && a.status === 'in_progress')
    }
    case 'exam_answer_keys': {
      const q = find('exam_questions', row.question_id)
      const e = q ? find('exams', q.exam_id) : undefined
      return lead && !!e && isLeadOf(e.stack_id)
    }
    case 'certificates':
      return row.user_id === user.id
    case 'certificate_signatories':
      return true
    default:
      return false // invitations, audit_log, exam_attempts: admin only (or via functions)
  }
}

// ---------------------------------------------------------------- relations (what `name(...)` means in a select)

interface Rel {
  target: string
  fk: string
  kind: 'belongs' | 'many' | 'one'
}
const REL: Record<string, Record<string, Rel>> = {
  stack_members: { stacks: { target: 'stacks', fk: 'stack_id', kind: 'belongs' }, profiles: { target: 'profiles', fk: 'user_id', kind: 'belongs' } },
  stack_leads: { stacks: { target: 'stacks', fk: 'stack_id', kind: 'belongs' } },
  stack_applications: { stacks: { target: 'stacks', fk: 'stack_id', kind: 'belongs' } },
  invitations: { stacks: { target: 'stacks', fk: 'stack_id', kind: 'belongs' } },
  stacks: { stack_leads: { target: 'stack_leads', fk: 'stack_id', kind: 'many' }, stack_members: { target: 'stack_members', fk: 'stack_id', kind: 'many' } },
  modules: {
    lessons: { target: 'lessons', fk: 'module_id', kind: 'many' },
    assignments: { target: 'assignments', fk: 'module_id', kind: 'one' },
    stacks: { target: 'stacks', fk: 'stack_id', kind: 'belongs' },
  },
  lessons: { modules: { target: 'modules', fk: 'module_id', kind: 'belongs' } },
  assignments: { modules: { target: 'modules', fk: 'module_id', kind: 'belongs' } },
  assignment_questions: { assignment_answer_keys: { target: 'assignment_answer_keys', fk: 'question_id', kind: 'one' } },
  exam_questions: { exam_answer_keys: { target: 'exam_answer_keys', fk: 'question_id', kind: 'one' } },
  assignment_submissions: {
    profiles: { target: 'profiles', fk: 'user_id', kind: 'belongs' },
    assignments: { target: 'assignments', fk: 'assignment_id', kind: 'belongs' },
  },
  certificates: { profiles: { target: 'profiles', fk: 'user_id', kind: 'belongs' } },
  profiles: { stack_leads: { target: 'stack_leads', fk: 'user_id', kind: 'many' }, stack_members: { target: 'stack_members', fk: 'user_id', kind: 'many' } },
}
const keyOf = (name: string) => (name === 'assignment_answer_keys' || name === 'exam_answer_keys' ? 'question_id' : 'id')

interface Embed {
  alias: string
  name: string
  inner: boolean
  count: boolean
  sub: string
}

/** Splits a select string on top-level commas, so "a, b(c, d)" gives ["a", "b(c, d)"]. */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (const ch of s) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function parseEmbeds(select: string): Embed[] {
  return splitTop(select)
    .filter((p) => p.includes('('))
    .map((p) => {
      const open = p.indexOf('(')
      const head = p.slice(0, open)
      const sub = p.slice(open + 1, p.lastIndexOf(')')).trim()
      const colon = head.indexOf(':')
      const rest = colon > -1 ? head.slice(colon + 1) : head
      const name = rest.split('!')[0]!.trim()
      return { alias: colon > -1 ? head.slice(0, colon).trim() : name, name, inner: head.includes('!inner'), count: sub === 'count', sub }
    })
}

function expand(name: string, row: Row, select: string): Row {
  const out: Row = { ...row }
  for (const e of parseEmbeds(select)) {
    const rel = REL[name]?.[e.name]
    if (!rel) continue
    const pool = table(rel.target)
    if (rel.kind === 'belongs') {
      const hit = pool.find((r) => r[keyOf(rel.target)] === row[rel.fk])
      out[e.alias] = hit && canRead(rel.target, hit) ? expand(rel.target, hit, e.sub) : null
    } else {
      const hits = pool.filter((r) => r[rel.fk] === row.id && canRead(rel.target, r))
      if (e.count) out[e.alias] = [{ count: hits.length }]
      else if (rel.kind === 'one') out[e.alias] = hits[0] ? expand(rel.target, hits[0], e.sub) : null
      else out[e.alias] = hits.map((r) => expand(rel.target, r, e.sub))
    }
  }
  return out
}

// ---------------------------------------------------------------- the query builder

type Filter = { col: string; op: string; value: any }
const cmp = (a: any, b: any) => (a < b ? -1 : a > b ? 1 : 0)

function valuesAt(row: Row, col: string): any[] {
  const [first, ...rest] = col.split('.')
  let vals: any[] = [row[first!]]
  for (const k of rest) vals = vals.flatMap((v) => (Array.isArray(v) ? v : [v])).map((v) => v?.[k])
  return vals.flatMap((v) => (Array.isArray(v) ? v : [v]))
}

function matches(row: Row, f: Filter): boolean {
  const vals = valuesAt(row, f.col)
  const test = (v: any) => {
    switch (f.op) {
      case 'eq': return v === f.value
      case 'neq': return v !== f.value
      case 'in': return (f.value as any[]).includes(v)
      case 'is': return f.value === null ? v === null || v === undefined : v === f.value
      case 'gt': return v > f.value
      case 'gte': return v >= f.value
      case 'lt': return v < f.value
      case 'lte': return v <= f.value
      default: return true
    }
  }
  return vals.some(test)
}

const defaults: Record<string, () => Row> = {
  stacks: () => ({ description: null, is_active: true, created_at: new Date().toISOString() }),
  modules: () => ({ description: null, order_index: 0, is_published: false, created_at: new Date().toISOString() }),
  lessons: () => ({ description: null, content_url: null, content_path: null, content_text: null, duration_minutes: null, order_index: 0, is_required: true, is_published: false, created_at: new Date().toISOString() }),
  assignments: () => ({ instructions: null, max_score: 100, pass_mark: 60, max_attempts: null, is_published: false, created_at: new Date().toISOString() }),
  certificate_signatories: () => ({ signature_path: null, display_order: 0, is_active: true, created_at: new Date().toISOString() }),
  stack_applications: () => ({ status: 'pending', review_note: null, reviewed_at: null, phone: null, motivation: null, created_at: new Date().toISOString() }),
  exams: () => ({ title: 'Final exam', instructions: null, time_limit_minutes: null, pass_mark: 60, max_attempts: 3, cooldown_hours: 24, is_published: false, created_at: new Date().toISOString() }),
}

const cascade: Record<string, [string, string][]> = {
  stacks: [['modules', 'stack_id'], ['exams', 'stack_id'], ['stack_leads', 'stack_id'], ['stack_members', 'stack_id']],
  modules: [['lessons', 'module_id'], ['assignments', 'module_id']],
  lessons: [['lesson_completions', 'lesson_id']],
  assignments: [['assignment_questions', 'assignment_id'], ['assignment_submissions', 'assignment_id'], ['attempt_grants', 'assignment_id']],
  assignment_questions: [['assignment_answer_keys', 'question_id']],
  exams: [['exam_questions', 'exam_id'], ['exam_attempts', 'exam_id']],
  exam_questions: [['exam_answer_keys', 'question_id']],
}
function removeRow(name: string, row: Row) {
  const rows = table(name)
  const i = rows.indexOf(row)
  if (i > -1) rows.splice(i, 1)
  for (const [child, fk] of cascade[name] ?? []) {
    for (const c of [...table(child)].filter((r) => r[fk] === row[keyOf(name)])) removeRow(child, c)
  }
}

function checkRow(name: string, row: Row, previous?: Row) {
  if (name === 'stacks' && table('stacks').some((s) => s !== previous && s.slug === row.slug)) throw new PgError('That already exists.', '23505')
  if (name === 'assignments' && table('assignments').some((a) => a !== previous && a.module_id === row.module_id)) throw new PgError('That already exists.', '23505')
  if (name === 'exams' && table('exams').some((e) => e !== previous && e.stack_id === row.stack_id)) throw new PgError('That already exists.', '23505')
  if (name === 'lessons' && row.is_published) {
    const has = row.lesson_type === 'text' ? !!row.content_text?.trim() : !!(row.content_url || row.content_path)
    if (!has) throw new PgError('published_lesson_has_content', '23514')
  }
  if (name === 'assignments' && row.is_published) {
    if (row.type === 'quiz' && !table('assignment_questions').some((q) => q.assignment_id === row.id)) {
      throw new PgError('Add at least one question before publishing the quiz', '23514')
    }
    if (row.type === 'submission' && !row.instructions?.trim()) throw new PgError('published_submission_has_instructions', '23514')
  }
  if (name === 'exams' && row.is_published && !table('exam_questions').some((q) => q.exam_id === row.id)) {
    throw new PgError('Add at least one question before publishing the exam', '23514')
  }
}

/** Who may change what (the real database enforces this with policies). */
function canWrite(name: string, op: 'insert' | 'update' | 'delete', row: Row): boolean {
  const user = me()
  if (name === 'stack_applications' && op === 'insert') return true
  if (!user) return false
  if (user.role === 'admin') return true
  if (name === 'profiles') return row.id === user.id
  const lead = user.role === 'stack_lead'
  if (!lead) return false
  const stackOfModule = (id: string) => find('modules', id)?.stack_id as string
  switch (name) {
    case 'modules': return isLeadOf(row.stack_id)
    case 'lessons': return isLeadOf(stackOfModule(row.module_id))
    case 'assignments': return isLeadOf(stackOfModule(row.module_id))
    case 'exams': return isLeadOf(row.stack_id)
    default: return false
  }
}

type Result = { data: any; error: { code: string; message: string } | null; count: number | null }

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: any = null
  private filters: Filter[] = []
  private orders: { col: string; asc: boolean }[] = []
  private max: number | null = null
  private selectStr = '*'
  private wantsReturn = true
  private head = false
  private counting = false
  private mode: 'many' | 'single' | 'maybe' = 'many'

  constructor(private name: string) {}

  select(cols = '*', opts?: { count?: string; head?: boolean }) {
    this.selectStr = cols
    this.wantsReturn = true
    if (opts?.head) this.head = true
    if (opts?.count) this.counting = true
    return this
  }
  insert(payload: any) { this.op = 'insert'; this.payload = payload; this.wantsReturn = false; return this }
  update(payload: any) { this.op = 'update'; this.payload = payload; this.wantsReturn = false; return this }
  delete() { this.op = 'delete'; this.wantsReturn = false; return this }
  eq(col: string, value: any) { return this.f(col, 'eq', value) }
  neq(col: string, value: any) { return this.f(col, 'neq', value) }
  in(col: string, value: any[]) { return this.f(col, 'in', value) }
  is(col: string, value: any) { return this.f(col, 'is', value) }
  gt(col: string, value: any) { return this.f(col, 'gt', value) }
  gte(col: string, value: any) { return this.f(col, 'gte', value) }
  lt(col: string, value: any) { return this.f(col, 'lt', value) }
  lte(col: string, value: any) { return this.f(col, 'lte', value) }
  order(col: string, opts?: { ascending?: boolean }) { this.orders.push({ col, asc: opts?.ascending !== false }); return this }
  limit(n: number) { this.max = n; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }
  private f(col: string, op: string, value: any) { this.filters.push({ col, op, value }); return this }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onfulfilled, onrejected)
  }

  private run(): Result {
    try {
      return this.exec()
    } catch (e) {
      if (e instanceof PgError) return { data: null, error: { code: e.code, message: e.message }, count: null }
      throw e
    }
  }

  private selectedRows(source: Row[]): Result {
    const embeds = parseEmbeds(this.selectStr)
    let rows = source.map((r) => expand(this.name, r, this.selectStr))
    rows = rows.filter((r) => this.filters.every((f) => matches(r, f)))
    // "!inner" embeds drop the parent row when there is no matching child
    rows = rows.filter((r) => embeds.every((e) => !e.inner || (Array.isArray(r[e.alias]) ? r[e.alias].length > 0 : r[e.alias] != null)))
    for (const o of [...this.orders].reverse()) {
      rows.sort((a, b) => {
        const x = valuesAt(a, o.col)[0]
        const y = valuesAt(b, o.col)[0]
        if (x == null && y == null) return 0
        if (x == null) return 1
        if (y == null) return -1
        return o.asc ? cmp(x, y) : cmp(y, x)
      })
    }
    const count = rows.length
    if (this.max !== null) rows = rows.slice(0, this.max)
    if (this.head) return { data: null, error: null, count }
    if (this.mode === 'single') {
      if (rows.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'No single row found' }, count: null }
      return { data: rows[0], error: null, count: this.counting ? count : null }
    }
    if (this.mode === 'maybe') return { data: rows[0] ?? null, error: null, count: this.counting ? count : null }
    return { data: rows, error: null, count: this.counting ? count : null }
  }

  private exec(): Result {
    const name = this.name
    if (this.op === 'select') {
      return this.selectedRows(table(name).filter((r) => canRead(name, r)))
    }
    if (this.op === 'insert') {
      const incoming: Row[] = Array.isArray(this.payload) ? this.payload : [this.payload]
      const made: Row[] = []
      for (const input of incoming) {
        const row: Row = { id: uid(), ...(defaults[name]?.() ?? {}), ...input }
        if (!canWrite(name, 'insert', row)) throw new PgError('You do not have permission to do that.', '42501')
        if (name === 'modules' && !row.order_index) row.order_index = Math.max(0, ...table('modules').filter((m) => m.stack_id === row.stack_id).map((m) => m.order_index)) + 1
        if (name === 'lessons' && !row.order_index) row.order_index = Math.max(0, ...table('lessons').filter((l) => l.module_id === row.module_id).map((l) => l.order_index)) + 1
        checkRow(name, row)
        table(name).push(row)
        made.push(row)
      }
      return this.wantsReturn ? this.selectedRowsFrom(made) : { data: null, error: null, count: null }
    }
    const targets = table(name).filter((r) => this.filters.every((f) => matches(r, f)))
    for (const r of targets) if (!canRead(name, r) || !canWrite(name, this.op as 'update' | 'delete', r)) throw new PgError('You do not have permission to do that.', '42501')
    if (this.op === 'update') {
      for (const r of targets) {
        const next = { ...r, ...this.payload }
        checkRow(name, next, r)
        Object.assign(r, this.payload)
      }
      return this.wantsReturn ? this.selectedRowsFrom(targets) : { data: null, error: null, count: null }
    }
    for (const r of targets) removeRow(name, r)
    return { data: null, error: null, count: null }
  }

  private selectedRowsFrom(rows: Row[]): Result {
    const saved = this.filters
    this.filters = []
    try {
      return this.selectedRows(rows)
    } finally {
      this.filters = saved
    }
  }
}

export const from = (name: string) => new Query(name)

export function resetDemo() {
  state.db = buildSeed()
}
