import { lazy, type ComponentType } from 'react'

export const CHUNK_RELOAD_KEY = 'innovanta-chunk-reload-ts'

const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed|not a valid JavaScript MIME type|MIME type of ["']?text\/html|disallowed MIME type|Unable to preload CSS/i

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? '')
  return CHUNK_ERROR_PATTERN.test(msg)
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader()
    } catch (error) {
      if (typeof window !== 'undefined' && isChunkLoadError(error)) {
        const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0')
        if (!Number.isFinite(lastReload) || Date.now() - lastReload > 15_000) {
          window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
          window.location.reload()
          return new Promise<{ default: T }>(() => {})
        }
      }
      throw error
    }
  })
}
