// @vitest-environment jsdom
import { expect, it } from 'vitest'
import JSZip from 'jszip'
import { readWordResume } from './read-word-resume'

const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
const p = (text: string) => '<w:p><w:r><w:t>' + text + '</w:t></w:r></w:p>'
const doc = (body: string) => '<w:document ' + ns + '><w:body>' + body + '</w:body></w:document>'
const read = async (zip: JSZip) => readWordResume(await zip.generateAsync({ type: 'arraybuffer' }))

it('读取引用的页眉、页脚、作品网址和表格，不重复联系方式或带出旧版本', async () => {
  const zip = new JSZip()
  const row = ['清源大学', '传播学 本科', '2017.09 - 2021.06'].map(cell => '<w:tc>' + p(cell) + '</w:tc>').join('')
  zip.file('word/document.xml', doc(
    p('教育经历') + '<w:tbl><w:tr>' + row + '</w:tr></w:tbl>' +
    '<w:p><w:hyperlink r:id="portfolio"><w:r><w:t>作品集</w:t></w:r></w:hyperlink></w:p>' +
    '<w:sectPr><w:headerReference r:id="h"/><w:headerReference r:id="h"/><w:footerReference r:id="f"/></w:sectPr>',
  ))
  zip.file('word/_rels/document.xml.rels', '<Relationships>' +
    '<Relationship Id="h" Type="rel/header" Target="header1.xml"/>' +
    '<Relationship Id="f" Type="rel/footer" Target="/word/footer1.xml"/>' +
    '<Relationship Id="portfolio" Type="rel/hyperlink" Target="https://example.com/work"/></Relationships>')
  zip.file('word/header1.xml', '<w:hdr ' + ns + '>' + p('林亦宁 | lin@example.com | 139 0000 2222') + '</w:hdr>')
  zip.file('word/header2.xml', '<w:hdr ' + ns + '>' + p('过期内容') + '</w:hdr>')
  zip.file('word/footer1.xml', '<w:ftr ' + ns + '>' + p('https://example.com/lin') + '</w:ftr>')
  expect(await read(zip)).toBe([
    '林亦宁', 'lin@example.com | 139 0000 2222', '教育经历', '清源大学 | 传播学 本科 | 2017.09 - 2021.06',
    '作品集 (https://example.com/work)', 'https://example.com/lin',
  ].join('\n'))
})

it('保留制表符、段内换行和列表，跳过删除和隐藏的文字', async () => {
  const zip = new JSZip()
  zip.file('word/document.xml', doc(
    '<w:p><w:r><w:t>星云科技</w:t><w:tab/><w:t>产品运营</w:t><w:br/><w:t>负责活动</w:t></w:r></w:p>' +
    '<w:del>' + p('已删除') + '</w:del>' +
    '<w:p><w:r><w:rPr><w:vanish/></w:rPr><w:t>隐藏</w:t></w:r></w:p>' +
    '<w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>策划活动</w:t></w:r></w:p>',
  ))
  expect(await read(zip)).toBe('星云科技\t产品运营\n负责活动\n- 策划活动')
})
