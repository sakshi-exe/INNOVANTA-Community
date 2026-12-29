import { useEffect, useRef, useState } from 'react'

interface EventPosterVisualProps {
  name: string
  category: string
  posterTag: string
  posterImage?: string
  focalPosition?: string
  variantIndex?: number
  onClick?: () => void
}

type OrientationMode = 'landscape' | 'framed'

export function EventPosterVisual({
  name,
  category,
  posterTag,
  posterImage,
  focalPosition = 'center center',
  variantIndex = 0,
  onClick,
}: EventPosterVisualProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [nearViewport, setNearViewport] = useState(
    () => typeof window === 'undefined' || typeof IntersectionObserver === 'undefined',
  )
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [erroredSrc, setErroredSrc] = useState<string | null>(null)
  const [orientationBySrc, setOrientationBySrc] = useState<Record<string, OrientationMode>>({})

  useEffect(() => {
    if (nearViewport || !posterImage) return
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true)
          observer.disconnect()
        }
      },
      { rootMargin: '240px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [nearViewport, posterImage])

  const loaded = Boolean(posterImage) && loadedSrc === posterImage
  const hasError = Boolean(posterImage) && erroredSrc === posterImage
  const showImage = Boolean(posterImage) && !hasError
  const orientation: OrientationMode =
    posterImage && orientationBySrc[posterImage] ? orientationBySrc[posterImage] : 'landscape'

  return (
    <div
      ref={containerRef}
      className={`ev-poster poster-${variantIndex % 2} ${showImage ? 'has-banner' : 'is-poster-empty'} ${orientation === 'framed' ? 'is-framed' : 'is-cover'} ${onClick ? 'is-clickable' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `View photos for ${name}` : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
    >
      {showImage ? (
        <div className={`ev-poster-frame ${loaded ? 'is-loaded' : 'is-loading'}`}>
          {nearViewport && (
            <img
              key={posterImage}
              src={posterImage}
              alt={`${name} event cover`}
              className={`ev-poster-img ${orientation === 'framed' ? 'is-contain' : 'is-cover'}`}
              style={{ objectPosition: focalPosition }}
              width={orientation === 'framed' ? 460 : 640}
              height={orientation === 'framed' ? 575 : 360}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
              onLoad={(e) => {
                const { naturalWidth, naturalHeight } = e.currentTarget
                const ratio = naturalHeight > 0 ? naturalWidth / naturalHeight : 1.77
                const mode: OrientationMode = ratio < 1.08 ? 'framed' : 'landscape'
                if (posterImage) {
                  setOrientationBySrc((prev) =>
                    prev[posterImage] === mode ? prev : { ...prev, [posterImage]: mode },
                  )
                }
                setLoadedSrc(posterImage ?? null)
              }}
              onError={() => setErroredSrc(posterImage ?? null)}
            />
          )}
        </div>
      ) : (
        <div className="ev-poster-fallback" aria-hidden="true">
          <span className="ev-poster-fallback-rule" />
          <span className="ev-poster-fallback-cat">{category}</span>
          <strong className="ev-poster-fallback-title">{name}</strong>
          <small className="ev-poster-fallback-tag">{posterTag}</small>
        </div>
      )}
    </div>
  )
}
