import { normalizeResumeStyle, type ResumeStyle } from '@/domain/resume-style'
import { z } from 'zod'
import type { ResumeComposition } from '@/domain/resume-composition'
import type { ResumePhoto } from '@/domain/resume-photo'
import { resumeTemplateId, type ResumeTemplateId } from '@/domain/resume-template'
import { experiencesSchema } from '@/domain/website-experience'
import { PROFILE_LABELS, type ProfileKey } from '@/domain/website-automation'

// A partially typed email or phone number must survive a reload.
const draftSchema = z.object({
  value: z.object({
    profile: z.partialRecord(z.enum(Object.keys(PROFILE_LABELS) as [ProfileKey, ...ProfileKey[]]), z.string().max(200)),
    experiences: experiencesSchema,
    summary: z.string(), skills: z.string(), extra: z.string(),
  }),
  template: z.string(),
  style: z.object({ fontSize: z.number(), lineHeight: z.number(), margin: z.number(), accent: z.string(), fitOnePage: z.boolean(), fontFamily: z.enum(['sans', 'serif']) }).transform(normalizeResumeStyle).optional().catch(undefined),
  photo: z.object({ dataUrl: z.string().regex(/^data:image\/(png|jpeg|webp);base64,/), position: z.enum(['left', 'right']) }).nullish(),
})
type Draft = { value: ResumeComposition; template: ResumeTemplateId; style?: ResumeStyle; photo?: ResumePhoto | null }
const storageKey = 'resume-grill:composition:v1'

export function readCompositionDraft(): Draft | null {
  try {
    const data = draftSchema.parse(JSON.parse(sessionStorage.getItem(storageKey) ?? 'null'))
    return { ...data, template: data.template === 'original' ? 'classic' : resumeTemplateId(data.template) }
  } catch { return null }
}

export function saveCompositionDraft(draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(storageKey, JSON.stringify(draft))
    else sessionStorage.removeItem(storageKey)
    return true
  } catch { return false }
}
