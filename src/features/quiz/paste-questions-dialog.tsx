import { AlertTriangle, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { parseQuestions } from '@/features/content/bulk/parse'
import type { QuestionWithKey } from './schemas'

const EXAMPLE = `Q: Which HTML element holds the main content of a page?
- [ ] <section>
- [x] <main>
- [ ] <div>

Q: What does CSS control?
- [x] How the page looks
- [ ] Where the data is stored`

/**
 * Adds many questions to a quiz or the final exam at once. It only fills the form: nothing is saved until the
 * lead presses Save, so every question can still be checked and edited.
 */
export function PasteQuestionsDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (questions: QuestionWithKey[]) => void
}) {
  const [text, setText] = useState('')
  const parsed = useMemo(() => (text.trim() ? parseQuestions(text) : null), [text])
  const blocked = !parsed || parsed.issues.some((i) => i.severity === 'error')
  const count = parsed?.questions.length ?? 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Paste many questions"
        description="Start each question with Q: and put [x] on the correct option. Check them, then save."
        className="max-w-xl"
      >
        <div className="space-y-4">
          <Textarea
            aria-label="Your questions"
            className="min-h-48 font-mono text-sm"
            placeholder={EXAMPLE}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {parsed && parsed.issues.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto text-sm" aria-live="polite">
              {parsed.issues.map((issue, i) => (
                <li key={i} className="flex items-start gap-2">
                  {issue.severity === 'error' ? (
                    <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Error" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Note" />
                  )}
                  <span>
                    {issue.line > 0 ? `Line ${issue.line}: ` : ''}
                    {issue.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={blocked}
              onClick={() => {
                onAdd(parsed!.questions)
                setText('')
                onOpenChange(false)
              }}
            >
              {blocked || count === 0 ? 'Add questions' : `Add ${count} ${count === 1 ? 'question' : 'questions'}`}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
