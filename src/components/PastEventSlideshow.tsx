import { useMemo, useState } from 'react'
import { Camera, Expand, Film, ImageOff } from 'lucide-react'
import type { EventMediaItem } from '../data/events'
import { getDriveFallbackImageUrl, getDriveSizedImageUrl } from '../lib/driveGallery'
import { resolveEventMediaThumb } from './ContinuousPhotoWall'

interface PastEventSlideshowProps {
  eventName: string
  media: EventMediaItem[]
  isAdmin?: boolean
  onOpenGallery: (initialIndex?: number) => void
}

type TileAspect = 'is-landscape' | 'is-square' | 'is-portrait'

const TILE_DIMS: Record<TileAspect, { width: number; height: number }> = {
  'is-landscape': { width: 450, height: 300 },
  'is-square': { width: 360, height: 360 },
  'is-portrait': { width: 320, height: 400 },
}

export function PastEventSlideshow({
  eventName,
  media,
  isAdmin = false,
  onOpenGallery,
}: PastEventSlideshowProps) {
  const slides = useMemo(
    () =>
      media.map((item, idx) => ({
        ...item,
        originalIndex: idx,
        thumbUrl: resolveEventMediaThumb(item),
      })),
    [media],
  )

  const [fallbackUrls, setFallbackUrls] = useState<Record<string, string>>({})
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({})
  const [loadedIds, setLoadedIds] = useState<Record<string, boolean>>({})
  const [aspectById, setAspectById] = useState<Record<string, TileAspect>>({})

  const stripRepeat = slides.length === 0 ? 1 : slides.length >= 6 ? 1 : Math.ceil(6 / slides.length)
  const stripSequence = useMemo(() => {
    const seq: typeof slides = []
    for (let copy = 0; copy < stripRepeat; copy += 1) {
      seq.push(...slides)
    }
    return seq
  }, [slides, stripRepeat])

  if (slides.length === 0) return null

  const useContinuousStrip = slides.length >= 2
  const durationSeconds = Math.max(32, Math.min(130, Math.round(stripSequence.length * 6.5)))

  const gridVariant =
    slides.length === 1
      ? 'is-single'
      : slides.length === 2
        ? 'is-two'
        : slides.length === 4
          ? 'is-four'
          : 'is-multi'

  const renderTile = (
    slide: (typeof slides)[number],
    keySuffix: string,
    isClone = false,
  ) => {
    const hasThumb = Boolean(slide.thumbUrl) && !brokenIds[slide.id]
    const isLoaded = Boolean(loadedIds[slide.id])
    const aspectClass = aspectById[slide.id] ?? 'is-landscape'
    const dims = TILE_DIMS[aspectClass]
    const targetThumbWidth = slides.length === 1 ? 720 : 480
    const src =
      fallbackUrls[slide.id] ??
      (slide.thumbUrl ? getDriveSizedImageUrl(slide.thumbUrl, targetThumbWidth) : '')

    return (
      <button
        key={`${slide.id}-${keySuffix}`}
        type="button"
        className={`ev-gallery-tile ${aspectClass} ${isLoaded ? 'is-loaded' : 'is-loading'} ${aspectClass === 'is-portrait' ? 'is-portrait' : ''}`}
        tabIndex={isClone ? -1 : undefined}
        onClick={() => onOpenGallery(slide.originalIndex)}
        aria-label={
          isClone
            ? undefined
            : `View ${eventName} photograph`
        }
      >
        {hasThumb ? (
          <img
            src={src}
            alt={isClone ? '' : `${eventName} photograph`}
            width={dims.width}
            height={dims.height}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget
              const ratio = naturalHeight > 0 ? naturalWidth / naturalHeight : 1.5
              const nextAspect: TileAspect =
                ratio < 0.88 ? 'is-portrait' : ratio < 1.12 ? 'is-square' : 'is-landscape'
              setAspectById((prev) =>
                prev[slide.id] === nextAspect ? prev : { ...prev, [slide.id]: nextAspect },
              )
              setLoadedIds((prev) => (prev[slide.id] ? prev : { ...prev, [slide.id]: true }))
            }}
            onError={() => {
              if (!fallbackUrls[slide.id] && slide.thumbUrl) {
                const fallback = getDriveFallbackImageUrl(slide.thumbUrl, targetThumbWidth)
                if (fallback) {
                  setFallbackUrls((prev) => ({ ...prev, [slide.id]: fallback }))
                  return
                }
              }
              setBrokenIds((prev) => ({ ...prev, [slide.id]: true }))
            }}
          />
        ) : (
          <div className="ev-gallery-tile-fallback">
            {brokenIds[slide.id] ? (
              <ImageOff size={20} strokeWidth={1.5} />
            ) : slide.type === 'video' ? (
              <Film size={20} strokeWidth={1.5} />
            ) : (
              <Camera size={20} strokeWidth={1.5} />
            )}
            <span>{eventName}</span>
          </div>
        )}
      </button>
    )
  }

  return (
    <div className="ev-gallery" aria-label={`${eventName} photography`}>
      {isAdmin && (
        <div className="ev-gallery-bar">
          <div className="ev-gallery-meta">
            <span className="ev-gallery-count">
              <Camera size={14} strokeWidth={1.6} />
              {slides.length} {slides.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>

          <div className="ev-gallery-controls">
            <button
              type="button"
              className="ev-gallery-btn is-lightbox"
              onClick={() => onOpenGallery(0)}
            >
              <Expand size={14} strokeWidth={1.7} />
              <span>Manage gallery ({slides.length})</span>
            </button>
          </div>
        </div>
      )}

      {useContinuousStrip ? (
        <div
          className="ev-marquee-row is-left ev-past-strip"
          style={{ '--marquee-duration': `${durationSeconds}s` } as React.CSSProperties}
        >
          <div className="ev-marquee-track">
            <div className="ev-marquee-half">
              {stripSequence.map((slide, idx) => renderTile(slide, `a-${idx}`, false))}
            </div>
            <div className="ev-marquee-half is-clone" aria-hidden="true">
              {stripSequence.map((slide, idx) => renderTile(slide, `b-${idx}`, true))}
            </div>
          </div>
        </div>
      ) : (
        <div className={`ev-gallery-grid ${gridVariant}`}>
          {slides.map((slide, idx) => renderTile(slide, `grid-${idx}`, false))}
        </div>
      )}
    </div>
  )
}
