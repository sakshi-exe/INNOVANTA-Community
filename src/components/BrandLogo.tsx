import { useId } from 'react'
import './BrandLogo.css'

type BrandLogoProps = {
  variant?: 'full' | 'mark' | 'symbol'
  className?: string
  alt?: string
  decorative?: boolean
}

export function BrandLogo({
  variant = 'full',
  className = '',
  alt = 'INNOVANTA — Manifest. Build. Impact.',
  decorative = false,
}: BrandLogoProps) {
  const gradId = useId()
  const glowId = useId()

  if (variant === 'symbol') {
    return (
      <span
        className={`brand-logo brand-logo--symbol ${className}`.trim()}
        aria-hidden={decorative ? 'true' : undefined}
        role={decorative ? undefined : 'img'}
        aria-label={decorative ? undefined : alt}
      >
        <svg
          className="brand-logo__symbol-svg"
          viewBox="0 0 100 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={gradId} x1="10" y1="32" x2="90" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6d28d9" />
              <stop offset="48%" stopColor="#a855f7" />
              <stop offset="72%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id={glowId} x1="10" y1="32" x2="90" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c4b5fd" />
              <stop offset="50%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#fde68a" />
            </linearGradient>
          </defs>

          {/* Continuously moving infinity loop behind the I */}
          <g className="brand-logo__infinity-group">
            <path
              className="brand-logo__infinity-base"
              d="M50 32 C38 14 14 14 14 32 C14 50 38 50 50 32 C62 14 86 14 86 32 C86 50 62 50 50 32 Z"
              stroke={`url(#${gradId})`}
              strokeWidth="7.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              className="brand-logo__infinity-flow"
              d="M50 32 C38 14 14 14 14 32 C14 50 38 50 50 32 C62 14 86 14 86 32 C86 50 62 50 50 32 Z"
              stroke={`url(#${glowId})`}
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Crisp serif 'I' anchored in front */}
          <g className="brand-logo__letter-i">
            <path
              d="M42.5 11 H57.5 V15.2 H52.8 V48.8 H57.5 V53 H42.5 V48.8 H47.2 V15.2 H42.5 Z"
              fill="currentColor"
            />
          </g>
        </svg>
      </span>
    )
  }

  const lightSrc =
    variant === 'mark'
      ? '/assets/innovanta-logo-mark.png'
      : '/assets/innovanta-logo.png'
  const darkSrc =
    variant === 'mark'
      ? '/assets/innovanta-logo-mark-dark.png'
      : '/assets/innovanta-logo-dark.png'
  const imgAlt = decorative ? '' : alt

  return (
    <span className={`brand-logo brand-logo--${variant} ${className}`.trim()}>
      <img
        className="brand-logo__img brand-logo__img--light"
        src={lightSrc}
        alt={imgAlt}
        loading="eager"
        decoding="sync"
        draggable={false}
      />
      <img
        className="brand-logo__img brand-logo__img--dark"
        src={darkSrc}
        alt={imgAlt}
        loading="eager"
        decoding="sync"
        draggable={false}
      />
    </span>
  )
}
