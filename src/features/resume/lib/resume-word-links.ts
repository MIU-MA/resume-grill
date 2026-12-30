import { escapeXml } from './resume-docx'

// Emit relationships only for text the user actually supplied. The app never
// retrieves a link or inserts remote images or external document parts.
const linkPattern = /https?:\/\/[^\s<>"|｜，。；、（）]+|[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}/gi

function plainRuns(text: string, properties: string) {
  if (!text) return ''
  const content = text.split('\t').map(part => '<w:t xml:space="preserve">' + escapeXml(part) + '</w:t>').join('<w:tab/>')
  return '<w:r>' + (properties ? '<w:rPr>' + properties + '</w:rPr>' : '') + content + '</w:r>'
}

export function wordTextRuns(text: string, links: Map<string, string>, runProperties = '') {
  let start = 0, xml = ''
  for (const match of text.matchAll(linkPattern)) {
    let label = match[0].replace(/[.,;!?]+$/, '')
    while (label.endsWith(')') && !label.includes('(')) label = label.slice(0, -1)
    const target = /^https?:\/\//i.test(label) ? label : 'mailto:' + label
    if (target.length > 2048 || !URL.canParse(target) || target.includes('\\')) continue
    const id = links.get(target) ?? 'rIdLink' + (links.size + 1)
    links.set(target, id)
    xml += plainRuns(text.slice(start, match.index), runProperties)
    xml += '<w:hyperlink r:id="' + id + '">' + plainRuns(label, '<w:rStyle w:val="Hyperlink"/>' + runProperties) + '</w:hyperlink>'
    start = match.index + label.length
  }
  return xml + plainRuns(text.slice(start), runProperties)
}
