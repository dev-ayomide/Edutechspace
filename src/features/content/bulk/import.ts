import { supabase } from '@/lib/supabase'
import type { ImportModule } from './parse'

export interface ImportOptions {
  /** Publish everything that is complete (a lesson with its link or text, a quiz with questions). Default: drafts. */
  publish: boolean
  onProgress?: (done: number, total: number) => void
}
export interface ImportSummary {
  modules: number
  lessons: number
  questions: number
  published: number
}

const isComplete = (l: ImportModule['lessons'][number]) =>
  l.type === 'text' ? !!l.text?.trim() : !!l.url

/**
 * Writes the parsed course one module at a time (modules keep their order because the database numbers them as
 * they are inserted). Anything is added as a draft unless `publish` is set. If a step fails, the modules created
 * by this import are deleted again, so a half-imported course is never left behind.
 */
export async function importCourse(
  stackId: string,
  modules: ImportModule[],
  { publish, onProgress }: ImportOptions,
): Promise<ImportSummary> {
  const created: string[] = []
  const summary: ImportSummary = { modules: 0, lessons: 0, questions: 0, published: 0 }
  try {
    for (const [i, m] of modules.entries()) {
      const { data: mod, error } = await supabase
        .from('modules')
        .insert({ stack_id: stackId, title: m.title, description: m.description || null, is_published: false })
        .select('id')
        .single()
      if (error) throw error
      const moduleId = (mod as { id: string }).id
      created.push(moduleId)
      summary.modules++

      if (m.lessons.length > 0) {
        const { error: lessonError } = await supabase.from('lessons').insert(
          m.lessons.map((l, n) => ({
            module_id: moduleId,
            title: l.title,
            lesson_type: l.type,
            content_url: l.type === 'text' ? null : l.url,
            content_text: l.type === 'text' ? l.text : null,
            duration_minutes: l.minutes,
            order_index: n + 1,
            is_required: true,
            is_published: false,
          })),
        )
        if (lessonError) throw lessonError
        summary.lessons += m.lessons.length
      }

      let assignmentId: string | null = null
      const a = m.assignment
      if (a) {
        const { data: row, error: aError } = await supabase
          .from('assignments')
          .insert({
            module_id: moduleId,
            title: a.title,
            type: a.type,
            instructions: a.instructions.trim() || null,
            pass_mark: a.pass_mark,
            max_attempts: a.max_attempts,
            max_score: 100,
            is_published: false,
          })
          .select('id')
          .single()
        if (aError) throw aError
        assignmentId = (row as { id: string }).id
        if (a.type === 'quiz' && a.questions.length > 0) {
          const { error: qError } = await supabase.rpc('save_quiz', {
            p_assignment_id: assignmentId,
            p_questions: a.questions.map((q) => ({
              prompt: q.prompt,
              options: q.options,
              correct_index: q.correct_index,
              points: q.points,
            })),
          })
          if (qError) throw qError
          summary.questions += a.questions.length
        }
      }

      if (publish) {
        const ready = m.lessons.filter(isComplete)
        if (ready.length > 0) {
          const { error: pError } = await supabase
            .from('lessons')
            .update({ is_published: true })
            .eq('module_id', moduleId)
            .in('title', ready.map((l) => l.title))
          if (pError) throw pError
          summary.published += ready.length
        }
        if (assignmentId && a && (a.type === 'quiz' ? a.questions.length > 0 : !!a.instructions.trim())) {
          const { error: pError } = await supabase.from('assignments').update({ is_published: true }).eq('id', assignmentId)
          if (pError) throw pError
        }
        const { error: mError } = await supabase.from('modules').update({ is_published: true }).eq('id', moduleId)
        if (mError) throw mError
      }
      onProgress?.(i + 1, modules.length)
    }
    return summary
  } catch (e) {
    if (created.length > 0) await supabase.from('modules').delete().in('id', created)
    throw e
  }
}
