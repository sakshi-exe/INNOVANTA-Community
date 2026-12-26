import type { ReactNode } from 'react'
import { motion } from 'framer-motion'

export function Blueprint({
  children,
  className = '',
}: {
  children?: ReactNode
  className?: string
}) {
  return <div className={`blueprint-section ${className}`}>{children}</div>
}

export function InfinityArt({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`infinity-art ${compact ? 'compact' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 700 390" fill="none">
        <ellipse cx="350" cy="195" rx="292" ry="292" stroke="currentColor" strokeOpacity=".12" />
        <ellipse
          cx="350"
          cy="195"
          rx="220"
          ry="220"
          stroke="currentColor"
          strokeOpacity=".1"
          strokeDasharray="3 8"
        />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#b99be8"
          strokeWidth="42"
          strokeLinecap="round"
          opacity=".7"
        />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="#d9a34e"
          strokeWidth="38"
          strokeLinecap="round"
          opacity=".38"
          transform="translate(34 18)"
        />
        <path
          d="M350 195C292 85 186 67 109 122C31 178 43 296 146 314C252 333 300 263 350 195C400 127 448 57 554 76C660 95 668 214 590 268C512 322 408 305 350 195Z"
          stroke="currentColor"
          strokeOpacity=".18"
          strokeWidth="2"
          strokeDasharray="7 9"
        />
        <path
          d="M350 195L350 24M350 195L350 366M350 195L105 195M350 195L595 195"
          stroke="currentColor"
          strokeOpacity=".16"
        />
        <circle cx="350" cy="195" r="8" fill="#b99be8" />
        <circle cx="350" cy="195" r="3" fill="#302019" />
      </svg>
    </div>
  )
}

export function PageTitle({
  eyebrow,
  script,
  title,
  intro,
  className,
  children,
}: {
  eyebrow: string
  script?: string
  title: string
  intro: string
  className?: string
  children?: ReactNode
}) {
  return (
    <Blueprint className={className ? `page-title ${className}` : 'page-title'}>
      <motion.div
        className="page-title-inner"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="eyebrow">{eyebrow}</span>
        {script && <span className="script">{script}</span>}
        <h1>{title}</h1>
        <p>{intro}</p>
      </motion.div>
      {children && (
        <main id="main-content" tabIndex={-1} className="page-content">
          {children}
        </main>
      )}
    </Blueprint>
  )
}
