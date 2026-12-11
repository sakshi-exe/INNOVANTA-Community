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
  const lightSrc =
    variant === 'symbol'
      ? '/assets/innovanta-symbol.png'
      : variant === 'mark'
        ? '/assets/innovanta-logo-mark.png'
        : '/assets/innovanta-logo.png'
  const darkSrc =
    variant === 'symbol'
      ? '/assets/innovanta-symbol-dark.png'
      : variant === 'mark'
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
        decoding="async"
        draggable={false}
      />
      <img
        className="brand-logo__img brand-logo__img--dark"
        src={darkSrc}
        alt={imgAlt}
        loading="eager"
        decoding="async"
        draggable={false}
      />
    </span>
  )
}
