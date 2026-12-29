import { useEffect, useMemo, useState } from 'react'
import { Camera, Film, ImageOff } from 'lucide-react'
import type { EventMediaItem } from '../data/events'
import { getDriveFallbackImageUrl, getDriveSizedImageUrl } from '../lib/driveGallery'

export interface PhotoWallEntry extends EventMediaItem {
  eventId: string
  eventName: string
  eventDate: string
  wallIndex: number
  resolvedUrl?: string
}

interface ContinuousPhotoWallProps {
  photos: PhotoWallEntry[]
  isAdmin?: boolean
  onOpenPhoto: (wallIndex: number) => void
}

type FrameAspectClass = 'is-wide' | 'is-landscape' | 'is-square' | 'is-portrait'

export function resolveEventMediaThumb(item: EventMediaItem): string | undefined {
  if (item.url) return item.url
  if (item.id === 'kickoff-photo-1') return '/assets/about-studio.webp'
  if (item.id === 'kickoff-photo-2') return '/assets/community-enrollment-banner.webp'
  if (item.id === 'kickoff-video-1') return '/assets/events/brew-and-build-placeholder.webp'
  return undefined
}

function classifyAspectRatio(width: number, height: number): FrameAspectClass {
  if (!width || !height) return 'is-landscape'
  const ratio = width / height
  if (ratio >= 1.55) return 'is-wide'
  if (ratio >= 1.12) return 'is-landscape'
  if (ratio >= 0.88) return 'is-square'
  return 'is-portrait'
}

const TILE_INTRINSIC_DIMS: Record<FrameAspectClass, { width: number; height: number }> = {
  'is-wide': { width: 480, height: 270 },
  'is-landscape': { width: 450, height: 300 },
  'is-square': { width: 360, height: 360 },
  'is-portrait': { width: 320, height: 400 },
}

interface RowSpec {
  id: string
  direction: 'left' | 'right'
  items: PhotoWallEntry[]
  repeatCount: number
  durationSeconds: number
}

function buildRowSpecs(photos: PhotoWallEntry[], isMobile: boolean): RowSpec[] {
  if (photos.length === 0) return []

  // Strictly 1 horizontal row on mobile, and strictly 2 horizontal rows on desktop/tablet (1 if only 1 photo exists).
  const rowCount = isMobile || photos.length === 1 ? 1 : 2
  const buckets: PhotoWallEntry[][] = Array.from({ length: rowCount }, () => [])

  photos.forEach((photo, idx) => {
    buckets[idx % rowCount].push(photo)
  })

  return buckets
    .filter((bucket) => bucket.length > 0)
    .map((bucket, rowIdx) => {
      // Tile enough visual copies inside half-track 1 so there is never an empty gap on wide displays.
      const targetMinTiles = isMobile ? 5 : 7
      const minTilesPerHalf =
        bucket.length >= targetMinTiles
          ? bucket.length
          : Math.ceil(targetMinTiles / bucket.length) * bucket.length
      const repeatCount = Math.max(1, Math.round(minTilesPerHalf / bucket.length))
      const totalHalfTiles = bucket.length * repeatCount
      const secondsPerTile = rowIdx === 0 ? 6.8 : 7.6
      const durationSeconds = Math.max(34, Math.min(160, Math.round(totalHalfTiles * secondsPerTile)))

      return {
        id: `wall-row-${rowIdx}`,
        direction: rowIdx === 0 ? 'left' : 'right',
        items: bucket,
        repeatCount,
        durationSeconds,
      }
    })
}

export function ContinuousPhotoWall({
  photos,
  isAdmin = false,
  onOpenPhoto,
}: ContinuousPhotoWallProps) {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 600px)').matches : false,
  )
  const [fallbackUrls, setFallbackUrls] = useState<Record<string, string>>({})
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({})
  const [loadedKeys, setLoadedKeys] = useState<Record<string, boolean>>({})
  const [aspectByKey, setAspectByKey] = useState<Record<string, FrameAspectClass>>({})

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 600px)')
    const sync = () => setIsMobile(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const rows = useMemo(() => buildRowSpecs(photos, isMobile), [photos, isMobile])

  const renderTile = (
    photo: PhotoWallEntry,
    keyPrefix: string,
    tileIdx: number,
    priorityEager: boolean,
    isDuplicateTrack: boolean,
  ) => {
    const stateKey = `${photo.id}:${photo.resolvedUrl ?? ''}`
    const hasThumb = Boolean(photo.resolvedUrl) && !brokenKeys[stateKey]
    const isLoaded = Boolean(loadedKeys[stateKey])
    const aspectClass = aspectByKey[stateKey] ?? (photo.wallIndex % 3 === 1 ? 'is-square' : 'is-landscape')
    const intrinsicDims = TILE_INTRINSIC_DIMS[aspectClass]
    const scaleVariant = tileIdx % 3 === 1 ? 'is-compact' : tileIdx % 3 === 2 ? 'is-mid' : 'is-tall'
    const imgSrc =
      fallbackUrls[stateKey] ??
      (photo.resolvedUrl ? getDriveSizedImageUrl(photo.resolvedUrl, 480) : '')

    return (
      <button
        key={`${keyPrefix}-${tileIdx}-${photo.id}-${photo.wallIndex}`}
        type="button"
        className={`ev-wall-tile ${aspectClass} ${scaleVariant} ${isLoaded ? 'is-loaded' : 'is-loading'}`}
        onClick={() => onOpenPhoto(photo.wallIndex)}
        tabIndex={isDuplicateTrack ? -1 : undefined}
        aria-label={
          isDuplicateTrack
            ? undefined
            : `View ${photo.eventName} photograph`
        }
      >
        {hasThumb ? (
          <img
            src={imgSrc}
            alt={isDuplicateTrack ? '' : `${photo.eventName} photograph`}
            width={intrinsicDims.width}
            height={intrinsicDims.height}
            loading={priorityEager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget
              const detected = classifyAspectRatio(naturalWidth, naturalHeight)
              setAspectByKey((prev) =>
                prev[stateKey] === detected ? prev : { ...prev, [stateKey]: detected },
              )
              setLoadedKeys((prev) =>
                prev[stateKey] ? prev : { ...prev, [stateKey]: true },
              )
            }}
            onError={() => {
              if (!fallbackUrls[stateKey] && photo.resolvedUrl) {
                const fallback = getDriveFallbackImageUrl(photo.resolvedUrl, 480)
                if (fallback) {
                  setFallbackUrls((prev) => ({ ...prev, [stateKey]: fallback }))
                  return
                }
              }
              setBrokenKeys((prev) => ({ ...prev, [stateKey]: true }))
            }}
          />
        ) : (
          <div className="ev-wall-tile-fallback">
            {brokenKeys[stateKey] ? (
              <ImageOff size={20} strokeWidth={1.5} />
            ) : photo.type === 'video' ? (
              <Film size={20} strokeWidth={1.5} />
            ) : (
              <Camera size={20} strokeWidth={1.5} />
            )}
            <span>{photo.eventName}</span>
          </div>
        )}

        <span className="ev-wall-caption" aria-hidden="true">
          <small>{photo.eventDate}</small>
          <strong>{photo.eventName}</strong>
        </span>
      </button>
    )
  }

  return (
    <section
      className="events-section-block ev-wall-section"
      aria-label="Continuous event photography stream"
    >
      <div className="events-subhead">
        <div>
          <span className="eyebrow">Community film stream</span>
          <h2 className="events-block-title">Moments in motion</h2>
        </div>
      </div>

      {photos.length === 0 ? (
        <div className="ev-wall-empty">
          <Camera size={22} strokeWidth={1.5} />
          <div>
            <strong>Event photography archive awaits</strong>
            <p>
              {isAdmin
                ? 'Upload photographs to any upcoming or past event gallery to populate the live film stream.'
                : 'Photographs from INNOVANTA gatherings will stream here as soon as they are published.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="ev-wall-stage">
          {rows.map((row) => {
            const halfSequence: PhotoWallEntry[] = []
            for (let copy = 0; copy < row.repeatCount; copy += 1) {
              halfSequence.push(...row.items)
            }

            return (
              <div
                key={row.id}
                className={`ev-marquee-row is-${row.direction}`}
                style={{ '--marquee-duration': `${row.durationSeconds}s` } as React.CSSProperties}
              >
                <div className="ev-marquee-track">
                  <div className="ev-marquee-half">
                    {halfSequence.map((photo, tileIdx) =>
                      renderTile(photo, `${row.id}-a`, tileIdx, tileIdx < 5, false),
                    )}
                  </div>
                  <div className="ev-marquee-half is-clone" aria-hidden="true">
                    {halfSequence.map((photo, tileIdx) =>
                      renderTile(photo, `${row.id}-b`, tileIdx, false, true),
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
