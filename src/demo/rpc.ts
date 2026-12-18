/* eslint-disable @typescript-eslint/no-explicit-any */
/** DEMO MODE ONLY. In-memory versions of the database functions and Edge Functions the app calls. */
import {
  PgError,
  allModulesComplete,
  assignmentPassed,
  audit,
  extraAttempts,
  fail,
  isAdmin,
  isManager,
  isActiveMemberOf,
  me,
  memberRows,
  moduleComplete,
  moduleUnlocked,
  state,
  table,
} from './engine'
import { uid, type Row } from './seed'

const now = () => new Date().toISOString()
const find = (name: string, id: string) => table(name).find((r) => r.id === id)
const requireUser = () => {
  const u = me()
  if (!u) fail('You must be signed in.', 'insufficient_privilege')
  return u!
}
const requireAdmin = () => {
  if (!isAdmin()) fail('Admins only', 'insufficient_privilege')
}
const stackOfAssignment = (id: string): string | undefined => {
  const a = find('assignments', id)
  return a ? find('modules', a.module_id)?.stack_id : undefined
}
const currentMembership = (user: string) =>
  memberRows(user)
    .filter((m) => ['active', 'completed'].includes(m.status))
    .sort((a, b) => (a.status === 'active' ? -1 : 1) - (b.status === 'active' ? -1 : 1) || b.joined_at.localeCompare(a.joined_at))[0]

export function progressFor(user: string, stackId: string) {
  const modules = table('modules').filter((m) => m.stack_id === stackId && m.is_published)
  const ids = new Set(modules.map((m) => m.id))
  const lessons = table('lessons').filter((l) => ids.has(l.module_id) && l.is_published && l.is_required)
  const done = new Set(table('lesson_completions').filter((c) => c.user_id === user).map((c) => c.lesson_id))
  const assignments = table('assignments').filter((a) => ids.has(a.module_id) && a.is_published)
  const pct =
    assignments.length === 0
      ? 0
      : assignments.reduce((sum, a) => {
          const best = Math.max(0, ...table('assignment_submissions').filter((s) => s.assignment_id === a.id && s.user_id === user && s.status === 'graded').map((s) => s.score ?? 0))
          return sum + best / a.max_score
        }, 0) / assignments.length
  const exam = table('exams').find((e) => e.stack_id === stackId)
  const attempts = table('exam_attempts').filter((a) => a.exam_id === exam?.id && a.user_id === user && a.status === 'submitted')
  const examPct = Math.max(0, ...attempts.map((a) => (a.max_score ? a.score / a.max_score : 0)))
  const lessonsDone = lessons.filter((l) => done.has(l.id)).length
  let overall = Math.round(40 * (lessons.length ? lessonsDone / lessons.length : 0) + 30 * pct + 30 * examPct)
  if (table('certificates').some((c) => c.user_id === user && c.stack_id === stackId && !c.revoked_at)) overall = 100
  return {
    lessons_total: lessons.length,
    lessons_done: lessonsDone,
    assignments_total: assignments.length,
    assignments_passed: assignments.filter((a) => assignmentPassed(user, a.id)).length,
    assignment_pct: pct,
    exam_pct: examPct,
    overall,
  }
}

function beginAttempt(assignmentId: string, type: 'quiz' | 'submission'): number {
  const user = requireUser()
  const a = table('assignments').find((x) => x.id === assignmentId && x.is_published && x.type === type)
  if (!a) fail('This assignment is not available', 'no_data_found')
  const stack = stackOfAssignment(a!.id)!
  if (!isActiveMemberOf(stack)) fail('You are not an active member of this stack', 'insufficient_privilege')
  if (!moduleUnlocked(user.id, a!.module_id)) fail('Complete the previous module first')
  if (assignmentPassed(user.id, a!.id)) fail('You have already passed this assignment')
  const subs = table('assignment_submissions').filter((s) => s.assignment_id === a!.id && s.user_id === user.id)
  if (subs.some((s) => s.status === 'submitted')) fail('Your previous submission is still waiting to be reviewed')
  if (a!.max_attempts !== null && subs.length >= a!.max_attempts + extraAttempts(user.id, a!.id, null)) {
    fail('You have used all attempts for this assignment. Ask your stack lead for another attempt.')
  }
  return subs.length + 1
}

function gradeAnswers(questions: Row[], keys: Row[], answers: number[]) {
  const ordered = [...questions].sort((a, b) => a.order_index - b.order_index)
  const total = ordered.reduce((n, q) => n + q.points, 0)
  const earned = ordered.reduce((n, q, i) => n + (answers[i] === keys.find((k) => k.question_id === q.id)?.correct_index ? q.points : 0), 0)
  return { total, earned, count: ordered.length }
}

function saveQuestions(kind: 'assignment' | 'exam', ownerId: string, questions: any[]) {
  const qTable = kind === 'assignment' ? 'assignment_questions' : 'exam_questions'
  const kTable = kind === 'assignment' ? 'assignment_answer_keys' : 'exam_answer_keys'
  const fk = kind === 'assignment' ? 'assignment_id' : 'exam_id'
  for (const q of table(qTable).filter((r) => r[fk] === ownerId)) {
    state.db[kTable] = table(kTable).filter((k) => k.question_id !== q.id)
  }
  state.db[qTable] = table(qTable).filter((r) => r[fk] !== ownerId)
  questions.forEach((q, i) => {
    if (q.correct_index >= q.options.length || q.correct_index < 0) fail(`Question ${i + 1} has no valid correct answer`)
    const id = uid()
    table(qTable).push({ id, [fk]: ownerId, prompt: q.prompt, options: q.options, points: q.points ?? 1, order_index: i + 1 })
    table(kTable).push({ question_id: id, correct_index: q.correct_index })
  })
}

function myExam(): any {
  const user = requireUser()
  const m = currentMembership(user.id)
  if (!m) return null
  const e = table('exams').find((x) => x.stack_id === m.stack_id && x.is_published)
  if (!e) return null
  // an attempt left running past its time limit (plus 2 minutes) is closed as expired
  for (const a of table('exam_attempts')) {
    if (a.exam_id === e.id && a.user_id === user.id && a.status === 'in_progress' && e.time_limit_minutes && Date.now() > Date.parse(a.started_at) + (e.time_limit_minutes + 2) * 60_000) {
      Object.assign(a, { status: 'expired', submitted_at: now(), score: 0, passed: false })
    }
  }
  const attempts = table('exam_attempts').filter((a) => a.exam_id === e.id && a.user_id === user.id)
  const submitted = attempts.filter((a) => a.status === 'submitted')
  const best = submitted.length ? Math.max(...submitted.map((a) => Math.floor((a.score * 100) / (a.max_score || 1)))) : null
  const passed = attempts.some((a) => a.passed)
  const cert = table('certificates').find((c) => c.user_id === user.id && c.stack_id === m.stack_id && !c.revoked_at)
  const open = attempts.find((a) => a.status === 'in_progress')
  const last = attempts.filter((a) => a.status !== 'in_progress').map((a) => a.submitted_at).sort().pop()
  const allowed = e.max_attempts === null ? null : e.max_attempts + extraAttempts(user.id, null, e.id)
  let state: string
  let next: string | null = null
  if (passed || cert) state = 'passed'
  else if (open) state = 'in_progress'
  else if (m.status !== 'active' || !allModulesComplete(user.id, m.stack_id)) state = 'locked'
  else if (allowed !== null && attempts.length >= allowed) state = 'exhausted'
  else if (last && Date.parse(last) + e.cooldown_hours * 3_600_000 > Date.now()) {
    state = 'cooldown'
    next = new Date(Date.parse(last) + e.cooldown_hours * 3_600_000).toISOString()
  } else state = 'ready'
  return {
    exam_id: e.id, title: e.title, instructions: e.instructions, time_limit_minutes: e.time_limit_minutes, pass_mark: e.pass_mark,
    max_attempts: allowed, cooldown_hours: e.cooldown_hours, question_count: table('exam_questions').filter((q) => q.exam_id === e.id).length,
    attempts_used: attempts.length, best_score: best, passed, state, next_available_at: next, certificate_id: cert?.id ?? null,
    attempt_id: open?.id ?? null, started_at: open?.started_at ?? null,
    deadline: open && e.time_limit_minutes ? new Date(Date.parse(open.started_at) + e.time_limit_minutes * 60_000).toISOString() : null,
  }
}

function issueCertificate(user: string, stackId: string): string | null {
  const member = table('stack_members').find((m) => m.user_id === user && m.stack_id === stackId && m.status === 'active')
  if (!member || !allModulesComplete(user, stackId)) return null
  const existing = table('certificates').find((c) => c.user_id === user && c.stack_id === stackId && !c.revoked_at)
  if (existing) return existing.id
  const profile = find('profiles', user)!
  const best = Math.max(0, ...table('exam_attempts').filter((a) => a.user_id === user && a.status === 'submitted' && find('exams', a.exam_id)?.stack_id === stackId).map((a) => Math.floor((a.score * 100) / (a.max_score || 1))))
  const id = uid()
  table('certificates').push({
    id, certificate_no: `RTS-${new Date().getFullYear()}-${uid().replace(/-/g, '').slice(0, 10).toUpperCase()}`, user_id: user, stack_id: stackId,
    student_name: profile.full_name || profile.email, stack_name: find('stacks', stackId)!.name, final_score: best, issued_at: now(),
    signatories: table('certificate_signatories').filter((s) => s.is_active).sort((a, b) => a.display_order - b.display_order).map((s) => ({ name: s.name, title: s.title, signature_path: s.signature_path })),
    revoked_at: null, revoked_reason: null, replaced_by: null, emailed_at: null,
  })
  member.status = 'completed'
  member.ended_at = now()
  audit('issue_certificate', 'certificate', id, { stack_id: stackId })
  return id
}

// ---------------------------------------------------------------- database functions

export const rpcs: Record<string, (args: any) => any> = {
  my_modules() {
    const user = requireUser()
    const m = currentMembership(user.id)
    if (!m) return []
    return table('modules')
      .filter((x) => x.stack_id === m.stack_id && x.is_published)
      .sort((a, b) => a.order_index - b.order_index)
      .map((md) => {
        const required = table('lessons').filter((l) => l.module_id === md.id && l.is_published && l.is_required)
        const done = new Set(table('lesson_completions').filter((c) => c.user_id === user.id).map((c) => c.lesson_id))
        const a = table('assignments').find((x) => x.module_id === md.id && x.is_published)
        const subs = a ? table('assignment_submissions').filter((s) => s.assignment_id === a.id && s.user_id === user.id) : []
        const graded = subs.filter((s) => s.status === 'graded').map((s) => s.score ?? 0)
        return {
          module_id: md.id, unlocked: moduleUnlocked(user.id, md.id), complete: moduleComplete(user.id, md.id),
          lessons_total: required.length, lessons_done: required.filter((l) => done.has(l.id)).length,
          assignment_id: a?.id ?? null, assignment_passed: a ? assignmentPassed(user.id, a.id) : null,
          attempts_used: subs.length, best_score: graded.length ? Math.max(...graded) : null,
        }
      })
  },
  my_progress() {
    const user = requireUser()
    const m = currentMembership(user.id)
    return m ? progressFor(user.id, m.stack_id) : null
  },
  complete_lesson({ p_lesson_id }) {
    const user = requireUser()
    const l = table('lessons').find((x) => x.id === p_lesson_id && x.is_published)
    const mod = l && find('modules', l.module_id)
    if (!l || !mod?.is_published) fail('This lesson is not available', 'no_data_found')
    if (!isActiveMemberOf(mod!.stack_id)) fail('You are not an active member of this stack', 'insufficient_privilege')
    if (!table('lesson_completions').some((c) => c.user_id === user.id && c.lesson_id === l!.id)) {
      table('lesson_completions').push({ user_id: user.id, lesson_id: l!.id, completed_at: now() })
    }
  },
  withdraw_from_active_stack() {
    const user = requireUser()
    const m = memberRows(user.id).find((x) => x.status === 'active')
    if (!m) fail('You are not in an active stack')
    m!.status = 'withdrawn'
    m!.ended_at = now()
    audit('withdraw', 'stack_member', m!.id, { stack_id: m!.stack_id })
  },
  submit_quiz({ p_assignment_id, p_answers }) {
    const user = requireUser()
    const attempt = beginAttempt(p_assignment_id, 'quiz')
    const a = find('assignments', p_assignment_id)!
    const qs = table('assignment_questions').filter((q) => q.assignment_id === a.id)
    const { total, earned, count } = gradeAnswers(qs, table('assignment_answer_keys'), p_answers)
    if (count === 0) fail('This quiz has no questions')
    if (p_answers.length !== count) fail('Answer every question before submitting')
    const score = Math.round((earned * a.max_score) / total)
    table('assignment_submissions').push({
      id: uid(), assignment_id: a.id, user_id: user.id, attempt, content_text: null, content_url: null, file_path: null, answers: p_answers,
      status: 'graded', score, feedback: null, graded_by: null, graded_at: now(), submitted_at: now(),
    })
    return { score, max_score: a.max_score, passed: score * 100 >= a.pass_mark * a.max_score }
  },
  submit_assignment({ p_assignment_id, p_text, p_url, p_file_path }) {
    const user = requireUser()
    if (!(p_text ?? '').trim() && !(p_url ?? '').trim() && !p_file_path) fail('Add your answer, a link or a file')
    const attempt = beginAttempt(p_assignment_id, 'submission')
    const id = uid()
    table('assignment_submissions').push({
      id, assignment_id: p_assignment_id, user_id: user.id, attempt, content_text: (p_text ?? '').trim() || null, content_url: (p_url ?? '').trim() || null,
      file_path: p_file_path ?? null, answers: null, status: 'submitted', score: null, feedback: null, graded_by: null, graded_at: null, submitted_at: now(),
    })
    return id
  },
  grade_submission({ p_submission_id, p_score, p_feedback, p_request_resubmission }) {
    const s = find('assignment_submissions', p_submission_id)
    if (!s) fail('Submission not found', 'no_data_found')
    const a = find('assignments', s!.assignment_id)!
    if (!isManager(stackOfAssignment(a.id)!)) fail('Not allowed to grade this submission', 'insufficient_privilege')
    if (a.type !== 'submission') fail('Quizzes are graded automatically')
    if (s!.status !== 'submitted') fail('This submission was already reviewed')
    const feedback = (p_feedback ?? '').trim() || null
    if (p_request_resubmission) Object.assign(s!, { status: 'needs_resubmission', feedback, graded_by: state.userId, graded_at: now() })
    else {
      if (p_score === null || p_score < 0 || p_score > a.max_score) fail(`The score must be between 0 and ${a.max_score}`)
      Object.assign(s!, { status: 'graded', score: p_score, feedback, graded_by: state.userId, graded_at: now() })
    }
  },
  stack_roster({ p_stack_id }) {
    if (!isManager(p_stack_id)) fail('Not allowed to view this roster', 'insufficient_privilege')
    return table('stack_members')
      .filter((m) => m.stack_id === p_stack_id && ['active', 'completed'].includes(m.status))
      .map((m) => {
        const p = find('profiles', m.user_id)!
        const pr = progressFor(p.id, p_stack_id)
        const acts = [
          ...table('lesson_completions').filter((c) => c.user_id === p.id).map((c) => c.completed_at),
          ...table('assignment_submissions').filter((s) => s.user_id === p.id).map((s) => s.submitted_at),
        ].sort()
        return { user_id: p.id, full_name: p.full_name, email: p.email, phone: p.phone, status: m.status, joined_at: m.joined_at, ...pr, last_activity: acts.pop() ?? null }
      })
      .sort((a, b) => (a.full_name ?? a.email).localeCompare(b.full_name ?? b.email))
  },
  attempt_overview({ p_user_id, p_stack_id }) {
    if (!isManager(p_stack_id)) fail('Not allowed to view this student', 'insufficient_privilege')
    const rows: Row[] = []
    for (const a of table('assignments')) {
      const mod = find('modules', a.module_id)
      if (!mod || mod.stack_id !== p_stack_id || !mod.is_published || !a.is_published) continue
      rows.push({
        kind: 'assignment', target_id: a.id, title: a.title, module_title: mod.title,
        attempts_used: table('assignment_submissions').filter((s) => s.assignment_id === a.id && s.user_id === p_user_id).length,
        attempts_allowed: a.max_attempts === null ? null : a.max_attempts + extraAttempts(p_user_id, a.id, null),
        passed: assignmentPassed(p_user_id, a.id),
      })
    }
    const e = table('exams').find((x) => x.stack_id === p_stack_id && x.is_published)
    if (e) {
      rows.push({
        kind: 'exam', target_id: e.id, title: e.title, module_title: null,
        attempts_used: table('exam_attempts').filter((a) => a.exam_id === e.id && a.user_id === p_user_id).length,
        attempts_allowed: e.max_attempts === null ? null : e.max_attempts + extraAttempts(p_user_id, null, e.id),
        passed: table('exam_attempts').some((a) => a.exam_id === e.id && a.user_id === p_user_id && a.passed),
      })
    }
    return rows
  },
  grant_extra_attempts({ p_user_id, p_assignment_id, p_exam_id, p_extra }) {
    const stack = p_assignment_id ? stackOfAssignment(p_assignment_id) : find('exams', p_exam_id)?.stack_id
    if (!stack || !isManager(stack)) fail('Not allowed to do that', 'insufficient_privilege')
    table('attempt_grants').push({ id: uid(), user_id: p_user_id, assignment_id: p_assignment_id, exam_id: p_exam_id, extra: p_extra, granted_by: state.userId, created_at: now() })
    audit('grant_attempts', p_assignment_id ? 'assignment' : 'exam', p_assignment_id ?? p_exam_id, { user_id: p_user_id, extra: p_extra })
  },
  save_quiz({ p_assignment_id, p_questions }) {
    const stack = stackOfAssignment(p_assignment_id)
    if (!stack || !isManager(stack)) fail('Not allowed to edit this quiz', 'insufficient_privilege')
    const a = find('assignments', p_assignment_id)!
    if (a.type !== 'quiz') fail('This assignment is not a quiz')
    if (a.is_published && p_questions.length === 0) fail('A published quiz needs at least one question')
    saveQuestions('assignment', p_assignment_id, p_questions)
  },
  save_exam_questions({ p_exam_id, p_questions }) {
    const e = find('exams', p_exam_id)
    if (!e || !isManager(e.stack_id)) fail('Not allowed to edit this exam', 'insufficient_privilege')
    if (e!.is_published && p_questions.length === 0) fail('A published exam needs at least one question')
    saveQuestions('exam', p_exam_id, p_questions)
  },
  reorder_modules({ p_stack_id, p_ids }) {
    if (!isManager(p_stack_id)) fail('Not allowed to do that', 'insufficient_privilege')
    ;(p_ids as string[]).forEach((id, i) => {
      const m = find('modules', id)
      if (m && m.stack_id === p_stack_id) m.order_index = i + 1
    })
  },
  reorder_lessons({ p_module_id, p_ids }) {
    const m = find('modules', p_module_id)
    if (!m || !isManager(m.stack_id)) fail('Not allowed to do that', 'insufficient_privilege')
    ;(p_ids as string[]).forEach((id, i) => {
      const l = find('lessons', id)
      if (l && l.module_id === p_module_id) l.order_index = i + 1
    })
  },
  my_exam: () => myExam(),
  start_exam({ p_exam_id }) {
    const user = requireUser()
    const s = myExam()
    if (!s || s.exam_id !== p_exam_id) fail('This exam is not available to you', 'insufficient_privilege')
    switch (s.state) {
      case 'in_progress': return s
      case 'ready': break
      case 'locked': fail('Complete every module before taking the final exam'); break
      case 'cooldown': fail('You can try again after the waiting period'); break
      case 'exhausted': fail('You have used all attempts for this exam'); break
      default: fail('You have already passed this exam')
    }
    const used = table('exam_attempts').filter((a) => a.exam_id === p_exam_id && a.user_id === user.id)
    table('exam_attempts').push({ id: uid(), exam_id: p_exam_id, user_id: user.id, attempt: used.length + 1, status: 'in_progress', started_at: now(), submitted_at: null, answers: null, score: null, max_score: null, passed: null })
    return myExam()
  },
  submit_exam({ p_attempt_id, p_answers }) {
    const user = requireUser()
    const a = table('exam_attempts').find((x) => x.id === p_attempt_id && x.user_id === user.id)
    if (!a) fail('Attempt not found', 'no_data_found')
    if (a!.status !== 'in_progress') fail('This attempt was already submitted')
    const e = find('exams', a!.exam_id)!
    if (e.time_limit_minutes && Date.now() > Date.parse(a!.started_at) + (e.time_limit_minutes + 2) * 60_000) {
      Object.assign(a!, { status: 'expired', submitted_at: now(), score: 0, passed: false })
      return { score: 0, max_score: 0, percent: 0, passed: false, expired: true, certificate_id: null }
    }
    const qs = table('exam_questions').filter((q) => q.exam_id === e.id)
    const { total, earned, count } = gradeAnswers(qs, table('exam_answer_keys'), p_answers)
    if (p_answers.length !== count) fail('Answer every question before submitting')
    const percent = Math.round((earned * 100) / total)
    const passed = percent >= e.pass_mark
    Object.assign(a!, { status: 'submitted', submitted_at: now(), answers: p_answers, score: earned, max_score: total, passed })
    const certificate_id = passed ? issueCertificate(user.id, e.stack_id) : null
    return { score: earned, max_score: total, percent, passed, expired: false, certificate_id }
  },
  verify_certificate({ p_number }) {
    const c = table('certificates').find((x) => x.certificate_no === String(p_number).trim().toUpperCase())
    return c ? [{ certificate_no: c.certificate_no, status: c.revoked_at ? 'revoked' : 'valid', student_name: c.student_name, stack_name: c.stack_name, issued_at: c.issued_at, revoked_at: c.revoked_at }] : []
  },
  revoke_certificate({ p_id, p_reason }) {
    requireAdmin()
    const c = find('certificates', p_id)
    if (!c || c.revoked_at) fail('Certificate not found or already revoked', 'no_data_found')
    Object.assign(c!, { revoked_at: now(), revoked_reason: (p_reason ?? '').trim() || null })
    audit('revoke_certificate', 'certificate', p_id, { reason: p_reason })
  },
  reissue_certificate({ p_id }) {
    requireAdmin()
    const c = find('certificates', p_id)
    if (!c) fail('Certificate not found', 'no_data_found')
    const profile = find('profiles', c!.user_id)!
    if (!c!.revoked_at) Object.assign(c!, { revoked_at: now(), revoked_reason: 'Reissued' })
    const id = uid()
    table('certificates').push({
      ...c, id, certificate_no: `RTS-${new Date().getFullYear()}-${uid().replace(/-/g, '').slice(0, 10).toUpperCase()}`, student_name: profile.full_name || profile.email,
      issued_at: now(), revoked_at: null, revoked_reason: null, replaced_by: null, emailed_at: null,
      signatories: table('certificate_signatories').filter((s) => s.is_active).sort((a, b) => a.display_order - b.display_order).map((s) => ({ name: s.name, title: s.title, signature_path: s.signature_path })),
    })
    c!.replaced_by = id
    audit('reissue_certificate', 'certificate', id, { replaces: p_id })
    return id
  },
  list_invitations() {
    requireAdmin()
    return table('invitations')
      .map((i): Row => ({
        ...i,
        stack_name: find('stacks', i.stack_id)?.name ?? '-',
        progress: i.status === 'pending' ? 'sent' : i.status === 'accepted' ? 'joined' : 'revoked',
        last_sent_at: i.last_sent_at ?? i.created_at,
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
  },
  revoke_invitation({ p_invitation_id }) {
    requireAdmin()
    const i = find('invitations', p_invitation_id)
    if (i && i.status === 'pending') i.status = 'revoked'
    audit('revoke_invitation', 'invitation', p_invitation_id)
  },
  admin_set_role({ p_user_id, p_role }) {
    requireAdmin()
    if (p_user_id === state.userId) fail('You cannot change your own role')
    const p = find('profiles', p_user_id)
    if (!p) fail('Unknown user', 'no_data_found')
    p!.role = p_role
    audit('set_role', 'profile', p_user_id, { role: p_role })
  },
  remove_lead_from_stack({ p_user_id, p_stack_id }) {
    requireAdmin()
    state.db.stack_leads = table('stack_leads').filter((l) => !(l.user_id === p_user_id && l.stack_id === p_stack_id))
    audit('remove_lead', 'stack_lead', p_user_id, { stack_id: p_stack_id })
  },
  public_stack_outline({ p_slug }) {
    const s = table('stacks').find((x) => x.slug === p_slug && x.is_active)
    if (!s) return []
    const rows: Row[] = table('modules')
      .filter((m) => m.stack_id === s.id && m.is_published)
      .sort((a, b) => a.order_index - b.order_index)
      .map((m, i) => {
        const ls = table('lessons').filter((l) => l.module_id === m.id && l.is_published)
        return {
          kind: 'module', module_number: i + 1, title: m.title, description: m.description, lesson_count: ls.length,
          video_count: ls.filter((l) => l.lesson_type === 'video').length, reading_count: ls.filter((l) => l.lesson_type !== 'video').length,
          total_minutes: ls.reduce((n, l) => n + (l.duration_minutes ?? 0), 0),
          has_assignment: table('assignments').some((a) => a.module_id === m.id && a.is_published), question_count: null, time_limit_minutes: null,
        }
      })
    const e = table('exams').find((x) => x.stack_id === s.id && x.is_published)
    if (e) {
      rows.push({
        kind: 'exam', module_number: null, title: e.title, description: null, lesson_count: null, video_count: null, reading_count: null, total_minutes: null,
        has_assignment: null, question_count: table('exam_questions').filter((q) => q.exam_id === e.id).length, time_limit_minutes: e.time_limit_minutes,
      })
    }
    return rows
  },
}

// ---------------------------------------------------------------- Edge Functions

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Adds (or re-uses) a pending invitation. Returns 'assigned' when an existing lead is simply given the stack. */
function inviteOne(email: string, stackId: string, role: 'stack_lead' | 'student'): 'invited' | 'assigned' | 'added' | 'duplicate' {
  const stack = find('stacks', stackId)
  if (!stack || !stack.is_active) fail('Unknown or inactive stack', 'foreign_key_violation')
  const existing = table('profiles').find((p) => p.email.toLowerCase() === email)
  if (role === 'stack_lead') {
    if (!isAdmin()) fail('Admins only', 'insufficient_privilege')
    if (existing && existing.role !== 'stack_lead') fail(`This email already belongs to a ${existing.role} account`)
    if (existing) {
      if (!table('stack_leads').some((l) => l.user_id === existing.id && l.stack_id === stackId)) {
        table('stack_leads').push({ user_id: existing.id, stack_id: stackId, created_at: now() })
        audit('assign_lead', 'stack_lead', existing.id, { stack_id: stackId })
      }
      return 'assigned'
    }
  } else {
    if (!isManager(stackId)) fail('You can only invite students to your own stacks', 'insufficient_privilege')
    if (existing && existing.role !== 'student') fail(`This email already belongs to a ${existing.role} account`)
    if (existing) {
      if (memberRows(existing.id).some((m) => m.stack_id === stackId && m.status !== 'withdrawn')) return 'duplicate'
      table('stack_members').push({ id: uid(), user_id: existing.id, stack_id: stackId, status: 'active', joined_at: now(), ended_at: null })
      return 'added'
    }
  }
  if (table('invitations').some((i) => i.email === email && i.stack_id === stackId && i.role === role && i.status === 'pending')) return 'duplicate'
  const id = uid()
  table('invitations').push({ id, email, role, stack_id: stackId, status: 'pending', created_at: now(), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), invited_by: state.userId })
  audit(role === 'stack_lead' ? 'invite_lead' : 'invite_student', 'invitation', id, { email, stack_id: stackId })
  return 'invited'
}

export const functions: Record<string, (body: any) => any> = {
  'invite-user'({ email, stack_id }) {
    const e = String(email ?? '').trim().toLowerCase()
    if (!EMAIL.test(e)) fail('Enter a valid email address.', 'P0001')
    const r = inviteOne(e, stack_id, 'stack_lead')
    return r === 'invited' ? { status: 'invited' } : { status: 'assigned' }
  },
  'resend-invitation'({ invitation_id }) {
    requireAdmin()
    const i = find('invitations', invitation_id)
    if (!i || i.status !== 'pending') fail('This invitation is no longer active. Send a new one instead.')
    i!.last_sent_at = now()
    audit('resend_invitation', 'invitation', invitation_id, { email: i!.email })
    return { status: 'resent', kind: 'invite' }
  },
  'bulk-invite'({ stack_id, role, rows }) {
    const results = (rows as { email: string; full_name?: string }[]).map((row) => {
      const email = String(row.email ?? '').trim().toLowerCase()
      if (!EMAIL.test(email)) return { email, status: 'invalid', message: 'Not a valid email address' }
      try {
        return { email, status: inviteOne(email, stack_id, role), message: '' }
      } catch (e) {
        return { email, status: 'failed', message: e instanceof PgError ? e.message : 'Could not invite' }
      }
    })
    return { results }
  },
  'review-application'({ application_id, approve, note }) {
    const app = find('stack_applications', application_id)
    if (!app || !isManager(app.stack_id)) fail('Application not found.', 'no_data_found')
    if (app!.status !== 'pending') fail('Application was already reviewed.')
    app!.status = approve ? 'approved' : 'rejected'
    app!.review_note = note ?? null
    app!.reviewed_at = now()
    if (!approve) {
      audit('reject_application', 'application', app!.id, { email: app!.email })
      return { status: 'rejected', emailSent: true }
    }
    audit('approve_application', 'application', app!.id, { email: app!.email })
    const result = inviteOne(app!.email.toLowerCase(), app!.stack_id, 'student')
    return result === 'added' ? { status: 'added' } : { status: 'approved', emailSent: true }
  },
  'send-certificate-email'({ certificate_id }) {
    const c = find('certificates', certificate_id)
    if (c) c.emailed_at = now()
    return { ok: true }
  },
}

