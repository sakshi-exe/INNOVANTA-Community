import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface IntroSplashProps {
  onComplete?: () => void
}

export function IntroSplash({ onComplete }: IntroSplashProps) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisible(false)
      onComplete?.()
    }, 2400)
    return () => window.clearTimeout(timer)
  }, [onComplete])

  const dismiss = () => {
    setVisible(false)
    onComplete?.()
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="intro-splash"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
          }}
          aria-label="INNOVANTA intro"
        >
          {/* Purple & White Infinity Loop behind INNOVANTA */}
          <motion.div
            className="splash-infinity"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
          >
            <svg viewBox="0 0 800 420" fill="none">
              <defs>
                <linearGradient id="splash-purple-white" x1="80" y1="100" x2="720" y2="320" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#7c3aed" />
                  <stop offset="48%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#a855f7" />
                </linearGradient>
              </defs>

              <circle
                cx="400"
                cy="210"
                r="190"
                stroke="#ffffff"
                strokeOpacity="0.08"
                strokeWidth="1"
              />
              <circle
                cx="400"
                cy="210"
                r="150"
                stroke="#a855f7"
                strokeOpacity="0.16"
                strokeWidth="1"
                strokeDasharray="4 8"
              />

              <motion.path
                d="M400 210C334 86 212 66 124 128C36 190 50 324 168 344C288 365 344 286 400 210C456 134 512 55 632 76C750 96 764 230 676 292C588 354 466 334 400 210Z"
                stroke="url(#splash-purple-white)"
                strokeWidth="18"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
              />

              <motion.path
                d="M400 210C334 86 212 66 124 128C36 190 50 324 168 344C288 365 344 286 400 210C456 134 512 55 632 76C750 96 764 230 676 292C588 354 466 334 400 210Z"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.5"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
              />
            </svg>
          </motion.div>

          {/* INNOVANTA in front */}
          <motion.div
            className="splash-foreground"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="splash-eyebrow">Open innovation ecosystem</div>
            <h1 className="splash-title">INNOVANTA</h1>
            <div className="splash-tagline">Manifest. Build. Impact.</div>
          </motion.div>

          <button className="splash-skip" onClick={dismiss} type="button">
            Skip intro
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
