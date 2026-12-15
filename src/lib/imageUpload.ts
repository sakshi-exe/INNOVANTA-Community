import { getConfiguredDriveGalleryUrl, uploadImageToDrive } from './driveGallery'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB (matches event-media bucket limit)
const LOCAL_MAX_DATA_URL_LENGTH = 900_000
const LOCAL_MAX_DIMENSION = 1600
const EVENT_MEDIA_BUCKET = 'event-media'

const EXTENSION_TO_MIME: Record<string, (typeof ALLOWED_IMAGE_MIME_TYPES)[number]> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

function resolveImageMimeType(file: File): (typeof ALLOWED_IMAGE_MIME_TYPES)[number] | null {
  const normalized = file.type.toLowerCase()
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalized)) {
    return normalized as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXTENSION_TO_MIME[ext] ?? null
}

export function validateImageFile(file: File): string | null {
  const mimeType = resolveImageMimeType(file)
  if (!mimeType) {
    return `"${file.name}" is not a supported image format. Use JPG, PNG, or WebP.`
  }
  if (file.size === 0) {
    return `"${file.name}" is empty.`
  }
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1)
    return `"${file.name}" is ${mb} MB. Maximum allowed size is 5 MB.`
  }
  return null
}

export function isValidImageUrl(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//')
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function probeImageLoad(url: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    let settled = false
    const timer = window.setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error('Image timed out while loading. Please check the URL.'))
    }, timeoutMs)

    img.onload = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      resolve()
    }
    img.onerror = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      reject(new Error('Could not load an image from that URL. Verify the link is public and valid.'))
    }
    img.src = url
  })
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error(`Could not read "${file.name}".`))
      }
    }
    reader.onerror = () => {
      reject(new Error(`Failed to read "${file.name}".`))
    }
    reader.readAsDataURL(file)
  })
}

function optimizeDataUrlForLocalPersistence(
  dataUrl: string,
  mimeType: (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
): Promise<string> {
  if (dataUrl.length <= LOCAL_MAX_DATA_URL_LENGTH) {
    return Promise.resolve(dataUrl)
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const { width, height } = img
      if (!width || !height) {
        resolve(dataUrl)
        return
      }
      const scale = Math.min(1, LOCAL_MAX_DIMENSION / Math.max(width, height))
      const targetWidth = Math.max(1, Math.round(width * scale))
      const targetHeight = Math.max(1, Math.round(height * scale))

      const canvas = document.createElement('canvas')
      canvas.width = targetWidth
      canvas.height = targetHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(dataUrl)
        return
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

      const outputType = mimeType === 'image/png' ? 'image/webp' : mimeType
      const qualitySteps = [0.86, 0.72, 0.58]
      for (const quality of qualitySteps) {
        const compressed = canvas.toDataURL(outputType, quality)
        if (compressed.length <= LOCAL_MAX_DATA_URL_LENGTH || quality === qualitySteps[qualitySteps.length - 1]) {
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl)
          return
        }
      }
      resolve(dataUrl)
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'image.jpg'
}

export async function uploadEventImage(
  file: File,
  options: { eventId?: string; folder?: 'posters' | 'gallery' | 'projects'; driveFolder?: string } = {},
): Promise<string> {
  const validationError = validateImageFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const mimeType = resolveImageMimeType(file)!

  if ((options.folder === 'gallery' || options.driveFolder) && getConfiguredDriveGalleryUrl()) {
    try {
      const rawDataUrl = await readFileAsDataUrl(file)
      const optimizedDataUrl = await optimizeDataUrlForLocalPersistence(rawDataUrl, mimeType)
      const match = optimizedDataUrl.match(/^data:([^;]+);base64,(.+)$/i)
      if (match?.[1] && match?.[2]) {
        const uploaded = await uploadImageToDrive({
          name: sanitizeFilename(file.name),
          mimeType: match[1],
          base64Data: match[2],
          folder: options.driveFolder ?? '',
        })
        return uploaded.url
      }
    } catch (driveErr) {
      console.warn('[uploadEventImage] Google Drive upload failed, falling back:', driveErr)
    }
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    const folder = options.folder ?? 'gallery'
    const scope = (options.eventId ?? 'general').replace(/[^a-zA-Z0-9_-]+/g, '-')
    const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const objectPath = `${folder}/${scope}/${unique}-${sanitizeFilename(file.name)}`

    const { data, error } = await supabase.storage
      .from(EVENT_MEDIA_BUCKET)
      .upload(objectPath, file, {
        contentType: mimeType,
        upsert: false,
      })

    if (error) {
      throw new Error(error.message || 'Upload to storage failed. Please check your permissions and try again.')
    }

    const { data: urlData } = supabase.storage
      .from(EVENT_MEDIA_BUCKET)
      .getPublicUrl(data.path)

    if (!urlData?.publicUrl) {
      throw new Error('Image uploaded, but a public URL could not be generated.')
    }

    return urlData.publicUrl
  }

  const rawDataUrl = await readFileAsDataUrl(file)
  return optimizeDataUrlForLocalPersistence(rawDataUrl, mimeType)
}
