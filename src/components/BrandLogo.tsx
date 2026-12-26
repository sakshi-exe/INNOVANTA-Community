import { useEffect, useState } from 'react'
import './BrandLogo.css'

type BrandLogoProps = {
  variant?: 'full' | 'mark' | 'symbol'
  className?: string
  alt?: string
  decorative?: boolean
  priority?: boolean
}

const VARIANT_DIMENSIONS: Record<'full' | 'mark' | 'symbol', { width: number; height: number }> = {
  symbol: { width: 184, height: 103 },
  mark: { width: 460, height: 304 },
  full: { width: 450, height: 385 },
}

function readIsDarkTheme(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.dataset.theme === 'dark'
}

export function BrandLogo({
  variant = 'full',
  className = '',
  alt = 'INNOVANTA — Manifest. Build. Impact.',
  decorative = false,
  priority = false,
}: BrandLogoProps) {
  const [isDark, setIsDark] = useState(readIsDarkTheme)

  useEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const observer = new MutationObserver(() => {
      setIsDark(root.dataset.theme === 'dark')
    })
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])

  const lightPng =
    variant === 'symbol'
      ? '/assets/innovanta-symbol.png'
      : variant === 'mark'
        ? '/assets/innovanta-logo-mark.png'
        : '/assets/innovanta-logo.png'
  const darkPng =
    variant === 'symbol'
      ? '/assets/innovanta-symbol-dark.png'
      : variant === 'mark'
        ? '/assets/innovanta-logo-mark-dark.png'
        : '/assets/innovanta-logo-dark.png'

  const activePng = isDark ? darkPng : lightPng
  const activeWebp = activePng.replace(/\.png$/i, '.webp')
  const { width, height } = VARIANT_DIMENSIONS[variant]
  const imgAlt = decorative ? '' : alt

  return (
    <span className={`brand-logo brand-logo--${variant} ${className}`.trim()}>
      <picture style={{ width: '100%', height: '100%', display: 'block' }}>
        <source srcSet={activeWebp} type="image/webp" />
        <img
          className="brand-logo__img"
          src={activePng}
          alt={imgAlt}
          width={width}
          height={height}
          loading="eager"
          decoding={priority ? 'sync' : 'async'}
          fetchPriority={priority ? 'high' : 'auto'}
          draggable={false}
        />
      </picture>
    </span>
  )
}
