import { useState } from 'react'

interface EventPosterVisualProps {
  name: string
  category: string
  format: string
  posterTag: string
  posterImage?: string
  variantIndex?: number
  onClick?: () => void
}

export function EventPosterVisual({
  name,
  category,
  format,
  posterTag,
  posterImage,
  variantIndex = 0,
  onClick,
}: EventPosterVisualProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const [erroredSrc, setErroredSrc] = useState<string | null>(null)

  const loaded = Boolean(posterImage) && loadedSrc === posterImage
  const hasError = Boolean(posterImage) && erroredSrc === posterImage
  const showImage = Boolean(posterImage) && !hasError

  return (
    <div
      className={`poster-card small poster-${variantIndex % 2} ${showImage ? 'has-banner' : 'is-poster-empty'} ${onClick ? 'is-clickable' : ''}`}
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
      <span className="poster-format-badge">{format}</span>

      {showImage ? (
        <div className={`poster-banner-frame ${loaded ? 'is-loaded' : 'is-loading'}`}>
          <img
            key={posterImage}
            src={posterImage}
            alt={`${name} banner`}
            className="poster-banner-img"
            loading="lazy"
            onLoad={() => setLoadedSrc(posterImage ?? null)}
            onError={() => setErroredSrc(posterImage ?? null)}
          />
        </div>
      ) : (
        <div className="poster-empty-art" aria-hidden="true">
          <span className="poster-empty-grid" />
          <span className="poster-empty-category">{category}</span>
          <strong className="poster-empty-title">{name}</strong>
          <small className="poster-empty-tag">{posterTag}</small>
        </div>
      )}
    </div>
  )
}
