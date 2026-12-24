import { useState } from 'react'

interface EventPosterVisualProps {
  name: string
  category: string
  format: string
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
  format,
  posterTag,
  posterImage,
  focalPosition = 'center center',
  variantIndex = 0,
  onClick,
}: EventPosterVisualProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [erroredSrc, setErroredSrc] = useState<string | null>(null)
  const [orientationBySrc, setOrientationBySrc] = useState<Record<string, OrientationMode>>({})

  const loaded = Boolean(posterImage) && loadedSrc === posterImage
  const hasError = Boolean(posterImage) && erroredSrc === posterImage
  const showImage = Boolean(posterImage) && !hasError
  const orientation: OrientationMode =
    posterImage && orientationBySrc[posterImage] ? orientationBySrc[posterImage] : 'landscape'

  return (
    <div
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
      <span className="ev-poster-format">{format}</span>

      {showImage ? (
        <div className={`ev-poster-frame ${loaded ? 'is-loaded' : 'is-loading'}`}>
          <img
            key={posterImage}
            src={posterImage}
            alt={`${name} event cover`}
            className={`ev-poster-img ${orientation === 'framed' ? 'is-contain' : 'is-cover'}`}
            style={orientation === 'landscape' ? { objectPosition: focalPosition } : undefined}
            loading="lazy"
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget
              const ratio = naturalHeight > 0 ? naturalWidth / naturalHeight : 1.77
              const mode: OrientationMode = ratio < 1.15 ? 'framed' : 'landscape'
              if (posterImage) {
                setOrientationBySrc((prev) =>
                  prev[posterImage] === mode ? prev : { ...prev, [posterImage]: mode },
                )
              }
              setLoadedSrc(posterImage ?? null)
            }}
            onError={() => setErroredSrc(posterImage ?? null)}
          />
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
