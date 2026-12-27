type ResumeTextEditorProps = {
  text: string
  analyzing: boolean
  onTextChange: (value: string) => void
}

export function ResumeTextEditor({ text, analyzing, onTextChange }: ResumeTextEditorProps) {
  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <textarea
          className="mx-auto min-h-0 w-full max-w-[1040px] flex-1 resize-none border border-line-strong bg-white p-4 text-body leading-[1.9] text-text-primary focus:border-brand sm:p-5"
          aria-label="简历全文"
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          disabled={analyzing}
          placeholder="先写一段项目、课程或工作经历，再补充你做了什么和结果。"
        />
        <p className="mx-auto mb-0 mt-3 w-full max-w-[1040px] text-meta leading-relaxed text-text-tertiary">可直接粘贴、增删或移动段落。排版不合适时，试试更换模板。</p>
      </div>
    </section>
  )
}
