# Investor demo, bulk course upload, and onboarding leads and students

## 1. The demo (no backend, no real data)

`VITE_DEMO_MODE=true` builds a copy of the app that runs **entirely in the browser** on made-up data
(`src/demo/`). It never contacts Supabase, so it cannot touch live data, and the live site is a separate build that
does not contain any demo code (checked: the production bundle has none of it).

- Login page shows three one-click buttons: **Student** (Ada Obi, part-way through Frontend), **Stack lead**
  (Kemi Adewale, leads Frontend) and **Admin** (Tola Adeyemi). Typing works too: any of
  `student@demo.runtech`, `lead@demo.runtech`, `admin@demo.runtech` with password `demo1234`.
- A small "Demo with sample data" tag sits bottom-left on every page. Changes (quizzes, grades, imports, invites)
  work on screen and **reset when the page is refreshed**; two people testing at once cannot affect each other.
- Sample data: 8 stacks, a full 5-module Frontend course with quizzes, two projects and a final exam, 12 made-up
  students at different stages, 4 applications waiting, 2 projects waiting to be graded, one issued certificate
  (verify at `/verify/RTS-2026-DEMO000001`), placeholder signatories.
- Video lessons link to public YouTube tutorials. **Open each once before the demo to confirm they still play**
  (`src/demo/seed.ts`, search `YT(`); swap an id if one is gone.

Run it locally: `npm run dev:demo` (port 5176). Build it: `npm run build:demo` (output `dist/`).
Check every screen as every role, desktop and phone: `npm run dev:demo`, then `node scripts/demo-crawl.mjs`.

### Put it online for the VC (no new accounts)

Your existing Vercel project gives every branch its own preview link.

1. Push a branch called `demo`.
2. Vercel > your project > Settings > Environment Variables. Add these three, scope **Preview** only and set
   the branch to `demo` (so no other preview and never production is affected):
   `VITE_DEMO_MODE=true`, `VITE_SUPABASE_URL=https://demo.invalid`, `VITE_SUPABASE_ANON_KEY=demo`
3. Vercel > Settings > Deployment Protection: set Preview to "Only Preview Deployments protection disabled"
   (or switch Vercel Authentication off for previews), otherwise the VC is asked to log in to Vercel.
4. Redeploy the `demo` branch, open its preview link **in a private window** to check it, then send that link.
   Production (`learn.runtechspace.com.ng`, `master`) is untouched.

### A 6-minute walk-through that shows the whole product

1. Public site, a stack's course page, the Apply form.
2. **Student** (Ada): overview, open a lesson, mark it done, take the CSS quiz, see the next module unlock.
3. **Stack lead** (Kemi): Overview, Applications (approve one), Review queue (grade a project), Students
   (progress, give an extra attempt), **Content > Import course > Try an example > Import**.
4. **Stack lead > Students > Invite students**: paste a few emails, show the result list.
5. **Admin** (Tola): Overview, Lead invitations > "Invite many at once", Certificates (open, verify, revoke), Audit log.
6. Public verify page for the certificate number.

## 2. Bulk course upload (stack leads)

Content > **Import course**. Paste an outline, or upload a `.md` / `.txt` / `.csv` file. A preview shows every
module, lesson and quiz and lists problems (red = must fix, grey = finish later). Everything arrives as **drafts**
unless "Publish everything that is complete" is ticked, existing modules are never touched, and if anything fails
the import is undone. Templates can be downloaded from the dialog.

```
# Module title
Optional description.
## Video: Lesson title | https://youtu.be/xxxx | 12      <- type, title | link | minutes
## PDF: Cheat sheet | https://example.com/file.pdf
## Text: Reading title
The lines below are the lesson text.
## Quiz: Check yourself | pass 70 | attempts 2
Q: Question?
- [ ] Wrong
- [x] Right
## Project: Build a thing | pass 60                      <- a module has one quiz OR one project
Instructions for students.
```

Spreadsheet version (Google Sheets > Download CSV): columns `module,type,title,link,minutes,content`, type is one of
`module, video, pdf, text, quiz, project, question`. For a `question` row, `title` is the question and `content` is
the options separated by `|` with the correct one starting `*`.

Files uploaded from a computer (MP4/PDF) are not bulk-importable: use links (YouTube, Drive, Vimeo), or add the
file to a single lesson afterwards with the normal lesson editor.

**Why no AI agent:** the outline format already makes a whole course a 2-minute paste, costs nothing and never
invents content. If leads want "turn my lecture notes into this outline", that is a small add-on later (an Edge
Function calling Claude that outputs this same format, which the preview then checks like any other).

## 3. Bulk invites (after the demo)

New in this change: `supabase/migrations/20261130000001_student_invitations.sql` and the Edge Function
`supabase/functions/bulk-invite`. **Both were applied to the live project on 2026-11-29.** To set up another project, with the CLI linked to it:

```bash
# 1. Apply ONLY the new migration. Do not use `supabase db push` here: the live project has no migration history
#    recorded (everything was applied from the SQL editor), so a push would try to re-apply every migration.
supabase db query --remote --yes -f supabase/migrations/20261130000001_student_invitations.sql
# 2. Deploy only this function (add --use-api if Docker is not running)
supabase functions deploy bulk-invite --use-api --yes
```

Then onboard in this order:

1. **Stack leads first (admin).** Admin > Lead invitations > **Invite many at once** > "Stack leads" > choose the
   stack > paste emails > Send. One stack per batch. Each lead gets an email, sets a password, and lands in their
   stack. Someone who is already a lead is just added to the stack.
2. **Students (the lead, or admin).** Lead > Students > **Invite students** (their own stack only). Paste emails
   or upload a CSV `email,full_name` (a Gmail "To:" paste or "Name <email>" lines also work). Students get an email,
   set a password, and join the stack. A student can be in only one active stack at a time; the result list says
   who was already in one.
3. Students can still apply on the site; leads approve those on the Applications page as before.

Each person gets a result: invitation sent, added, already invited or in the stack, invalid, or "send later".
**Email limits:** Supabase limits auth emails per hour, and with your own SMTP (Resend) the default is low (about
30 an hour at the time of writing; check Authentication > Rate Limits in the Supabase dashboard). Raise it to
match your Resend plan before sending a few hundred; anything over the limit is reported as "send later" and the
**Retry** button resends only those. Send a first batch of 3-5 people you know and check the emails arrive.

Live-site changes in this work are only these two additions; nothing was applied to the live project.
