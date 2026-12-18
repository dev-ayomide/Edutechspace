import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubEnv('VITE_DEMO_MODE', 'true')

async function load() {
  vi.resetModules()
  sessionStorage.clear()
  const { supabase } = await import('@/lib/supabase')
  const engine = await import('@/demo/engine')
  engine.resetDemo()
  const signIn = (email: string) => supabase.auth.signInWithPassword({ email, password: 'demo1234' })
  return { supabase, signIn }
}

describe('demo backend', () => {
  let ctx: Awaited<ReturnType<typeof load>>
  beforeEach(async () => {
    ctx = await load()
  })

  it('rejects a wrong password and signs the three demo roles in', async () => {
    const bad = await ctx.supabase.auth.signInWithPassword({ email: 'student@demo.runtech', password: 'nope' })
    expect(bad.error).toBeTruthy()
    for (const e of ['student@demo.runtech', 'lead@demo.runtech', 'admin@demo.runtech']) {
      expect((await ctx.signIn(e)).error).toBeNull()
    }
  })

  it('shows a student only unlocked content, with the project as an object embed', async () => {
    await ctx.signIn('student@demo.runtech')
    const { fetchStackContent } = await import('@/features/learning/api')
    const content = await fetchStackContent('stack-frontend')
    expect(content).toHaveLength(5)
    expect(content[2]!.lessons.length).toBeGreaterThan(0) // module 3 is open
    expect(content[3]!.lessons).toHaveLength(0) // module 4 is locked: hidden like RLS does
    expect(content[1]!.assignments[0]!.type).toBe('submission')
  })

  it('computes module states and progress', async () => {
    await ctx.signIn('student@demo.runtech')
    const { fetchMyModuleStates, fetchMyProgress } = await import('@/features/learning/api')
    const states = await fetchMyModuleStates()
    expect(states.map((s) => s.unlocked)).toEqual([true, true, true, false, false])
    expect(states[0]!.complete).toBe(true)
    expect((await fetchMyProgress())!.overall).toBeGreaterThan(0)
  })

  it('grades a quiz on the server side and blocks further attempts once passed', async () => {
    await ctx.signIn('student@demo.runtech')
    const { completeLesson, submitQuiz, fetchMyModuleStates } = await import('@/features/learning/api')
    for (const id of ['stack-frontend-m3-l3', 'stack-frontend-m3-l4']) await completeLesson(id)
    const bad = await submitQuiz('stack-frontend-m3-a', [2, 0, 1, 1])
    expect(bad.passed).toBe(false)
    const good = await submitQuiz('stack-frontend-m3-a', [0, 1, 0, 0])
    expect(good).toMatchObject({ score: 100, passed: true })
    await expect(submitQuiz('stack-frontend-m3-a', [0, 1, 0, 0])).rejects.toMatchObject({ message: expect.stringContaining('already passed') })
    expect((await fetchMyModuleStates())[3]!.unlocked).toBe(true)
  })

  it('lets a lead grade a waiting project and then the student sees it', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { listProjectSubmissions, gradeSubmission } = await import('@/features/reviews/api')
    const items = await listProjectSubmissions()
    const waiting = items.filter((i) => i.status === 'submitted')
    expect(waiting.length).toBeGreaterThanOrEqual(2)
    expect(waiting[0]!.profiles?.email).toContain('@demo.runtech')
    expect(waiting[0]!.assignments.modules?.stacks?.name).toBe('Frontend Development')
    await gradeSubmission(waiting[0]!.id, 90, 'Great', false)
    const after = await listProjectSubmissions()
    expect(after.find((i) => i.id === waiting[0]!.id)!.status).toBe('graded')
  })

  it('shows the lead only their roster and applications', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { fetchRoster } = await import('@/features/roster/api')
    const roster = await fetchRoster('stack-frontend')
    expect(roster.length).toBeGreaterThanOrEqual(10)
    await expect(fetchRoster('stack-backend')).rejects.toBeTruthy()
    const { listApplications } = await import('@/features/admissions/api')
    const apps = await listApplications()
    expect(apps.every((a) => a.stack_id === 'stack-frontend')).toBe(true)
  })

  it('keeps students out of other people’s data', async () => {
    await ctx.signIn('student@demo.runtech')
    const { data } = await ctx.supabase.from('profiles').select('*')
    expect(data).toHaveLength(1)
    const inv = await ctx.supabase.from('invitations').select('*')
    expect(inv.data).toHaveLength(0)
  })

  it('imports nothing for a student but lets a lead create modules and lessons', async () => {
    await ctx.signIn('student@demo.runtech')
    const denied = await ctx.supabase.from('modules').insert({ stack_id: 'stack-frontend', title: 'Nope' })
    expect(denied.error?.code).toBe('42501')
    await ctx.signIn('lead@demo.runtech')
    const made = await ctx.supabase.from('modules').insert({ stack_id: 'stack-frontend', title: 'New one' }).select('id, order_index').single()
    expect(made.data!.order_index).toBe(6)
  })

  it('issues a verifiable certificate when the exam is passed, and admin can revoke it', async () => {
    await ctx.signIn('admin@demo.runtech')
    const { listAllCertificates, revokeCertificate } = await import('@/features/certificates/api')
    const certs = await listAllCertificates()
    expect(certs[0]!.profiles?.email).toBe('chidi.okafor@demo.runtech')
    const { verifyCertificate } = await import('@/features/certificates/api')
    expect((await verifyCertificate('rts-2026-demo000001'))!.status).toBe('valid')
    await revokeCertificate(certs[0]!.id, 'test')
    expect((await verifyCertificate('RTS-2026-DEMO000001'))!.status).toBe('revoked')
  })

  it('admin sees counts, stacks with lead counts, invitations and the audit log', async () => {
    await ctx.signIn('admin@demo.runtech')
    const { fetchOverview, listInvitations, listAuditLog } = await import('@/features/admin/api')
    const o = await fetchOverview()
    expect(o).toMatchObject({ stacks: 8, leads: 2, pendingApplications: 4 })
    const invitations = await listInvitations()
    expect(invitations[0]).toMatchObject({ stack_name: expect.any(String), progress: 'sent' })
    const { resendInvitation } = await import('@/features/admin/api')
    expect(await resendInvitation(invitations[0]!.id)).toMatchObject({ kind: 'invite' })
    expect((await listAuditLog(10)).length).toBeGreaterThan(0)
    const { listStackSummaries } = await import('@/features/stacks/api')
    const fe = (await listStackSummaries()).find((s) => s.slug === 'frontend')!
    expect(fe.lead_count).toBe(1)
    expect(fe.member_count).toBeGreaterThan(5)
  })

  it('serves the public course outline to signed-out visitors', async () => {
    const { fetchStackOutline } = await import('@/features/stacks/api')
    const rows = await fetchStackOutline('frontend')
    expect(rows.filter((r) => r.kind === 'module')).toHaveLength(5)
    expect(rows.at(-1)!.kind).toBe('exam')
  })

  it('approving an application invites the student', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { listApplications, reviewApplication } = await import('@/features/admissions/api')
    const app = (await listApplications()).find((a) => a.status === 'pending')!
    expect(await reviewApplication(app.id, true, '')).toMatchObject({ status: 'approved' })
  })

  it('bulk-imports a course as drafts, with quizzes, and can publish it', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { parseOutline, OUTLINE_TEMPLATE } = await import('@/features/content/bulk/parse')
    const { importCourse } = await import('@/features/content/bulk/import')
    const { listModulesWithLessons } = await import('@/features/content/api')
    const before = (await listModulesWithLessons('stack-frontend')).length
    const parsed = parseOutline(OUTLINE_TEMPLATE)
    const summary = await importCourse('stack-frontend', parsed.modules, { publish: false })
    expect(summary).toMatchObject({ modules: 2, lessons: 4, questions: 1 })
    const draft = (await listModulesWithLessons('stack-frontend')).slice(before)
    expect(draft.map((m) => m.title)).toEqual(['How the web works', 'HTML and accessibility'])
    expect(draft.every((m) => !m.is_published)).toBe(true)
    expect(draft[0]!.assignments[0]!.type).toBe('quiz')
    const { fetchQuizForEditing } = await import('@/features/assignments/api')
    expect((await fetchQuizForEditing(draft[0]!.assignments[0]!.id))[0]).toMatchObject({ correct_index: 1 })

    const live = await importCourse('stack-frontend', parsed.modules, { publish: true })
    expect(live.published).toBeGreaterThan(0)
    const all = await listModulesWithLessons('stack-frontend')
    expect(all.at(-1)!.is_published).toBe(true)
  })

  it('rolls the import back when a step fails', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { importCourse } = await import('@/features/content/bulk/import')
    const { listModulesWithLessons } = await import('@/features/content/api')
    const before = (await listModulesWithLessons('stack-frontend')).length
    const bad = [
      { title: 'Fine', description: '', lessons: [], assignment: null, line: 1 },
      // a quiz with a correct answer index outside its options is refused by save_quiz
      { title: 'Broken', description: '', lessons: [], line: 2, assignment: { type: 'quiz' as const, title: 'Quiz', instructions: '', pass_mark: 60, max_attempts: 2, line: 3, questions: [{ prompt: 'Q', options: ['a', 'b'], correct_index: 5, points: 1 }] } },
    ]
    await expect(importCourse('stack-frontend', bad, { publish: false })).rejects.toBeTruthy()
    expect((await listModulesWithLessons('stack-frontend')).length).toBe(before)
  })

  it('bulk-invites students as a lead, and refuses another lead’s stack', async () => {
    await ctx.signIn('lead@demo.runtech')
    const { bulkInvite } = await import('@/features/invites/api')
    const rows = [
      { email: 'New.Person@example.com', full_name: 'New Person' },
      { email: 'new.person@example.com', full_name: '' },
      { email: 'oops', full_name: '' },
      { email: 'chidi.okafor@demo.runtech', full_name: '' },
    ]
    const res = await bulkInvite('stack-frontend', 'student', rows)
    expect(res.map((r) => r.status)).toEqual(['invited', 'duplicate', 'invalid', 'duplicate'])
    const again = await bulkInvite('stack-frontend', 'student', [{ email: 'new.person@example.com', full_name: '' }])
    expect(again[0]!.status).toBe('duplicate')
    const denied = await bulkInvite('stack-backend', 'student', [{ email: 'x@example.com', full_name: '' }])
    expect(denied[0]!.status).toBe('failed')
    const asLead = await bulkInvite('stack-frontend', 'stack_lead', [{ email: 'x@example.com', full_name: '' }])
    expect(asLead[0]!.status).toBe('failed')
  })

  it('lets an admin invite leads, assigning an existing lead directly', async () => {
    await ctx.signIn('admin@demo.runtech')
    const { bulkInvite } = await import('@/features/invites/api')
    const res = await bulkInvite('stack-data-analysis', 'stack_lead', [
      { email: 'lead@demo.runtech', full_name: '' },
      { email: 'brand.new@example.com', full_name: 'Brand New' },
    ])
    expect(res.map((r) => r.status)).toEqual(['assigned', 'invited'])
  })
})
