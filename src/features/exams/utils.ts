import type { ExamState, MyExam } from '@/types/domain'

export const examStateLabel = (exam: MyExam | null): { text: string; hint: string } => {
  if (!exam) return { text: 'Not yet', hint: 'Your stack lead has not published the exam' }
  const labels: Record<ExamState, { text: string; hint: string }> = {
    locked: { text: 'Locked', hint: 'Finish every module first' },
    ready: { text: 'Ready', hint: 'You can start the exam' },
    in_progress: { text: 'In progress', hint: 'You have a running attempt' },
    cooldown: { text: 'Wait', hint: 'You can try again soon' },
    exhausted: { text: 'No attempts left', hint: 'Contact your stack lead' },
    passed: {
      text: 'Passed',
      hint: exam.best_score !== null ? `Best score ${exam.best_score}%` : 'Well done',
    },
  }
  return labels[exam.state]
}

export const attemptsLeft = (
  exam: Pick<MyExam, 'max_attempts' | 'attempts_used'>,
): number | null =>
  exam.max_attempts === null ? null : Math.max(0, exam.max_attempts - exam.attempts_used)

/** What the confirmation says before the final exam goes live (and certificates become possible). */
export function publishWarning(live: number, drafts: number): string {
  const modules = (n: number) => `${n} module${n === 1 ? '' : 's'}`
  if (live === 0) {
    return 'None of your modules are published yet, so nobody can take the exam until you publish some. Publish the exam last, once the whole course is live.'
  }
  const first = `Students who finish the ${live === 1 ? 'published module' : `${live} published modules`} can take this exam, and a student who passes gets their certificate straight away.`
  if (drafts === 0) return `${first} All of your modules are live.`
  return `${first} ${modules(drafts)} ${drafts === 1 ? 'is' : 'are'} still not published and will not count. Publish the exam last, once every module is live.`
}
