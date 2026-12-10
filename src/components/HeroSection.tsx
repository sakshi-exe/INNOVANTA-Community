import { motion } from 'framer-motion'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BrandLogo } from './BrandLogo'
import './HeroSection.css'

export function HeroSection() {
  const scrollToContent = () => {
    const target = document.getElementById('main-content')
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <section className="hero-studio" aria-label="INNOVANTA Hero">

      {/* Subtle Grid, Left Curved Shapes & Right Circular Outlines */}
      <div className="hero-studio__stage" aria-hidden="true">
        <div className="hero-studio__grid" />
        <div className="hero-studio__ambient" />

        {/* Left oversized overlapping curved shapes */}
        <svg
          className="hero-studio__curves-left"
          viewBox="0 0 420 520"
          fill="none"
          preserveAspectRatio="xMinYMax slice"
        >
          <defs>
            <linearGradient id="hero-left-warm-1" x1="0" y1="80" x2="360" y2="520" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EFD7B8" stopOpacity="0.46" />
              <stop offset="100%" stopColor="#F8F0E5" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hero-left-warm-2" x1="0" y1="220" x2="260" y2="520" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EBC69A" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#F8F0E5" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            className="hero-studio__left-shape-1"
            d="M 0 110 C 165 185 260 330 275 520 L 0 520 Z"
            fill="url(#hero-left-warm-1)"
          />
          <path
            className="hero-studio__left-shape-2"
            d="M 0 250 C 110 310 175 405 185 520 L 0 520 Z"
            fill="url(#hero-left-warm-2)"
          />
        </svg>

        {/* Right large circular outline curves */}
        <svg
          className="hero-studio__curves-right"
          viewBox="0 0 540 620"
          fill="none"
          preserveAspectRatio="xMaxYMid slice"
        >
          <defs>
            <radialGradient id="hero-right-warm-fill" cx="85%" cy="62%" r="72%">
              <stop offset="0%" stopColor="#F2D4AD" stopOpacity="0.44" />
              <stop offset="65%" stopColor="#F7E7D1" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#F8F0E5" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="hero-right-dark-ring-1" x1="180" y1="60" x2="520" y2="580" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#9D5BD2" stopOpacity="0.48" />
              <stop offset="55%" stopColor="#D67C2B" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#E68619" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="hero-right-dark-ring-2" x1="230" y1="140" x2="520" y2="580" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#B982E5" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#E68619" stopOpacity="0.32" />
            </linearGradient>
          </defs>
          <circle className="hero-studio__right-fill" cx="485" cy="390" r="350" fill="url(#hero-right-warm-fill)" />
          <circle
            cx="485"
            cy="390"
            r="348"
            stroke="rgba(255, 255, 255, 0.72)"
            strokeWidth="1.25"
            className="hero-studio__ring-outer"
          />
          <circle
            cx="495"
            cy="405"
            r="268"
            stroke="rgba(255, 255, 255, 0.56)"
            strokeWidth="1"
            className="hero-studio__ring-inner"
          />
        </svg>
      </div>

      {/* Centered Editorial Content */}
      <motion.div
        className="hero-studio__content"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="hero-studio__logo-wrap">
          <BrandLogo
            variant="mark"
            className="hero-studio__logo"
            alt="INNOVANTA"
          />
          <p className="hero-studio__brand-tagline">
            <span className="hero-studio__tag-manifest">MANIFEST.</span>{' '}
            <span className="hero-studio__tag-build">BUILD.</span>{' '}
            <span className="hero-studio__tag-impact">IMPACT.</span>
          </p>
        </div>

        <div className="hero-studio__label-row">
          <span className="hero-studio__label-line" aria-hidden="true" />
          <span className="hero-studio__label">INNOVANTA COMMUNITY</span>
          <span className="hero-studio__label-line" aria-hidden="true" />
        </div>

        <h1 className="hero-studio__title">
          Ideas deserve to
          <br />
          become <span className="hero-studio__accent">reality.</span>
        </h1>

        <p className="hero-studio__desc">
          A community of thinkers, builders and innovators,
          <br className="hero-studio__desc-br" /> working together to turn ideas into impact.
        </p>

        <div className="hero-studio__actions">
          <Link className="hero-studio__btn hero-studio__btn--primary" to="/community">
            <span>Explore the Community</span>
            <ArrowRight size={16} strokeWidth={1.7} aria-hidden="true" />
          </Link>
          <Link className="hero-studio__btn hero-studio__btn--secondary" to="/about">
            <span>Discover INNOVANTA</span>
            <ArrowRight size={16} strokeWidth={1.7} aria-hidden="true" />
          </Link>
        </div>

        <div className="hero-studio__bottom">
          <div className="hero-studio__tagline-row">
            <span className="hero-studio__tagline-line" aria-hidden="true" />
            <div className="hero-studio__pillars">
              <span>A Community of Thinkers</span>
              <span className="hero-studio__dot" aria-hidden="true">•</span>
              <span>Builders</span>
              <span className="hero-studio__dot" aria-hidden="true">•</span>
              <span>Innovators</span>
            </div>
            <span className="hero-studio__tagline-line" aria-hidden="true" />
          </div>

          <button
            type="button"
            className="hero-studio__scroll"
            onClick={scrollToContent}
            aria-label="Scroll to website content"
          >
            <ArrowDown size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    </section>
  )
}
