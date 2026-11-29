import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUp, Plus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { useMyStacks } from '@/features/lead/use-my-stacks'
import { leadKeys } from '@/features/lead/api'
import { deleteAssignment } from '@/features/assignments/api'
import { AssignmentDialog } from '@/features/assignments/assignment-dialog'
import { friendlyError } from '@/lib/errors'
import type { Assignment, Lesson, Module, ModuleWithLessons } from '@/types/domain'
import {
  contentKeys,
  deleteLesson,
  deleteModule,
  listModulesWithLessons,
  reorderLessons,
  reorderModules,
  setLessonPublished,
  setModulePublished,
} from './api'
import { ImportDialog } from './bulk/import-dialog'
import { LessonDialog } from './lesson-dialog'
import { ModuleCard } from './module-card'
import { ModuleDialog } from './module-dialog'
import { moveItem } from './reorder'

type LessonTarget = { module: ModuleWithLessons; lesson: Lesson | null }

export function ContentPage() {
  const queryClient = useQueryClient()
  const { stacks, selected, select, isPending: stacksPending, error: stacksError } = useMyStacks()
  const stackId = selected?.id ?? ''
  const modulesQuery = useQuery({
    queryKey: contentKeys.stack(stackId),
    queryFn: () => listModulesWithLessons(stackId),
    enabled: !!stackId,
  })

  const [moduleDialog, setModuleDialog] = useState<{ open: boolean; module: Module | null }>({
    open: false,
    module: null,
  })
  const [importOpen, setImportOpen] = useState(false)
  const [lessonDialog, setLessonDialog] = useState<{ open: boolean; target: LessonTarget | null }>({
    open: false,
    target: null,
  })
  const [assignmentDialog, setAssignmentDialog] = useState<{
    open: boolean
    module: ModuleWithLessons | null
    assignment: Assignment | null
  }>({ open: false, module: null, assignment: null })
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'module'; module: Module }
    | { kind: 'lesson'; lesson: Lesson }
    | { kind: 'assignment'; assignment: Assignment }
    | null
  >(null)

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: contentKeys.stack(stackId) })
    await queryClient.invalidateQueries({ queryKey: leadKeys.summary(stackId) })
  }
  const run = useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: refresh,
    onError: (e) => toast.error(friendlyError(e)),
  })
  const modules = modulesQuery.data ?? []

  const confirmDelete = () => {
    if (!deleteTarget) return
    const action =
      deleteTarget.kind === 'module'
        ? () => deleteModule(deleteTarget.module.id)
        : deleteTarget.kind === 'lesson'
          ? () => deleteLesson(deleteTarget.lesson)
          : () => deleteAssignment(deleteTarget.assignment.id)
    run.mutate(action, {
      onSuccess: () => {
        toast.success(
          `${deleteTarget.kind[0]!.toUpperCase()}${deleteTarget.kind.slice(1)} deleted.`,
        )
        setDeleteTarget(null)
      },
      onError: () => setDeleteTarget(null),
    })
  }

  if (stacksPending) {
    return (
      <>
        <PageHeader title="Content" />
        <LoadingState />
      </>
    )
  }
  if (stacksError) return <ErrorState message={friendlyError(stacksError)} />
  if (!selected) {
    return (
      <>
        <PageHeader title="Content" />
        <EmptyState
          title="No stack assigned yet"
          description="An admin assigns you to a stack before you can add content."
        />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Content"
        description={`Modules and lessons for ${selected.name}. Drafts are hidden from students.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <FileUp className="size-4" aria-hidden="true" />
              Import course
            </Button>
            <Button onClick={() => setModuleDialog({ open: true, module: null })}>
              <Plus className="size-4" aria-hidden="true" />
              New module
            </Button>
          </div>
        }
      />
      {stacks.length > 1 && (
        <div className="mb-6 max-w-xs">
          <label htmlFor="stack-select" className="mb-1.5 block text-sm font-medium">
            Stack
          </label>
          <Select id="stack-select" value={selected.id} onChange={(e) => select(e.target.value)}>
            {stacks.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      {modulesQuery.isPending && <LoadingState />}
      {modulesQuery.error && (
        <ErrorState
          message={friendlyError(modulesQuery.error)}
          onRetry={() => void modulesQuery.refetch()}
        />
      )}
      {modulesQuery.data && modules.length === 0 && (
        <EmptyState
          title="No modules yet"
          description="Start with the first module of the stack, then add its lessons."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => setImportOpen(true)}>
                <FileUp className="size-4" aria-hidden="true" />
                Import a whole course
              </Button>
              <Button onClick={() => setModuleDialog({ open: true, module: null })}>
                <Plus className="size-4" aria-hidden="true" />
                New module
              </Button>
            </div>
          }
        />
      )}
      <div className="space-y-4">
        {modules.map((module, index) => (
          <ModuleCard
            key={module.id}
            module={module}
            index={index}
            total={modules.length}
            busy={run.isPending}
            onMoveModule={(dir) =>
              run.mutate(() =>
                reorderModules(
                  stackId,
                  moveItem(
                    modules.map((m) => m.id),
                    index,
                    dir,
                  ),
                ),
              )
            }
            onEditModule={() => setModuleDialog({ open: true, module })}
            onDeleteModule={() => setDeleteTarget({ kind: 'module', module })}
            onTogglePublishModule={() =>
              run.mutate(() => setModulePublished(module.id, !module.is_published))
            }
            onAddLesson={() => setLessonDialog({ open: true, target: { module, lesson: null } })}
            onEditAssignment={(assignment) =>
              setAssignmentDialog({ open: true, module, assignment })
            }
            onDeleteAssignment={(assignment) => setDeleteTarget({ kind: 'assignment', assignment })}
            onMoveLesson={(i, dir) =>
              run.mutate(() =>
                reorderLessons(
                  module.id,
                  moveItem(
                    module.lessons.map((l) => l.id),
                    i,
                    dir,
                  ),
                ),
              )
            }
            onEditLesson={(lesson) => setLessonDialog({ open: true, target: { module, lesson } })}
            onDeleteLesson={(lesson) => setDeleteTarget({ kind: 'lesson', lesson })}
            onTogglePublishLesson={(lesson) =>
              run.mutate(() => setLessonPublished(lesson, !lesson.is_published))
            }
          />
        ))}
      </div>

      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        stackId={stackId}
        stackName={selected.name}
        hasExistingModules={modules.length > 0}
        onImported={() => void refresh()}
      />
      <ModuleDialog
        open={moduleDialog.open}
        onOpenChange={(open) => setModuleDialog((s) => ({ ...s, open }))}
        stackId={stackId}
        module={moduleDialog.module}
        onSaved={() => void refresh()}
      />
      {lessonDialog.target && (
        <LessonDialog
          open={lessonDialog.open}
          onOpenChange={(open) => setLessonDialog((s) => ({ ...s, open }))}
          stackId={stackId}
          moduleId={lessonDialog.target.module.id}
          lesson={lessonDialog.target.lesson}
          onSaved={() => void refresh()}
        />
      )}
      {assignmentDialog.module && (
        <AssignmentDialog
          open={assignmentDialog.open}
          onOpenChange={(open) => setAssignmentDialog((st) => ({ ...st, open }))}
          moduleId={assignmentDialog.module.id}
          moduleTitle={assignmentDialog.module.title}
          assignment={assignmentDialog.assignment}
          onSaved={() => void refresh()}
        />
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete this ${deleteTarget?.kind ?? 'item'}?`}
        description={
          deleteTarget?.kind === 'module'
            ? `"${deleteTarget.module.title}" and all of its lessons will be permanently deleted.`
            : deleteTarget?.kind === 'lesson'
              ? `"${deleteTarget.lesson.title}" will be permanently deleted.`
              : deleteTarget?.kind === 'assignment'
                ? `"${deleteTarget.assignment.title}" and every student's attempts at it will be permanently deleted.`
                : ''
        }
        loading={run.isPending}
        onConfirm={confirmDelete}
      />
    </>
  )
}
