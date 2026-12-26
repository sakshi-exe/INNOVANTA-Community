import { memo, useEffect, useRef } from 'react'

interface IntroSplashProps {
  onComplete?: () => void
}

const INTRO_SEEN_KEY = 'innovanta-intro-seen'

/**
 * Keep first paint and LCP unblocked by not downloading the 3.5 MB intro MP4
 * or covering the hero section on initial page load.
 */
export const IntroSplash = memo(function IntroSplash({ onComplete }: IntroSplashProps) {
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, '1')
    } catch {
      // ignore storage restrictions
    }
    delete document.documentElement.dataset.introActive
    onCompleteRef.current?.()
  }, [])

  return null
})
