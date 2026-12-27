import { lazy, type ComponentType } from 'react'

export const CHUNK_RELOAD_KEY = 'innovanta-chunk-reload-ts'
const RELOAD_COOLDOWN_MS = 15_000
const CHECK_THROTTLE_MS = 30_000

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|not a valid JavaScript MIME type|MIME type of ["']?text\/html|disallowed MIME type|Unable to preload CSS/i

const ENTRY_SCRIPT_SRC_PATTERN = /<script\b[^>]*\bsrc=["']([^"']*\/assets\/index-[^"']+\.js)["'][^>]*>/i

let lastCheckAt = 0

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return CHUNK_ERROR_PATTERN.test(msg)
}

export function extractEntryScriptPath(html: string): string | null {
  const match = html.match(ENTRY_SCRIPT_SRC_PATTERN)
  if (!match?.[1]) return null
  try {
    return new URL(match[1], 'https://innovanta-community.vercel.app').pathname
  } catch {
    return match[1]
  }
}

export function hasNewerDeployment(currentScriptSrc: string, liveIndexHtml: string): boolean {
  if (!currentScriptSrc) return false
  let currentPath = currentScriptSrc
  try {
    currentPath = new URL(currentScriptSrc, 'https://innovanta-community.vercel.app').pathname
  } catch {
    // keep raw path
  }
  if (!/\/assets\/index-[^/]+\.js$/i.test(currentPath)) return false
  const livePath = extractEntryScriptPath(liveIndexHtml)
  return Boolean(livePath && livePath !== currentPath)
}

export function triggerSingleReload(): boolean {
  if (typeof window === 'undefined') return false
  const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
  if (Number.isFinite(lastReload) && Date.now() - lastReload <= RELOAD_COOLDOWN_MS) {
    return false
  }
  window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
  window.location.reload()
  return true
}

export async function checkForUpdatedDeployment(options?: { force?: boolean }): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (import.meta.env?.MODE === 'development') return false

  const activeScript = document.querySelector<HTMLScriptElement>(
    'script[type="module"][src*="/assets/index-"]',
  )
  const currentSrc = activeScript?.getAttribute('src') ?? activeScript?.src ?? ''
  if (!currentSrc) return false

  const now = Date.now()
  if (!options?.force && now - lastCheckAt < CHECK_THROTTLE_MS) return false
  lastCheckAt = now

  try {
    const response = await fetch(`/index.html?v=${now}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    })
    if (!response.ok) return false
    const html = await response.text()
    if (hasNewerDeployment(currentSrc, html)) {
      if (document.querySelector('[role="dialog"]')) {
        return false
      }
      return triggerSingleReload()
    }
  } catch {
    // Ignore transient offline/network errors during background freshness checks
  }
  return false
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader()
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error) && triggerSingleReload()) {
        return new Promise<{ default: T }>(() => {})
      }
      throw error
    }
  })
}
