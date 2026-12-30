import { RESUME_TEMPLATES, type ResumeTemplateId } from '@/domain/resume-template'

const groups = {
  全部: RESUME_TEMPLATES.map(item => item.id),
  校招: ['classic', 'brilliant', 'modern'],
  社招: ['persian', 'sidebar', 'compact'],
  技术: ['typst', 'compact', 'modern'],
  设计: ['meowth', 'sidebar', 'brilliant'],
  学术: ['typst', 'classic', 'persian'],
} satisfies Record<string, ResumeTemplateId[]>

export type TemplateCategory = keyof typeof groups
export const validCategory = (value: unknown): value is TemplateCategory => typeof value === 'string' && Object.hasOwn(groups, value)
export const templateCategories = Object.keys(groups).filter(validCategory)

export function templatesFor(category: TemplateCategory) {
  const ids: readonly ResumeTemplateId[] = groups[category]
  return RESUME_TEMPLATES.filter(template => ids.includes(template.id))
}
