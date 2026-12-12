import { memo, useCallback, useEffect, useRef, useState } from 'react'

interface IntroSplashProps {
  onComplete?: () => void
}

type IntroPhase = 'playing' | 'fading' | 'done'

const INTRO_VIDEO_SRC = '/assets/innovanta-intro.mp4'
const FALLBACK_LOGO_SRC = '/assets/innovanta-wordmark.png'
const PLAYBACK_RATE = 2.0
const FADE_DURATION_MS = 300
const LOAD_TIMEOUT_MS = 1600
const FALLBACK_HOLD_MS = 350
const INTRO_SEEN_KEY = 'innovanta-intro-seen'

// Prevent replaying during client-side navigation or reloads in the same browser tab session
let hasPlayedIntro = false

function wasIntroSeenInSession(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(INTRO_SEEN_KEY) === '1'
  } catch {
    return false
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export const IntroSplash = memo(function IntroSplash({ onComplete }: IntroSplashProps) {
  const shouldSkipImmediately = hasPlayedIntro || wasIntroSeenInSession() || prefersReducedMotion()
  const [phase, setPhase] = useState<IntroPhase>(shouldSkipImmediately ? 'done' : 'playing')
  const [videoFailed, setVideoFailed] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const onCompleteRef = useRef(onComplete)
  const fadingStartedRef = useRef(false)
  const videoReadyRef = useRef(false)
  const fadeTimerRef = useRef<number | null>(null)
  const loadTimerRef = useRef<number | null>(null)
  const fallbackTimerRef = useRef<number | null>(null)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
    if (loadTimerRef.current !== null) {
      window.clearTimeout(loadTimerRef.current)
      loadTimerRef.current = null
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current)
      fallbackTimerRef.current = null
    }
  }, [])

  const beginFadeOut = useCallback(() => {
    if (fadingStartedRef.current) return
    fadingStartedRef.current = true
    hasPlayedIntro = true
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1')
    } catch {
      // ignore storage restrictions
    }
    delete document.documentElement.dataset.introActive
    clearTimers()
    setPhase('fading')

    fadeTimerRef.current = window.setTimeout(() => {
      setPhase('done')
      onCompleteRef.current?.()
    }, FADE_DURATION_MS)
  }, [clearTimers])

  const triggerFallback = useCallback(() => {
    if (fadingStartedRef.current) return
    setVideoFailed((prev) => {
      if (prev) return prev
      fallbackTimerRef.current = window.setTimeout(() => {
        beginFadeOut()
      }, FALLBACK_HOLD_MS)
      return true
    })
  }, [beginFadeOut])

  useEffect(() => {
    if (shouldSkipImmediately) {
      hasPlayedIntro = true
      delete document.documentElement.dataset.introActive
      onCompleteRef.current?.()
      return
    }

    document.documentElement.dataset.introActive = 'true'

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        beginFadeOut()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    const video = videoRef.current
    if (video) {
      video.muted = true
      video.playsInline = true
      video.defaultPlaybackRate = PLAYBACK_RATE
      video.playbackRate = PLAYBACK_RATE

      if (video.paused) {
        const playPromise = video.play()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            triggerFallback()
          })
        }
      }
    }

    loadTimerRef.current = window.setTimeout(() => {
      if (!videoReadyRef.current) {
        triggerFallback()
      }
    }, LOAD_TIMEOUT_MS)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      delete document.documentElement.dataset.introActive
      clearTimers()
    }
  }, [shouldSkipImmediately, beginFadeOut, triggerFallback, clearTimers])

  if (phase === 'done') {
    return null
  }

  return (
    <div
      className={`intro-splash${phase === 'fading' ? ' intro-splash--fading' : ''}`}
      role="status"
      aria-label="INNOVANTA intro"
      aria-hidden={phase === 'fading'}
    >
      {!videoFailed ? (
        <video
          key="intro-video"
          ref={videoRef}
          className="intro-splash__video"
          src={INTRO_VIDEO_SRC}
          autoPlay
          muted
          playsInline
          preload="metadata"
          disablePictureInPicture
          controlsList="nodownload nofullscreen noremoteplayback"
          onLoadedMetadata={(e) => {
            e.currentTarget.defaultPlaybackRate = PLAYBACK_RATE
            e.currentTarget.playbackRate = PLAYBACK_RATE
          }}
          onPlay={(e) => {
            e.currentTarget.playbackRate = PLAYBACK_RATE
          }}
          onLoadedData={() => {
            videoReadyRef.current = true
            if (loadTimerRef.current !== null) {
              window.clearTimeout(loadTimerRef.current)
              loadTimerRef.current = null
            }
          }}
          onEnded={beginFadeOut}
          onError={triggerFallback}
        />
      ) : (
        <img
          className="intro-splash__fallback"
          src={FALLBACK_LOGO_SRC}
          alt="INNOVANTA"
        />
      )}
      <button
        type="button"
        className="intro-splash__skip"
        onClick={beginFadeOut}
      >
        Skip intro
      </button>
    </div>
  )
})
