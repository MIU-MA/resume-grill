import type { ResumePhoto } from '@/domain/resume-photo'

type WordPhoto = {
  position: ResumePhoto['position']
  width: number
  height: number
  xml: string
  bytes: Uint8Array
  extension: 'png' | 'jpeg'
}

const invalid = '照片无法写入 Word，请重新上传有效的 JPG 或 PNG 照片。'
const maxPixels = 40_000_000

function checkSize(width: number, height: number) {
  if (!(width > 0 && height > 0 && width * height <= maxPixels)) throw new Error(invalid)
}

async function readPhoto(dataUrl: string) {
  if (dataUrl.length > 2_500_000) throw new Error(invalid)
  const match = /^data:image\/(png|jpe?g|webp);base64,([a-z\d+/]+={0,2})$/i.exec(dataUrl)
  if (!match) throw new Error(invalid)
  const format = match[1].toLowerCase()
  const extension = format === 'png' || format === 'webp' ? 'png' : 'jpeg'
  const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  // Decoders can detect a different format or accept truncated images. Keep
  // the actual embedded format in sync with the OOXML package content type.
  if (format === 'png') {
    if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a ||
      view.getUint32(12) !== 0x49484452 || view.getUint32(bytes.length - 8) !== 0x49454e44) throw new Error(invalid)
    checkSize(view.getUint32(16), view.getUint32(20))
  } else if (format === 'webp') {
    if (view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250) throw new Error(invalid)
  } else if (view.getUint16(0) !== 0xffd8 || view.getUint16(bytes.length - 2) !== 0xffd9) {
    throw new Error(invalid)
  }

  if (typeof createImageBitmap === 'undefined') {
    if (format === 'webp') throw new Error(invalid)
    // Use the same offline decoders as the PDF preview when no DOM is available.
    const { PDFDocument } = await import('pdf-lib')
    const doc = await PDFDocument.create()
    const image = extension === 'jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes)
    checkSize(image.width, image.height)
    return { bytes, extension, width: image.width, height: image.height } as const
  }
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/' + format }), { imageOrientation: 'none' })
  try {
    const { width, height } = bitmap
    checkSize(width, height)
    if (format !== 'webp') return { bytes, extension, width, height } as const
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error(invalid)
    context.drawImage(bitmap, 0, 0)
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!png?.size || png.type !== 'image/png') throw new Error(invalid)
    return { bytes: new Uint8Array(await png.arrayBuffer()), extension, width, height } as const
  } finally {
    bitmap.close()
  }
}

/** A native, replaceable inline picture. The caller places its paragraph on the chosen side. */
export async function wordPhoto(photo: ResumePhoto): Promise<WordPhoto> {
  if (photo.position !== 'left' && photo.position !== 'right') throw new Error(invalid)
  const { width, height, bytes, extension } = await readPhoto(photo.dataUrl).catch(() => { throw new Error(invalid) })
  // Fit the entire portrait inside the same 62 × 83 pt box as the PDF, in EMUs.
  const scale = Math.min(62 / width, 83 / height) * 12_700
  const extent = 'cx="' + Math.max(1, Math.round(width * scale)) + '" cy="' + Math.max(1, Math.round(height * scale)) + '"'
  const xml = '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
    '<wp:extent ' + extent + '/><wp:docPr id="1" name="简历照片" descr="个人照片"/>' +
    '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
    '<pic:nvPicPr><pic:cNvPr id="0" name="photo.' + extension + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
    '<pic:blipFill><a:blip r:embed="rIdPhoto"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ' + extent + '/></a:xfrm>' +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  return { position: photo.position, xml, bytes, extension, width: width * scale / 12_700, height: height * scale / 12_700 }
}
