# Feedback round: Paper design (November 2026)

The Paper redesign went live on 2026-11-17 (PRs dev-ayomide/Edutechspace#6, #7). The owner is sending two videos to the
executives (excos) and stack leads to collect feedback before opening widely. This file keeps that round's context so any
session can pick it up.

## The videos

Both are made from the local end-to-end run, so they never touch live data. `walkthrough/` is gitignored, so the files
live only on the owner's Mac; rebuild them with the commands below.

| File (in `walkthrough/`) | Length | Size | Contents |
| --- | --- | --- | --- |
| `runtech-space-feedback-short-whatsapp.mp4` | 70 s | 8 MB | Intro card, public-site tour (3D laptop), outro |
| `runtech-space-feedback-short.mp4` | 70 s | 17 MB | Same, higher quality |
| `runtech-space-feedback-full-whatsapp.mp4` | 4 min 34 s | 12 MB | Public site, then every role in action |
| `runtech-space-feedback-full.mp4` | 4 min 34 s | 27 MB | Same, higher quality |

Full film order: public site; admin sets up the platform and invites a lead; lead builds the course; a visitor applies;
lead approves; student learns (lessons, quiz, project); lead grades; student final exam and certificate; anyone verifies
the certificate; admin oversight; "What do you think?" card. The test-only part `10-safety-checks` is left out.

### Rebuilding them

```bash
supabase start                                   # local stack only (see CLAUDE.md about the linked CLI)
export LOCAL_SERVICE_ROLE_KEY=$(supabase status -o env | grep '^SERVICE_ROLE_KEY=' | cut -d'"' -f2)
node scripts/walkthrough/record.mjs              # every role + e2e checks (last run: 96 passed, 0 failed)
node scripts/walkthrough/tour.mjs                # public tour + intro/outro cards
bash scripts/walkthrough/encode.sh               # full + short films
ffmpeg -i walkthrough/runtech-space-feedback-full.mp4 -vf scale=1280:-2 -c:v libx264 -preset slow -crf 27 \
  -movflags +faststart walkthrough/runtech-space-feedback-full-whatsapp.mp4   # WhatsApp copy (short: crf 26)
```

The app must be on http://localhost:5175 pointed at the local backend (`.claude/launch.json` → `dev-local-backend`).
Set `PWCHROME` to a local Chrome for Testing if Playwright's bundled browser is missing. The two expected warnings
(502 from the certificate email, 422 on forgot-password) come from the local stack having no email service.
Tour pacing: `PACE` env var multiplies pauses; wheel ticks stay >= 100 ms apart or headless Chrome stalls the scroll.

## Message sent with the videos

> Good day, excos 👋
>
> Here's a short video of the new **RUNTech Space**, our learning platform for tech stacks at Redeemer's University.
> I'd really love your feedback before we open it fully.
>
> 🔗 **learn.runtechspace.com.ng**
>
> **Please note: it's by invite only for now.** Anyone can open the link and browse the site and the stacks. Getting
> inside the app needs an account, and accounts are only created by invitation. If you'd like to look around inside,
> send me the email address you'd like to use and I'll invite you. You'll get an email with a link to set your password.
>
> **How it works:**
> 1. **Pick a stack.** There are 8: Frontend, Backend, Data Analysis, Cloud/DevOps, UI/UX, Product Management, Machine
>    Learning and Game Development.
> 2. **Apply.** A student fills a short form saying why they want to join that stack.
> 3. **Get admitted.** The stack lead reviews the application. If it's approved, the student gets an email invite to set
>    up their account.
> 4. **Learn and practise.** Each stack is a series of modules: lessons, then either a quiz that's marked straight away
>    or a project the lead grades with written feedback.
> 5. **Final exam.** After the modules, the student takes the stack's final exam.
> 6. **Certificate.** Students who pass get a certificate with a public link anyone (e.g. an employer) can use to check
>    it's genuine.
>
> Stack leads are also added by invitation. They manage their stack's content, admit students, grade projects and follow
> each student's progress.
>
> **What I'd love to hear from you:** your first impression of the site and the look; anything confusing in how it
> works; anything you think is missing for your stack or for students. Reply with notes, or timestamps from the video.

Suggested add-on for the longer video: "There's a short 1-minute version and a fuller 4½-minute one if you want to see
each role."

## Inviting excos who want to look inside

Admin console → Invitations (`/admin/invitations`) invites leads to a stack. Giving someone a look without a stack
role needs a decision (lead on a demo stack, or a new read-only role); ask the owner before adding a role.

## Next

1. Collect feedback (owner pastes it into a session).
2. Group it: design, clarity of the journey, missing features; agree priorities with the owner.
3. Iterate on a branch from `master`, rerun the e2e (`record.mjs`), refresh the videos if the UI changed.
