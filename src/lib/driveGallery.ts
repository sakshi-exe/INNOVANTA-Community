import type { EventMediaItem } from '../data/events'
import { getSupabaseClientAsync, isSupabaseConfigured } from './supabaseConfig'

export interface DriveGalleryItem {
  id: string
  name: string
  url: string
  folder?: string
  createdAt?: string
}

interface CachedDriveGallery {
  endpoint: string
  fetchedAt: number
  items: DriveGalleryItem[]
}

const CACHE_KEY = 'innovanta-drive-gallery-v1'
const CACHE_TTL_MS = 30 * 1000
let memoryCache: CachedDriveGallery | null = null

/**
 * Converts standard Google Drive share URLs into direct image CDN URLs
 * (`lh3.googleusercontent.com/d/<FILE_ID>`) so they render inside `<img>`.
 */
export function normalizeDriveImageUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const filePathMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i)
  if (filePathMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${filePathMatch[1]}`
  }

  const queryIdMatch = trimmed.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i)
  if (queryIdMatch?.[1]) {
    return `https://lh3.googleusercontent.com/d/${queryIdMatch[1]}`
  }

  return trimmed
}

export function extractGoogleDriveFileId(url?: string): string | null {
  if (!url) return null
  const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i)
  if (lh3Match?.[1]) return lh3Match[1]
  const driveMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?.*id=|uc\?.*id=|thumbnail\?.*id=)([a-zA-Z0-9_-]+)/i)
  return driveMatch?.[1] ?? null
}

export function getDriveSizedImageUrl(url: string, width = 1600): string {
  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) return url
  return `https://lh3.googleusercontent.com/d/${fileId}=w${width}`
}

export function getDriveFallbackImageUrl(url?: string, width = 1200): string | null {
  const fileId = extractGoogleDriveFileId(url)
  if (!fileId) return null
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`
}

const DEFAULT_DRIVE_GALLERY_URL =
  'https://script.google.com/macros/s/AKfycbyOIesN8WBy6i5aYXJSCHpCO_VJDNwmbEWt174hNX6XQ0eQxFjplQGMqLEsaAtlc7kk/exec'

export function getConfiguredDriveGalleryUrl(overrideUrl?: string): string {
  const override = (overrideUrl ?? '').trim()
  if (override) return override
  const envUrl = (import.meta.env.VITE_DRIVE_GALLERY_URL as string | undefined) ?? ''
  return envUrl.trim() || DEFAULT_DRIVE_GALLERY_URL
}

function readCachedGallery(endpoint: string): DriveGalleryItem[] | null {
  const now = Date.now()
  if (memoryCache && memoryCache.endpoint === endpoint && now - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return memoryCache.items
  }
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedDriveGallery
    if (
      parsed &&
      parsed.endpoint === endpoint &&
      Array.isArray(parsed.items) &&
      now - parsed.fetchedAt < CACHE_TTL_MS
    ) {
      memoryCache = parsed
      return parsed.items
    }
  } catch {
    // Ignore storage read errors
  }
  return null
}

function writeCachedGallery(endpoint: string, items: DriveGalleryItem[]): void {
  const entry: CachedDriveGallery = {
    endpoint,
    fetchedAt: Date.now(),
    items,
  }
  memoryCache = entry
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearDriveGalleryCache(): void {
  memoryCache = null
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(CACHE_KEY)
  } catch {
    // Ignore
  }
}

function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export async function fetchDriveGalleryItems(
  endpointUrl: string,
  options?: { forceRefresh?: boolean },
): Promise<DriveGalleryItem[]> {
  const endpoint = endpointUrl.trim()
  if (!endpoint) return []

  if (!options?.forceRefresh) {
    const cached = readCachedGallery(endpoint)
    if (cached) return cached
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)

  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
    })
    if (!res.ok) return []
    const payload = (await res.json()) as unknown
    const rawList = Array.isArray(payload)
      ? payload
      : payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
        ? (payload as { items: unknown[] }).items
        : []

    const items: DriveGalleryItem[] = rawList
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((entry, idx) => {
        const id = typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `drive-${idx}`
        const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : `Event Photo ${idx + 1}`
        const rawUrl = typeof entry.url === 'string' ? entry.url : ''
        const url = normalizeDriveImageUrl(rawUrl) || `https://lh3.googleusercontent.com/d/${id}`
        const folder = typeof entry.folder === 'string' && entry.folder.trim() ? entry.folder.trim() : undefined
        const createdAt = typeof entry.createdAt === 'string' ? entry.createdAt : undefined
        return { id, name, url, folder, createdAt }
      })
      .filter((item) => Boolean(item.url))

    if (items.length > 0) {
      writeCachedGallery(endpoint, items)
    } else {
      clearDriveGalleryCache()
    }
    return items
  } catch {
    return []
  } finally {
    window.clearTimeout(timeout)
  }
}

export async function uploadImageToDrive(options: {
  name: string
  mimeType: string
  base64Data: string
  folder?: string
  endpointUrl?: string
  accessToken?: string
}): Promise<DriveGalleryItem> {
  const endpoint = getConfiguredDriveGalleryUrl(options.endpointUrl)
  if (!endpoint) {
    throw new Error('Google Drive gallery endpoint is not configured.')
  }
  if (!/^https:\/\//i.test(endpoint)) {
    throw new Error('Google Drive gallery endpoint must use HTTPS.')
  }

  let accessToken = options.accessToken?.trim() ?? ''
  if (!accessToken) {
    if (!isSupabaseConfigured()) {
      throw new Error('Admin sign-in is required to upload images to Google Drive.')
    }
    const client = await getSupabaseClientAsync()
    const { data, error } = await client.auth.getSession()
    if (error || !data.session?.access_token) {
      throw new Error('Admin sign-in is required to upload images to Google Drive.')
    }
    accessToken = data.session.access_token
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 25000)

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        // text/plain avoids CORS preflight OPTIONS on Google Apps Script web apps
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        name: options.name,
        mimeType: options.mimeType,
        data: options.base64Data,
        folder: options.folder ?? '',
        accessToken,
      }),
      signal: controller.signal,
    })

    if (!res.ok) {
      throw new Error(`Google Drive upload failed (HTTP ${res.status}).`)
    }

    const payload = (await res.json()) as {
      ok?: boolean
      error?: string
      id?: string
      name?: string
      url?: string
      folder?: string
      createdAt?: string
    }

    if (!payload.ok || !payload.url) {
      throw new Error(payload.error || 'Google Drive script did not return a valid image URL.')
    }

    clearDriveGalleryCache()

    return {
      id: payload.id || `drive-${Date.now()}`,
      name: payload.name || options.name,
      url: normalizeDriveImageUrl(payload.url),
      folder: payload.folder || options.folder,
      createdAt: payload.createdAt,
    }
  } finally {
    window.clearTimeout(timeout)
  }
}

export function matchDriveItemsToEvent(
  items: DriveGalleryItem[],
  eventId: string,
  eventName: string,
  isPrimaryFallbackEvent: boolean,
): EventMediaItem[] {
  if (items.length === 0) return []
  const targetId = normalizeToken(eventId)
  const targetName = normalizeToken(eventName)

  const matched = items.filter((item) => {
    if (!item.folder) {
      return isPrimaryFallbackEvent
    }
    const folderToken = normalizeToken(item.folder)
    if (!folderToken) return isPrimaryFallbackEvent
    return (
      folderToken === targetId ||
      folderToken === targetName ||
      targetName.includes(folderToken) ||
      folderToken.includes(targetName)
    )
  })

  return matched.map((item) => ({
    id: `drive-${item.id}`,
    type: 'photo',
    title: cleanFileTitle(item.name) || eventName,
    caption: item.folder ? `${item.folder} · Google Drive` : `${eventName} · Google Drive`,
    url: item.url,
  }))
}

export function mergeEventMedia(
  localMedia: EventMediaItem[],
  driveMedia: EventMediaItem[],
): EventMediaItem[] {
  if (driveMedia.length === 0) return localMedia
  const seenUrls = new Set(localMedia.map((m) => m.url).filter(Boolean))
  const seenIds = new Set(localMedia.map((m) => m.id))
  const additions = driveMedia.filter((m) => {
    if (seenIds.has(m.id)) return false
    if (m.url && seenUrls.has(m.url)) return false
    return true
  })
  return [...localMedia, ...additions]
}
