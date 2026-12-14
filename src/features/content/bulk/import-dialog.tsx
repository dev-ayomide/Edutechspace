import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, Download, FileUp, XCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { friendlyError } from '@/lib/errors'
import { importCourse } from './import'
import { CSV_TEMPLATE, OUTLINE_TEMPLATE, hasErrors, parseCourse, totalLessons, totalQuestions } from './parse'

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Lets a stack lead add a whole course at once: paste an outline or upload a file, check the preview, import.
 * Everything arrives as drafts unless "publish now" is ticked, so nothing reaches students by accident.
 */
export function ImportDialog({
  open,
  onOpenChange,
  stackId,
  stackName,
  hasExistingModules,
  onImported,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  stackId: string
  stackName: string
  hasExistingModules: boolean
  onImported: () => void
}) {
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState('')
  const [publish, setPublish] = useState(false)
  const [progress, setProgress] = useState<[number, number] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => (text.trim() ? parseCourse(text, fileName) : null), [text, fileName])
  const blocked = !parsed || hasErrors(parsed)

  const run = useMutation({
    mutationFn: () => importCourse(stackId, parsed!.modules, { publish, onProgress: (d, t) => setProgress([d, t]) }),
    onSuccess: (s) => {
      toast.success(
        `Imported ${s.modules} modules, ${s.lessons} lessons and ${s.questions} quiz questions${publish ? '' : ' as drafts'}.`,
      )
      setText('')
      setFileName('')
      setPublish(false)
      onOpenChange(false)
      onImported()
    },
    onError: (e) => toast.error(`Nothing was imported. ${friendlyError(e)}`),
    onSettled: () => setProgress(null),
  })

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return void toast.error('That file is too large. Keep it under 2 MB.')
    setFileName(file.name)
    setText(await file.text())
  }

  const errors = parsed?.issues.filter((i) => i.severity === 'error') ?? []
  const warnings = parsed?.issues.filter((i) => i.severity === 'warning') ?? []

  return (
    <Dialog open={open} onOpenChange={(o) => !run.isPending && onOpenChange(o)}>
      <DialogContent
        className="max-w-2xl"
        title="Import a course"
        description={`Add many modules, lessons and quizzes to ${stackName} at once. They arrive as drafts for you to check.`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
              <FileUp className="size-4" aria-hidden="true" />
              Upload a file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.tsv,.txt,.md,text/csv,text/plain,text/markdown"
              className="sr-only"
              aria-label="Choose a course file"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => download('course-outline-template.md', OUTLINE_TEMPLATE, 'text/markdown')}>
              <Download className="size-4" aria-hidden="true" />
              Outline template
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => download('course-template.csv', CSV_TEMPLATE, 'text/csv')}>
              <Download className="size-4" aria-hidden="true" />
              Spreadsheet template
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setFileName(''); setText(OUTLINE_TEMPLATE) }}>
              Try an example
            </Button>
          </div>

          <div>
            <label htmlFor="bulk-text" className="mb-1.5 block text-sm font-medium">
              Paste your outline or spreadsheet rows
            </label>
            <Textarea
              id="bulk-text"
              value={text}
              onChange={(e) => { setText(e.target.value); setFileName('') }}
              placeholder={'# Module title\n## Video: Lesson title | https://link | 12\n## Quiz: Check yourself\nQ: Question?\n- [x] Right answer\n- [ ] Wrong answer'}
              className="min-h-40 font-mono text-sm"
              spellCheck={false}
            />
            {fileName && <p className="mt-1 text-xs text-muted-foreground">Loaded {fileName}</p>}
          </div>

          {parsed && (
            <div className="space-y-3" aria-live="polite">
              <p className="text-sm font-semibold">
                {parsed.modules.length} modules, {totalLessons(parsed.modules)} lessons, {totalQuestions(parsed.modules)} quiz questions
              </p>
              {errors.length > 0 && (
                <ul className="space-y-1 rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm" aria-label="Problems to fix">
                  {errors.slice(0, 8).map((i, n) => (
                    <li key={n} className="flex gap-2">
                      <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                      <span>Line {i.line}: {i.message}</span>
                    </li>
                  ))}
                  {errors.length > 8 && <li className="text-muted-foreground">…and {errors.length - 8} more.</li>}
                </ul>
              )}
              {warnings.length > 0 && (
                <ul className="space-y-1 rounded-xl border bg-muted/50 p-3 text-sm" aria-label="Things to finish later">
                  {warnings.slice(0, 5).map((i, n) => (
                    <li key={n} className="flex gap-2">
                      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                      <span>{i.message}</span>
                    </li>
                  ))}
                  {warnings.length > 5 && <li className="text-muted-foreground">…and {warnings.length - 5} more.</li>}
                </ul>
              )}
              {errors.length === 0 && (
                <ol className="max-h-48 space-y-2 overflow-y-auto rounded-xl border p-3 text-sm" aria-label="Preview">
                  {parsed.modules.map((m, n) => (
                    <li key={n}>
                      <p className="font-semibold">{n + 1}. {m.title}</p>
                      <ul className="ml-4 list-disc text-muted-foreground">
                        {m.lessons.map((l, k) => (
                          <li key={k}>{l.title} <span className="text-xs">({l.type}{l.minutes ? `, ${l.minutes} min` : ''})</span></li>
                        ))}
                        {m.assignment && (
                          <li>
                            {m.assignment.title}{' '}
                            <span className="text-xs">({m.assignment.type === 'quiz' ? `quiz, ${m.assignment.questions.length} questions` : 'project'})</span>
                          </li>
                        )}
                      </ul>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} className="mt-1 size-4" />
            <span>
              Publish everything that is complete right away
              <span className="block text-muted-foreground">Leave this off to review the drafts first. Students only see published modules.</span>
            </span>
          </label>
          {hasExistingModules && (
            <p className="text-sm text-muted-foreground">These are added after the modules you already have. Nothing existing is changed.</p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={run.isPending} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" disabled={blocked} loading={run.isPending} onClick={() => run.mutate()}>
            {run.isPending && progress ? `Importing ${progress[0]} of ${progress[1]}` : 'Import course'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
