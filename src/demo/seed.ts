/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO MODE ONLY. Everyone and everything below is made up so RUNTech Space can be shown working end to end
 * without a database. Nothing here is real student data. Built only when VITE_DEMO_MODE=true.
 */
export type Row = Record<string, any>
export type Db = Record<string, Row[]>

export const DEMO_PASSWORD = 'demo1234'

export const DEMO_ACCOUNTS = [
  { role: 'student', label: 'Student', name: 'Ada Obi', email: 'student@demo.runtech', note: 'Mid-way through Frontend Development' },
  { role: 'stack_lead', label: 'Stack lead', name: 'Kemi Adewale', email: 'lead@demo.runtech', note: 'Leads Frontend Development' },
  { role: 'admin', label: 'Admin', name: 'Tola Adeyemi', email: 'admin@demo.runtech', note: 'Runs the whole platform' },
] as const

const DAY = 86_400_000
export const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000).toISOString()
export const uid = () => crypto.randomUUID()

const STACKS: [string, string, string][] = [
  ['data-analysis', 'Data Analysis', 'Collect, clean, analyse and visualise data to drive decisions.'],
  ['frontend', 'Frontend Development', 'Build fast, accessible and interactive web interfaces.'],
  ['backend', 'Backend Development', 'Design APIs, databases and the server-side logic behind products.'],
  ['cloud-devops', 'Cloud Computing / DevOps', 'Deploy, scale and operate software on the cloud with modern DevOps practice.'],
  ['game-development', 'Game Development', 'Design and build games from mechanics to polish.'],
  ['ui-ux', 'UI/UX Design', 'Research, design and prototype products people love to use.'],
  ['product-management', 'Product Management', 'Discover problems, define products and lead them to market.'],
  ['machine-learning', 'Machine Learning', 'Build and evaluate models that learn from data.'],
]

type LessonSpec = [string, 'video' | 'pdf' | 'text', string | null, number, string?]
type QuizSpec = [string, string[], number][]
interface ModuleSpec {
  title: string
  description: string
  lessons: LessonSpec[]
  quiz?: { title: string; questions: QuizSpec }
  project?: { title: string; instructions: string }
}

const YT = (id: string) => `https://www.youtube.com/watch?v=${id}`

const FRONTEND: ModuleSpec[] = [
  {
    title: 'How the web works',
    description: 'What happens between typing an address and seeing a page.',
    lessons: [
      ['Welcome to the Frontend stack', 'text', null, 5, 'Welcome! Over the next weeks you will build real web pages, one module at a time.\n\nEach module has short lessons, then a quiz or a project. Finish it to unlock the next module. At the end there is a final exam, and passing it earns your RUNTech Space certificate.'],
      ['Browsers, servers and requests', 'video', YT('UB1O30fR-EE'), 18],
      ['Reading: the anatomy of a URL', 'text', null, 6, 'A URL has a scheme (https), a host (learn.runtechspace.com.ng), a path (/stacks/frontend) and optional query and fragment parts.\n\nWhen you press Enter the browser looks up the host, opens a connection and sends a request for the path.'],
    ],
    quiz: {
      title: 'Quiz: how the web works',
      questions: [
        ['What does a browser send to a server when you open a page?', ['A request', 'A certificate', 'A stylesheet'], 0],
        ['Which part of https://example.com/stacks says which page you want?', ['https', 'example.com', '/stacks'], 2],
        ['What does the server send back?', ['A response', 'A cookie banner only', 'Nothing'], 0],
      ],
    },
  },
  {
    title: 'HTML and accessibility',
    description: 'Write meaningful markup that works for everyone, including screen reader users.',
    lessons: [
      ['Semantic HTML', 'video', YT('UB1O30fR-EE'), 20],
      ['Forms that work for everyone', 'text', null, 10, 'Every input needs a visible label connected with for and id. Group related fields, show errors in text (not only colour), and make sure the whole form works with the keyboard.'],
      ['Images and alt text', 'text', null, 6, 'Alt text describes what an image means in context. Decorative images get an empty alt so screen readers skip them.'],
    ],
    project: {
      title: 'Project: an accessible sign-up page',
      instructions: 'Build a sign-up page with name, email and password fields.\n\nRequirements:\n- Every field has a label\n- Errors are announced and not shown by colour alone\n- The page works with only a keyboard\n\nSubmit a link to your code (GitHub) or your deployed page.',
    },
  },
  {
    title: 'CSS and responsive layout',
    description: 'Style pages and make them work from a phone to a wide desktop.',
    lessons: [
      ['The box model', 'text', null, 8, 'Every element is a box: content, padding, border, margin. box-sizing: border-box makes widths include padding and border, which is almost always what you want.'],
      ['Selectors and the cascade', 'video', YT('yfoY53QXEnI'), 25],
      ['Flexbox', 'video', YT('yfoY53QXEnI'), 22],
      ['CSS Grid: building page layouts', 'text', null, 12, 'Grid places items in rows and columns. Define columns with grid-template-columns, then let items flow, or place them with grid-area.'],
    ],
    quiz: {
      title: 'Quiz: CSS layout',
      questions: [
        ['Which property makes padding count inside an element\'s width?', ['box-sizing: border-box', 'display: block', 'position: sticky'], 0],
        ['Which layout system is best for a two-dimensional page layout?', ['Float', 'Grid', 'Table'], 1],
        ['What does a media query let you do?', ['Change styles by screen size', 'Load images faster', 'Add animations only'], 0],
        ['Flexbox lays items out along...', ['One axis at a time', 'Both axes at once', 'The z-axis'], 0],
      ],
    },
  },
  {
    title: 'JavaScript essentials',
    description: 'Variables, functions and the DOM: making pages respond to people.',
    lessons: [
      ['Values and variables', 'video', YT('hdI2bqOjy3c'), 28],
      ['Functions', 'text', null, 10, 'A function is a reusable block of code. Give it inputs (parameters) and it can return a result. Arrow functions are a shorter way to write them.'],
      ['Changing the page with the DOM', 'video', YT('hdI2bqOjy3c'), 20],
    ],
    quiz: {
      title: 'Quiz: JavaScript basics',
      questions: [
        ['Which keyword declares a variable that cannot be reassigned?', ['let', 'const', 'var'], 1],
        ['What does a function return if it has no return statement?', ['undefined', '0', 'null'], 0],
        ['What does document.querySelector do?', ['Finds an element on the page', 'Sends a request', 'Saves a file'], 0],
      ],
    },
  },
  {
    title: 'React',
    description: 'Build interfaces from components with state.',
    lessons: [
      ['Components and props', 'video', YT('w7ejDZ8SWv8'), 30],
      ['State and events', 'text', null, 12, 'State is data that changes over time. When state changes, React redraws the parts of the page that depend on it. Use the useState hook to hold it.'],
      ['Thinking in components', 'text', null, 8, 'Break the design into boxes, give each a single job, and pass data down with props.'],
    ],
    project: {
      title: 'Project: a to-do app in React',
      instructions: 'Build a to-do app: add, complete and delete tasks, and show how many are left.\n\nSubmit a link to your repository and, if you can, a deployed version.',
    },
  },
]

const BACKEND: ModuleSpec[] = [
  {
    title: 'What a backend does',
    description: 'APIs, databases and how a request becomes data.',
    lessons: [
      ['Clients, servers and APIs', 'text', null, 8, 'A backend receives requests from apps, applies rules, talks to a database and sends back a response, usually as JSON.'],
      ['Designing a REST API', 'text', null, 12, 'Use nouns for resources (/students), verbs for actions (GET, POST), and status codes to say what happened.'],
    ],
    quiz: { title: 'Quiz: API basics', questions: [['Which verb reads data without changing it?', ['GET', 'POST', 'DELETE'], 0], ['Which status code means created?', ['200', '201', '404'], 1]] },
  },
  {
    title: 'Databases and SQL',
    description: 'Store, query and relate data.',
    lessons: [['Tables, rows and keys', 'text', null, 10, 'A table holds rows of one kind of thing. A primary key identifies a row; a foreign key points to a row in another table.']],
  },
]

const DATA: ModuleSpec[] = [
  {
    title: 'Spreadsheets for analysis',
    description: 'Clean and summarise data before reaching for code.',
    lessons: [['Cleaning messy data', 'text', null, 10, 'Remove duplicates, fix types, handle blanks on purpose, and keep an untouched copy of the raw data.']],
    quiz: { title: 'Quiz: data cleaning', questions: [['What should you keep before cleaning?', ['The raw data', 'Nothing', 'Only the totals'], 0]] },
  },
]

const FIRST = ['Chidi Okafor', 'Funke Alade', 'Emeka Eze', 'Zainab Bello', 'Tunde Ojo', 'Ngozi Nwosu', 'Ibrahim Musa', 'Damilola Ade', 'Blessing Udo', 'Samuel Ogunleye', 'Halima Sani', 'Peter Okoro']
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '')

export function buildSeed(): Db {
  const db: Db = {}
  const t = (name: string) => (db[name] ??= [])
  const stackIds = new Map<string, string>()
  const audit = (action: string, entity: string, entity_id: string | null, actor_id: string | null, meta: Row = {}, days = 1) =>
    t('audit_log').push({ id: t('audit_log').length + 1, actor_id, action, entity, entity_id, meta, created_at: ago(days) })

  STACKS.forEach(([s, name, description], i) => {
    const id = `stack-${s}`
    stackIds.set(s, id)
    t('stacks').push({ id, slug: s, name, description, is_active: true, created_at: ago(60 - i) })
  })
  const fe = stackIds.get('frontend')!
  const be = stackIds.get('backend')!
  const da = stackIds.get('data-analysis')!

  // ----- people
  const person = (id: string, email: string, full_name: string, role: string, phone: string | null = null) =>
    t('profiles').push({ id, email, full_name, phone, avatar_url: null, role })
  person('u-admin', 'admin@demo.runtech', 'Tola Adeyemi', 'admin')
  person('u-lead', 'lead@demo.runtech', 'Kemi Adewale', 'stack_lead', '08031234567')
  person('u-lead2', 'seun.bakare@demo.runtech', 'Seun Bakare', 'stack_lead')
  person('u-ada', 'student@demo.runtech', 'Ada Obi', 'student', '08029876543')
  t('stack_leads').push({ user_id: 'u-lead', stack_id: fe, created_at: ago(40) }, { user_id: 'u-lead2', stack_id: be, created_at: ago(40) })

  // ----- content
  const published = new Map<string, { modules: Row[]; lessons: Row[]; assignments: Row[] }>()
  const addCourse = (stackId: string, specs: ModuleSpec[]) => {
    const out = { modules: [] as Row[], lessons: [] as Row[], assignments: [] as Row[] }
    specs.forEach((m, mi) => {
      const mod = { id: `${stackId}-m${mi + 1}`, stack_id: stackId, title: m.title, description: m.description, order_index: mi + 1, is_published: true, created_at: ago(30) }
      t('modules').push(mod)
      out.modules.push(mod)
      m.lessons.forEach(([title, lesson_type, content_url, duration_minutes, text], li) => {
        const l = {
          id: `${mod.id}-l${li + 1}`, module_id: mod.id, title, description: null, lesson_type, content_url,
          content_path: null, content_text: lesson_type === 'text' ? (text ?? title) : null, duration_minutes,
          order_index: li + 1, is_required: true, is_published: true, created_at: ago(30),
        }
        t('lessons').push(l)
        out.lessons.push(l)
      })
      const asg = m.quiz ?? m.project
      if (asg) {
        const a: Row = {
          id: `${mod.id}-a`, module_id: mod.id, title: m.quiz ? m.quiz.title : m.project!.title,
          type: m.quiz ? 'quiz' : 'submission', instructions: m.project?.instructions ?? null,
          max_score: 100, pass_mark: 60, max_attempts: m.quiz ? 3 : 2, is_published: true, created_at: ago(30),
        }
        t('assignments').push(a)
        out.assignments.push(a)
        m.quiz?.questions.forEach(([prompt, options, correct], qi) => {
          const q = { id: `${a.id}-q${qi + 1}`, assignment_id: a.id, prompt, options, points: 1, order_index: qi + 1 }
          t('assignment_questions').push(q)
          t('assignment_answer_keys').push({ question_id: q.id, correct_index: correct })
        })
      }
    })
    published.set(stackId, out)
    return out
  }
  const feC = addCourse(fe, FRONTEND)
  addCourse(be, BACKEND)
  addCourse(da, DATA)

  // Final exam for Frontend
  const exam = { id: 'exam-fe', stack_id: fe, title: 'Frontend final exam', instructions: 'Answer every question. You need 70% to pass and earn your certificate.', time_limit_minutes: 30, pass_mark: 70, max_attempts: 3, cooldown_hours: 24, is_published: true, created_at: ago(20) }
  t('exams').push(exam)
  const examQs: QuizSpec = [
    ['Which HTML element should hold the main content of a page?', ['<div>', '<main>', '<span>'], 1],
    ['Which attribute connects a label to its input?', ['for', 'class', 'href'], 0],
    ['What does box-sizing: border-box do?', ['Includes padding and border in the width', 'Removes margins', 'Hides overflow'], 0],
    ['Which layout system handles rows and columns together?', ['Grid', 'Float', 'Inline'], 0],
    ['What keyword declares a constant in JavaScript?', ['let', 'var', 'const'], 2],
    ['In React, what holds data that changes over time?', ['State', 'A stylesheet', 'The URL'], 0],
  ]
  examQs.forEach(([prompt, options, correct], i) => {
    const q = { id: `exam-fe-q${i + 1}`, exam_id: exam.id, prompt, options, points: 1, order_index: i + 1 }
    t('exam_questions').push(q)
    t('exam_answer_keys').push({ question_id: q.id, correct_index: correct })
  })

  // ----- signatories (placeholder names, clearly marked)
  ;['President', 'Technical Lead', 'Staff Patron'].forEach((title, i) =>
    t('certificate_signatories').push({ id: `sig-${i + 1}`, name: `Demo ${title}`, title, signature_path: null, display_order: i + 1, is_active: true, created_at: ago(20) }),
  )

  // ----- students and their progress in Frontend
  const completeLesson = (user: string, lessonId: string, days: number) =>
    t('lesson_completions').push({ user_id: user, lesson_id: lessonId, completed_at: ago(days) })
  const gradedSub = (user: string, a: Row, score: number, days: number, attempt = 1) => {
    t('assignment_submissions').push({
      id: uid(), assignment_id: a.id, user_id: user, attempt, content_text: a.type === 'submission' ? 'Here is my work.' : null,
      content_url: a.type === 'submission' ? 'https://github.com/demo/project' : null, file_path: null,
      answers: null, status: 'graded', score, feedback: a.type === 'submission' ? 'Clear structure and good use of labels. Nice work.' : null,
      graded_by: a.type === 'submission' ? 'u-lead' : null, graded_at: ago(days), submitted_at: ago(days, 2),
    })
  }
  /** Moves a student through Frontend: modules before `at` are complete; module `at` has `lessons` done. */
  const progress = (user: string, at: number, lessons: number, days: number) => {
    feC.modules.forEach((m, mi) => {
      const ls = feC.lessons.filter((l) => l.module_id === m.id)
      const a = feC.assignments.find((x) => x.module_id === m.id)
      if (mi < at) {
        ls.forEach((l, i) => completeLesson(user, l.id, days - mi - i * 0.1))
        if (a) gradedSub(user, a, 80 + ((mi * 7) % 18), days - mi - 1)
      } else if (mi === at) ls.slice(0, lessons).forEach((l, i) => completeLesson(user, l.id, 1 + i * 0.2))
    })
  }

  person('u-s0', 'chidi.okafor@demo.runtech', FIRST[0]!, 'student', '08051112233')
  FIRST.slice(1).forEach((name, i) => person(`u-s${i + 1}`, `${slug(name)}@demo.runtech`, name, 'student'))
  const member = (user: string, stack: string, status = 'active', days = 25) =>
    t('stack_members').push({ id: uid(), user_id: user, stack_id: stack, status, joined_at: ago(days), ended_at: null })

  member('u-ada', fe, 'active', 28)
  progress('u-ada', 2, 2, 20)

  // Chidi finished everything and holds a certificate
  member('u-s0', fe, 'completed', 50)
  progress('u-s0', 5, 0, 40)
  t('exam_attempts').push({ id: 'att-chidi', exam_id: exam.id, user_id: 'u-s0', attempt: 1, status: 'submitted', started_at: ago(3, 1), submitted_at: ago(3), answers: [1, 0, 0, 0, 2, 0], score: 6, max_score: 6, passed: true })
  t('certificates').push({
    id: 'cert-chidi', certificate_no: 'RTS-2026-DEMO000001', user_id: 'u-s0', stack_id: fe, student_name: FIRST[0], stack_name: 'Frontend Development',
    final_score: 100, issued_at: ago(3), signatories: t('certificate_signatories').map((s) => ({ name: s.name, title: s.title, signature_path: null })),
    revoked_at: null, revoked_reason: null, replaced_by: null, emailed_at: ago(3),
  })

  // The rest of the cohort at different stages
  const stages: [number, number, number][] = [[2, 3, 12], [3, 1, 9], [1, 2, 14], [3, 0, 7], [4, 1, 6], [0, 2, 10], [1, 0, 16], [2, 0, 11], [0, 1, 3]]
  FIRST.slice(1, 10).forEach((_, i) => {
    const user = `u-s${i + 1}`
    member(user, fe, 'active', 30 - i)
    progress(user, stages[i]![0], stages[i]![1], stages[i]![2])
  })
  // Two students (both currently in module 2) have a project waiting to be graded
  const proj = feC.assignments.find((a) => a.id === `${fe}-m2-a`)!
  ;['u-s3', 'u-s7'].forEach((u, i) => {
    t('assignment_submissions').push({
      id: uid(), assignment_id: proj.id, user_id: u, attempt: 1,
      content_text: i === 0 ? 'I used labels and aria-describedby for errors. Tested with VoiceOver.' : 'Deployed on Netlify, keyboard tested.',
      content_url: i === 0 ? 'https://github.com/zainab-bello/signup-page' : 'https://damilola-signup.netlify.app', file_path: null, answers: null,
      status: 'submitted', score: null, feedback: null, graded_by: null, graded_at: null, submitted_at: ago(0, 3 + i * 5),
    })
  })
  // Make sure both finished the lessons of module 2 before handing in
  ;['u-s3', 'u-s7'].forEach((u) => {
    feC.lessons.filter((l) => l.module_id === `${fe}-m2`).forEach((l) => {
      if (!t('lesson_completions').some((c) => c.user_id === u && c.lesson_id === l.id)) completeLesson(u, l.id, 1)
    })
  })

  // Backend students
  ;['u-s10', 'u-s11'].forEach((u, i) => {
    member(u, be, 'active', 15 + i)
  })

  // ----- applications waiting for a decision (Frontend and others)
  const apps: [string, string, string, string, string][] = [
    ['Oluwaseun Akin', 'seun.akin@example.com', fe, 'I built a landing page with a friend and want to learn properly.', '08010000001'],
    ['Amina Yusuf', 'amina.yusuf@example.com', fe, 'I am a 200 level student and want a first internship in tech.', '08010000002'],
    ['David Eze', 'david.eze@example.com', be, 'I like data and want to build the systems behind apps.', '08010000003'],
    ['Grace Anya', 'grace.anya@example.com', stackIds.get('ui-ux')!, 'I enjoy design and want to learn research and prototyping.', '08010000004'],
  ]
  apps.forEach(([full_name, email, stack_id, motivation, phone], i) =>
    t('stack_applications').push({ id: uid(), full_name, email, phone, stack_id, motivation, status: 'pending', review_note: null, created_at: ago(i, 2), reviewed_at: null }),
  )
  t('stack_applications').push({ id: uid(), full_name: 'Yemi Cole', email: 'yemi.cole@example.com', phone: null, stack_id: fe, motivation: 'Want to learn frontend.', status: 'approved', review_note: null, created_at: ago(6), reviewed_at: ago(5) })

  // ----- invitations and audit log
  t('invitations').push(
    { id: uid(), email: 'new.lead@example.com', role: 'stack_lead', stack_id: stackIds.get('cloud-devops')!, status: 'pending', created_at: ago(2), expires_at: ago(-5), invited_by: 'u-admin' },
    { id: uid(), email: 'yemi.cole@example.com', role: 'student', stack_id: fe, status: 'pending', created_at: ago(5), expires_at: ago(-2), invited_by: 'u-lead' },
  )
  audit('invite_lead', 'invitation', null, 'u-admin', { email: 'seun.bakare@demo.runtech' }, 40)
  audit('approve_application', 'application', null, 'u-lead', { email: 'yemi.cole@example.com' }, 5)
  audit('issue_certificate', 'certificate', 'cert-chidi', 'u-s0', { stack_id: fe }, 3)

  return db
}
