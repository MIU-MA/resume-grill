import { templateCategories, type TemplateCategory } from './lib/template-categories'

export function TemplateCategories({ value, onSelect }: { value: TemplateCategory; onSelect: (category: TemplateCategory) => void }) {
  return <div className="template-categories" role="group" aria-label="按求职方向筛选模板">
    {templateCategories.map(category => <button type="button" key={category}
      aria-pressed={category === value} onClick={() => onSelect(category)}>{category}</button>)}
  </div>
}
