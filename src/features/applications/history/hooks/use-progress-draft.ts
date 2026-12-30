import { z } from 'zod'
import { APPLICATION_STAGES, emptyApplicationProgress, type ApplicationProgress, type ApplicationStage } from '@/domain/application-progress'
import { INTERVIEW_KINDS, type InterviewKind } from '@/domain/interview-strategy'
import { useSessionState } from '@/hooks/use-session-state'

const short = z.string().max(300)
const schema = z.strictObject({
  stage: z.enum(Object.keys(APPLICATION_STAGES) as ApplicationStage[]),
  interviewKind: z.enum(Object.keys(INTERVIEW_KINDS) as InterviewKind[]),
  contact: short, interviewAt: short, followUpAt: short, nextAction: short,
  note: z.string().max(12000),
}).partial()
type Edits = z.infer<typeof schema>
const valid = (value: unknown): value is Edits => schema.safeParse(value).success

export function useProgressDraft(entryId: string, value?: ApplicationProgress) {
  // Overlay only fields edited in this tab. Loading the database or editing
  // the record in the other dialog must still update all untouched fields.
  const [edits, setEdits] = useSessionState<Edits>('application-progress:' + entryId, {}, valid)
  const base = { ...emptyApplicationProgress(), interviewKind: 'technical' as const, ...value }
  const draft = { ...base, ...edits }
  const change = (patch: Edits) => setEdits(current => {
    const next = { ...current, ...patch }
    for (const key of Object.keys(patch) as (keyof Edits)[]) {
      if (patch[key] === base[key]) delete next[key]
    }
    return next
  })
  // A save may finish after the user left the view and resumed editing.
  const clear = () => setEdits(current => {
    const next = { ...current }
    for (const key of Object.keys(edits) as (keyof Edits)[]) {
      if (current[key] === edits[key]) delete next[key]
    }
    return next
  })
  return { draft, change, clear, dirty: Object.keys(edits).length > 0 }
}
