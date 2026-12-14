import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { parseQuestions } from '@/features/content/bulk/parse'
import { PasteQuestionsDialog } from './paste-questions-dialog'

const GOOD = 'Q: One?\n- [ ] no\n- [x] yes\n\n2. Two?\n- [x] a\n- [ ] b\npoints 3'

describe('parseQuestions', () => {
  it('reads questions, the correct option and points', () => {
    const { questions, issues } = parseQuestions(GOOD)
    expect(issues).toEqual([])
    expect(questions).toEqual([
      { prompt: 'One?', options: ['no', 'yes'], correct_index: 1, points: 1 },
      { prompt: 'Two?', options: ['a', 'b'], correct_index: 0, points: 3 },
    ])
  })
  it('ignores heading lines copied from a course outline', () => {
    expect(parseQuestions('## Quiz: Check | pass 70\nQ: One?\n- [x] a\n- [ ] b').questions).toHaveLength(1)
  })
  it('flags a question with no correct option, and empty input', () => {
    expect(parseQuestions('Q: One?\n- [ ] a\n- [ ] b').issues[0]?.message).toMatch(/correct option/)
    expect(parseQuestions('just some notes').issues[0]?.message).toMatch(/No questions found/)
  })
})

describe('PasteQuestionsDialog', () => {
  it('adds the parsed questions', async () => {
    const onAdd = vi.fn()
    const user = userEvent.setup()
    render(<PasteQuestionsDialog open onOpenChange={() => {}} onAdd={onAdd} />)
    await user.click(screen.getByLabelText('Your questions'))
    await user.paste(GOOD)
    await user.click(screen.getByRole('button', { name: 'Add 2 questions' }))
    expect(onAdd).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ prompt: 'One?' })]))
  })
})
