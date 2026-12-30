import { createCanvas, loadImage } from '@napi-rs/canvas'
import { afterEach, expect, it, vi } from 'vitest'
import { wordPhoto } from './resume-word-photo'

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['png', 'left', 120, 60, 62, 31],
  ['jpeg', 'right', 60, 120, 41.5, 83],
] as const)('Word %s 照片保留原文件和比例，可单独替换', async (format, position, width, height, ptWidth, ptHeight) => {
  const input = createCanvas(width, height).toDataURL('image/' + format as 'image/png' | 'image/jpeg')
  const output = await wordPhoto({ dataUrl: input, position })
  expect(output.position).toBe(position)
  expect(output.extension).toBe(format)
  expect(output.bytes).toEqual(Uint8Array.from(atob(input.split(',')[1]), char => char.charCodeAt(0)))
  expect(output.xml).toMatch(/^<w:r><w:drawing><wp:inline.*<\/wp:inline><\/w:drawing><\/w:r>$/)
  expect(output.xml).toContain('<a:blip r:embed="rIdPhoto"/>')
  const extent = 'cx="' + ptWidth * 12700 + '" cy="' + ptHeight * 12700 + '"'
  expect(output.xml).toContain('<wp:extent ' + extent + '/>')
  expect(output.xml).toContain('<a:ext ' + extent + '/>')
  expect(output.xml).not.toContain('srcRect')
})

it('WebP 在浏览器转换成真正的 PNG 并释放位图', async () => {
  const source = createCanvas(90, 120)
  source.getContext('2d').fillRect(1, 1, 60, 90)
  const close = vi.fn()
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => Object.assign(await loadImage(await blob.arrayBuffer()), { close }))
  vi.stubGlobal('document', { createElement: () => createCanvas(1, 1) })
  const output = await wordPhoto({ dataUrl: source.toDataURL('image/webp'), position: 'left' })
  expect(output.extension).toBe('png')
  expect([...output.bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  expect(await loadImage(output.bytes)).toMatchObject({ width: 90, height: 120 })
  expect(close).toHaveBeenCalledOnce()
})

it('转换失败时也要释放位图并提示重新上传', async () => {
  const close = vi.fn()
  vi.stubGlobal('createImageBitmap', async () => ({ width: 90, height: 120, close }))
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) })
  const dataUrl = createCanvas(90, 120).toDataURL('image/webp')
  await expect(wordPhoto({ dataUrl, position: 'right' })).rejects.toThrow('重新上传')
  expect(close).toHaveBeenCalledOnce()
})

it.each([
  'https://example.org/photo.jpeg',
  'data:image/png;base64,!!!',
  'data:image/jpeg;base64,AQID',
  createCanvas(1, 1).toDataURL('image/png').replace('image/png', 'image/jpeg'),
  createCanvas(1, 1).toDataURL('image/png').slice(0, -12),
  createCanvas(1, 1).toDataURL('image/webp'),
])('无效或无法转换的照片不能静默丢失（%#）', async dataUrl => {
  await expect(wordPhoto({ dataUrl, position: 'right' })).rejects.toThrow('照片无法写入 Word')
})
