import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Camera, ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import type { EventMediaItem } from '../data/events'
import { getDriveFallbackImageUrl, getDriveSizedImageUrl } from '../lib/driveGallery'

interface PastEventSlideshowProps {
  eventName: string
  media: EventMediaItem[]
  onOpenGallery: () => void
}

function resolveMediaThumb(item: EventMediaItem): string | undefined {
  if (item.url) return item.url
  if (item.id === 'kickoff-photo-1') return '/assets/about-studio.jpg'
  if (item.id === 'kickoff-photo-2') return '/assets/community-enrollment-banner.png'
  if (item.id === 'kickoff-video-1') return '/assets/brew-and-build-placeholder.png'
  return undefined
}

function shuffledIndices(count: number, avoidFirst?: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  if (count > 1 && avoidFirst !== undefined && order[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (count - 1))
    ;[order[0], order[swapIdx]] = [order[swapIdx], order[0]]
  }
  return order
}

export function PastEventSlideshow({
  eventName,
  media,
  onOpenGallery,
}: PastEventSlideshowProps) {
  const slides = useMemo(
    () =>
      media.map((item) => ({
        ...item,
        thumbUrl: resolveMediaThumb(item),
      })),
    [media],
  )

  const [order, setOrder] = useState<number[]>(() => shuffledIndices(slides.length))
  const [cursor, setCursor] = useState(0)
  const [paused, setPaused] = useState(false)
  const [fallbackUrls, setFallbackUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    setOrder(shuffledIndices(slides.length))
    setCursor(0)
  }, [slides.length])

  const advanceRandom = useCallback(() => {
    if (slides.length <= 1) return
    setCursor((prevCursor) => {
      const nextCursor = prevCursor + 1
      if (nextCursor < order.length) {
        return nextCursor
      }
      const lastShown = order[order.length - 1]
      setOrder(shuffledIndices(slides.length, lastShown))
      return 0
    })
  }, [order, slides.length])

  const stepBackward = () => {
    if (slides.length <= 1) return
    setCursor((prev) => (prev - 1 + order.length) % order.length)
  }

  useEffect(() => {
    if (paused || slides.length <= 1) return
    const timer = window.setInterval(() => {
      advanceRandom()
    }, 4200)
    return () => window.clearInterval(timer)
  }, [paused, slides.length, advanceRandom])

  if (slides.length === 0) return null

  const activeIdx = order[cursor] ?? 0
  const activeSlide = slides[activeIdx] ?? slides[0]

  return (
    <div
      className="past-slideshow"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label={`${eventName} photo slideshow`}
    >
      <div className="past-slideshow-stage">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSlide.id}
            className="past-slideshow-frame"
            initial={{ opacity: 0, scale: 1.035 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            onClick={onOpenGallery}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpenGallery()
              }
            }}
            aria-label={`Open ${activeSlide.title} in full gallery`}
          >
            {activeSlide.thumbUrl ? (
              <img
                src={fallbackUrls[activeSlide.id] ?? getDriveSizedImageUrl(activeSlide.thumbUrl, 1600)}
                alt={activeSlide.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => {
                  if (!fallbackUrls[activeSlide.id]) {
                    const fallback = getDriveFallbackImageUrl(activeSlide.thumbUrl, 1600)
                    if (fallback) {
                      setFallbackUrls((prev) => ({ ...prev, [activeSlide.id]: fallback }))
                    }
                  }
                }}
              />
            ) : (
              <div className="past-slideshow-fallback">
                <Camera size={28} strokeWidth={1.5} />
                <span>{activeSlide.type === 'video' ? 'Video highlight' : 'Event photo'}</span>
              </div>
            )}
            <div className="past-slideshow-scrim" aria-hidden="true" />
            <div className="past-slideshow-caption">
              <span className="past-slideshow-badge">
                {activeIdx + 1} / {slides.length} · {activeSlide.type === 'video' ? 'Highlight' : 'Photo'}
              </span>
              <strong>{activeSlide.title}</strong>
              <p>{activeSlide.caption}</p>
            </div>
          </motion.div>
        </AnimatePresence>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              className="past-slideshow-nav is-prev"
              onClick={stepBackward}
              aria-label="Previous photo"
            >
              <ChevronLeft size={18} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="past-slideshow-nav is-next"
              onClick={advanceRandom}
              aria-label="Next photo"
            >
              <ChevronRight size={18} strokeWidth={1.8} />
            </button>
          </>
        )}

        <button
          type="button"
          className="past-slideshow-expand"
          onClick={onOpenGallery}
          aria-label="Open full gallery"
          title="Open full gallery"
        >
          <Expand size={14} strokeWidth={1.7} />
        </button>
      </div>

      {slides.length > 1 && (
        <div className="past-slideshow-dots" role="tablist" aria-label="Slideshow photos">
          {slides.map((slide, idx) => {
            const isActive = idx === activeIdx
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`Show ${slide.title}`}
                className={`past-slideshow-dot${isActive ? ' is-active' : ''}`}
                onClick={() => {
                  const pos = order.indexOf(idx)
                  if (pos >= 0) setCursor(pos)
                }}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
