import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { QRCodeSVG } from 'qrcode.react'
import { buildCertificateVerificationUrl, type ParticipantCertificate } from './certificates'

const PDF_A4_LANDSCAPE_WIDTH_PT = 841.89
const PDF_A4_LANDSCAPE_HEIGHT_PT = 595.28
const CANVAS_WIDTH_PX = 1684
const CANVAS_HEIGHT_PX = 1190

function sanitizeFilenameSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}

export function formatCertificatePdfFilename(
  participantName: string,
  eventName: string,
): string {
  const safeParticipant = sanitizeFilenameSegment(participantName, 'Participant')
  const safeEvent = sanitizeFilenameSegment(eventName, 'INNOVANTA_Event')
  return `INNOVANTA_Certificate_${safeParticipant}_${safeEvent}.pdf`
}

function encodeAscii(str: string): Uint8Array {
  const out = new Uint8Array(str.length)
  for (let i = 0; i < str.length; i += 1) {
    out[i] = str.charCodeAt(i) & 0xff
  }
  return out
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0)
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

/**
 * Packages a rendered A4-landscape JPEG image cleanly into a standards-compliant
 * PDF 1.4 binary document (`841.89 x 595.28 pt` A4 Landscape) without external dependencies.
 */
export function buildA4LandscapePdfFromJpeg(
  jpegBytes: Uint8Array,
  imgWidthPx: number,
  imgHeightPx: number,
): Uint8Array {
  const chunks: Uint8Array[] = []
  let byteLength = 0
  const push = (chunk: Uint8Array) => {
    chunks.push(chunk)
    byteLength += chunk.length
  }
  const pushStr = (s: string) => push(encodeAscii(s))

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n')

  const offsets: number[] = [0]

  const startObj = (id: number) => {
    offsets[id] = byteLength
    pushStr(`${id} 0 obj\n`)
  }

  // 1: Catalog
  startObj(1)
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')

  // 2: Pages
  startObj(2)
  pushStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')

  // 3: Page (A4 Landscape)
  startObj(3)
  pushStr(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_A4_LANDSCAPE_WIDTH_PT} ${PDF_A4_LANDSCAPE_HEIGHT_PT}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  )

  // 4: Image XObject (DCTDecode JPEG)
  startObj(4)
  pushStr(
    `<< /Type /XObject /Subtype /Image /Width ${imgWidthPx} /Height ${imgHeightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  )
  push(jpegBytes)
  pushStr('\nendstream\nendobj\n')

  // 5: Content stream drawing full-bleed A4 landscape certificate
  const contentStream = `q\n${PDF_A4_LANDSCAPE_WIDTH_PT} 0 0 ${PDF_A4_LANDSCAPE_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`
  const contentBytes = encodeAscii(contentStream)
  startObj(5)
  pushStr(`<< /Length ${contentBytes.length} >>\nstream\n`)
  push(contentBytes)
  pushStr('endstream\nendobj\n')

  // xref table
  const xrefStart = byteLength
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
  for (let i = 1; i < offsets.length; i += 1) {
    const padded = String(offsets[i]).padStart(10, '0')
    pushStr(`${padded} 00000 n \n`)
  }
  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  )

  return concatBytes(chunks)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not render certificate graphics.'))
    img.src = src
  })
}

async function renderQrCanvasImage(verificationUrl: string): Promise<HTMLImageElement> {
  const container = document.createElement('div')
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '-9999px'
  document.body.appendChild(container)
  const root = createRoot(container)
  let svgMarkup = ''
  try {
    flushSync(() => {
      root.render(
        createElement(QRCodeSVG, {
          value: verificationUrl,
          size: 280,
          level: 'H',
          marginSize: 2,
          bgColor: '#ffffff',
          fgColor: '#161518',
        }),
      )
    })
    const svgEl = container.querySelector('svg')
    if (!svgEl) throw new Error('Could not render certificate QR SVG.')
    svgMarkup = new XMLSerializer().serializeToString(svgEl)
  } finally {
    root.unmount()
    container.remove()
  }
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
  const objectUrl = URL.createObjectURL(blob)
  try {
    return await loadImage(objectUrl)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) {
      current = next
    } else {
      if (current) lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

export async function generateCertificatePdfBlob(
  cert: ParticipantCertificate,
  origin?: string,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH_PX
  canvas.height = CANVAS_HEIGHT_PX
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas rendering is unavailable in this browser.')

  const isAfterHours = /after\s*hours|unfiltered|night/i.test(cert.eventName)
  const verificationUrl = buildCertificateVerificationUrl(cert.verificationToken, origin)

  // 1. Forest Green Turf Frame
  const bgGrad = ctx.createLinearGradient(0, 0, CANVAS_WIDTH_PX, CANVAS_HEIGHT_PX)
  bgGrad.addColorStop(0, isAfterHours ? '#254421' : '#2f221b')
  bgGrad.addColorStop(0.55, isAfterHours ? '#193216' : '#231913')
  bgGrad.addColorStop(1, isAfterHours ? '#11240f' : '#19110d')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, CANVAS_WIDTH_PX, CANVAS_HEIGHT_PX)

  // Soft grass/warmth glow & subtle turf speckles
  const glow = ctx.createRadialGradient(260, 180, 40, 260, 180, 650)
  glow.addColorStop(0, isAfterHours ? 'rgba(130, 188, 74, 0.24)' : 'rgba(217, 163, 78, 0.2)')
  glow.addColorStop(1, 'transparent')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, CANVAS_WIDTH_PX, CANVAS_HEIGHT_PX)

  ctx.fillStyle = 'rgba(250, 244, 232, 0.08)'
  for (let gx = 28; gx < CANVAS_WIDTH_PX; gx += 32) {
    for (let gy = 28; gy < CANVAS_HEIGHT_PX; gy += 32) {
      if (((gx + gy) / 32) % 3 === 0) {
        ctx.fillRect(gx, gy, 2, 2)
      }
    }
  }

  // Chalk line stripe accent for AFTER HOURS
  if (isAfterHours) {
    ctx.save()
    ctx.translate(CANVAS_WIDTH_PX - 170, 0)
    ctx.rotate(-0.52)
    ctx.fillStyle = 'rgba(247, 239, 224, 0.16)'
    ctx.fillRect(0, -140, 16, 480)
    ctx.restore()
  }

  // 2. Vintage Cream Inner Certificate Sheet
  const pad = 54
  const sheetW = CANVAS_WIDTH_PX - pad * 2
  const sheetH = CANVAS_HEIGHT_PX - pad * 2
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)'
  ctx.shadowBlur = 32
  ctx.shadowOffsetY = 12
  drawRoundedRect(ctx, pad, pad, sheetW, sheetH, 24)
  ctx.fillStyle = '#f7efe0'
  ctx.fill()
  ctx.restore()

  // Editorial double rule inside cream sheet
  drawRoundedRect(ctx, pad + 22, pad + 22, sheetW - 44, sheetH - 44, 16)
  ctx.strokeStyle = 'rgba(34, 26, 21, 0.26)'
  ctx.lineWidth = 2
  ctx.stroke()

  drawRoundedRect(ctx, pad + 32, pad + 32, sheetW - 64, sheetH - 64, 12)
  ctx.strokeStyle = '#d9a34e'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // 3. Header: INNOVANTA Branding & Verification Badge
  ctx.fillStyle = '#221a15'
  ctx.font = '700 22px "IBM Plex Mono", monospace'
  ctx.fillText('INNOVANTA', pad + 68, pad + 92)

  ctx.fillStyle = '#5f4e3f'
  ctx.font = '500 15px "IBM Plex Mono", monospace'
  ctx.fillText('MANIFEST · BUILD · IMPACT', pad + 228, pad + 90)

  // Issued status pill top right
  drawRoundedRect(ctx, CANVAS_WIDTH_PX - pad - 280, pad + 62, 212, 40, 20)
  ctx.fillStyle = cert.status === 'revoked' ? '#fae2df' : '#e2f1e1'
  ctx.fill()
  ctx.strokeStyle = cert.status === 'revoked' ? '#cf6b60' : '#6b9e67'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = cert.status === 'revoked' ? '#7c241c' : '#194717'
  ctx.font = '700 15px "IBM Plex Mono", monospace'
  ctx.textAlign = 'center'
  ctx.fillText(
    cert.status === 'revoked' ? 'REVOKED' : 'VERIFIED CREDENTIAL',
    CANVAS_WIDTH_PX - pad - 174,
    pad + 88,
  )
  ctx.textAlign = 'left'

  // 4. Main Certificate Heading & Copy (Left/Center Editorial Zone)
  const leftX = pad + 68
  const mainContentWidth = 1010

  ctx.fillStyle = '#5f4e3f'
  ctx.font = '700 16px "IBM Plex Mono", monospace'
  ctx.fillText('CERTIFICATE OF PARTICIPATION', leftX, pad + 165)

  ctx.fillStyle = '#221a15'
  ctx.font = '800 54px "Plus Jakarta Sans", sans-serif'
  ctx.fillText(cert.eventName.toUpperCase(), leftX, pad + 230)

  if (isAfterHours) {
    ctx.fillStyle = '#4e3c2c'
    ctx.font = 'italic 600 22px Georgia, serif'
    ctx.fillText('Get Together  •  Real Conversations', leftX, pad + 270)
  }

  // Divider accent
  ctx.strokeStyle = 'rgba(34, 26, 21, 0.2)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(leftX, pad + 306)
  ctx.lineTo(leftX + 540, pad + 306)
  ctx.stroke()

  ctx.fillStyle = '#5f4e3f'
  ctx.font = '500 24px Georgia, serif'
  ctx.fillText('This certificate is proudly presented to', leftX, pad + 368)

  ctx.fillStyle = '#1f1711'
  ctx.font = '700 62px Georgia, serif'
  ctx.fillText(cert.participantName, leftX, pad + 448)

  ctx.fillStyle = '#3c2e23'
  ctx.font = '400 23px "Plus Jakarta Sans", sans-serif'
  const ackText = `for active participation and checked-in attendance at ${cert.eventName} (${cert.eventDate}), contributing to the INNOVANTA builder and founder ecosystem.`
  const ackLines = wrapLines(ctx, ackText, mainContentWidth - 40)
  ackLines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, leftX, pad + 516 + idx * 36)
  })

  // 5. Metadata Row (Certificate ID, Event Date, Issue Date)
  const metaY = pad + 686
  ctx.fillStyle = '#6f5c4a'
  ctx.font = '600 13px "IBM Plex Mono", monospace'
  ctx.fillText('CERTIFICATE ID', leftX, metaY)
  ctx.fillText('EVENT DATE', leftX + 370, metaY)
  ctx.fillText('ISSUED ON', leftX + 640, metaY)

  ctx.fillStyle = '#221a15'
  ctx.font = '700 20px "IBM Plex Mono", monospace'
  ctx.fillText(cert.certificateNumber, leftX, metaY + 32)
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif'
  ctx.fillText(cert.eventDate, leftX + 370, metaY + 32)
  const formattedIssueDate = new Date(cert.issuedAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  ctx.fillText(formattedIssueDate, leftX + 640, metaY + 32)

  // 6. Signature Block (Bottom Left)
  const sigY = CANVAS_HEIGHT_PX - pad - 150
  ctx.fillStyle = '#221a15'
  ctx.font = 'italic 600 34px Georgia, serif'
  ctx.fillText('Sakshi Rakhade', leftX, sigY)

  ctx.strokeStyle = '#221a15'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(leftX, sigY + 14)
  ctx.lineTo(leftX + 290, sigY + 14)
  ctx.stroke()

  ctx.fillStyle = '#5f4e3f'
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif'
  ctx.fillText('Founder · INNOVANTA', leftX, sigY + 42)

  // 7. Rotated Mustard Seal Stamp ("MANIFEST BUILD IMPACT")
  ctx.save()
  ctx.translate(leftX + 490, sigY + 12)
  ctx.rotate(-0.12)
  ctx.beginPath()
  ctx.arc(0, 0, 74, 0, Math.PI * 2)
  ctx.fillStyle = '#eab638'
  ctx.fill()
  ctx.lineWidth = 3.5
  ctx.strokeStyle = '#1f1711'
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(0, 0, 64, 0, Math.PI * 2)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(31, 23, 17, 0.4)'
  ctx.stroke()

  ctx.fillStyle = '#1f1711'
  ctx.font = '800 16px "Plus Jakarta Sans", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('MANIFEST', 0, -16)
  ctx.fillText('BUILD', 0, 6)
  ctx.fillText('IMPACT', 0, 28)
  ctx.restore()
  ctx.textAlign = 'left'

  // 8. Verification QR Panel (Right Column Cream Card)
  const qrBoxX = CANVAS_WIDTH_PX - pad - 420
  const qrBoxY = pad + 185
  const qrBoxW = 352
  const qrBoxH = 740
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxW, qrBoxH, 18)
  ctx.fillStyle = '#efe4cf'
  ctx.fill()
  ctx.strokeStyle = 'rgba(34, 26, 21, 0.18)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const qrImg = await renderQrCanvasImage(verificationUrl)
  const qrFrameSize = 264
  const qrFrameX = qrBoxX + (qrBoxW - qrFrameSize) / 2
  const qrFrameY = qrBoxY + 56
  drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 14)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#221a15'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.drawImage(qrImg, qrFrameX + 14, qrFrameY + 14, qrFrameSize - 28, qrFrameSize - 28)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#221a15'
  ctx.font = '700 15px "IBM Plex Mono", monospace'
  ctx.fillText('SCAN TO VERIFY', qrBoxX + qrBoxW / 2, qrFrameY + qrFrameSize + 44)
  ctx.fillText('AUTHENTICITY', qrBoxX + qrBoxW / 2, qrFrameY + qrFrameSize + 66)

  ctx.fillStyle = '#5f4e3f'
  ctx.font = '500 13px "IBM Plex Mono", monospace'
  const shortUrl = `/verify-certificate/${cert.verificationToken.slice(0, 12)}…`
  ctx.fillText(shortUrl, qrBoxX + qrBoxW / 2, qrFrameY + qrFrameSize + 106)

  ctx.fillStyle = '#4e3c2c'
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif'
  ctx.fillText('Official Digital Credential', qrBoxX + qrBoxW / 2, qrBoxY + qrBoxH - 46)
  ctx.textAlign = 'left'

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94)
  const base64 = jpegDataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const jpegBytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    jpegBytes[i] = binary.charCodeAt(i)
  }

  const pdfBytes = buildA4LandscapePdfFromJpeg(jpegBytes, CANVAS_WIDTH_PX, CANVAS_HEIGHT_PX)
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
}

export async function downloadCertificatePdf(cert: ParticipantCertificate): Promise<void> {
  const blob = await generateCertificatePdfBlob(cert)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = formatCertificatePdfFilename(cert.participantName, cert.eventName)
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}
