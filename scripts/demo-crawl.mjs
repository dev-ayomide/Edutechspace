// Opens every screen of the DEMO build as each role (desktop and phone width) and fails on console errors,
// error screens or horizontal overflow.  Usage: npm run dev:demo   (then in another terminal)   node scripts/demo-crawl.mjs
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL ?? 'http://localhost:5176'
const roles = {
  student: ['/dashboard', '/dashboard/stack', '/dashboard/stack/lessons/stack-frontend-m3-l3', '/dashboard/stack/assignments/stack-frontend-m3-a', '/dashboard/stack/assignments/stack-frontend-m2-a', '/dashboard/exam', '/dashboard/certificate', '/dashboard/progress', '/dashboard/profile'],
  'Stack lead': ['/lead', '/lead/applications', '/lead/reviews', '/lead/students', '/lead/exam', '/lead/content', '/lead/profile'],
  Admin: ['/admin', '/admin/applications', '/admin/stacks', '/admin/invitations', '/admin/signatories', '/admin/certificates', '/admin/content', '/admin/exam', '/admin/students', '/admin/reviews', '/admin/audit', '/admin/users', '/admin/profile'],
}
const publicPages = ['/', '/stacks', '/stacks/frontend', '/join', '/verify/RTS-2026-DEMO000001', '/login']

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome' })
let failures = 0
const check = async (label, role, paths, viewport) => {
  const ctx = await browser.newContext({ viewport })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))
  if (role) {
    await page.goto(`${BASE}/login`)
    await page.getByRole('button', { name: new RegExp(`^${role}`, "i") }).click()
    await page.waitForURL(/dashboard|lead|admin/)
  }
  for (const p of paths) {
    errors.length = 0
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(250)
    const text = await page.locator('body').innerText()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    const bad = /Something went wrong|Page not found|Could not load/i.test(text) || errors.length > 0 || overflow
    if (bad) {
      failures++
      console.log(`FAIL ${label} ${p}: ${overflow ? 'horizontal overflow; ' : ''}${errors.slice(0, 2).join(' | ')}${/Something went wrong|Page not found|Could not load/i.test(text) ? ' [error screen]' : ''}`)
    } else console.log(`ok   ${label} ${p}`)
  }
  await ctx.close()
}
for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 800 }]]) {
  await check(`${name} public`, null, publicPages, viewport)
  for (const [role, paths] of Object.entries(roles)) await check(`${name} ${role}`, role, paths, viewport)
}
await browser.close()
if (failures) {
  console.log(`\n${failures} problem(s)`)
  process.exit(1)
}
console.log('\nAll screens opened cleanly.')
