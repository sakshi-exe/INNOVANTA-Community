import { motion } from 'framer-motion'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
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
      {/* Studio Backdrop, Architectural Grid, Ambient Glows, 3D Orb, Arches & Reflective Floor */}
      <div className="hero-studio__stage" aria-hidden="true">
        <div className="hero-studio__wall-grid" />
        <div className="hero-studio__ambient-glow" />

        {/* Left-side 3D Translucent Glass Sphere */}
        <div className="hero-studio__orb-wrap">
          <div className="hero-studio__orb-floor-glow" />
          <div className="hero-studio__orb">
            <span className="hero-studio__orb-refraction" />
            <span className="hero-studio__orb-highlight" />
            <span className="hero-studio__orb-rim" />
          </div>
        </div>

        {/* Right-side Illuminated Architectural Arches */}
        <div className="hero-studio__arches">
          <svg
            className="hero-studio__arches-svg"
            viewBox="0 0 520 560"
            fill="none"
            preserveAspectRatio="xMaxYMax slice"
          >
            <defs>
              <linearGradient id="arch-wall-fill" x1="120" y1="80" x2="520" y2="560" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFF8EE" stopOpacity="0.55" />
                <stop offset="50%" stopColor="#F5DEC0" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#E9A52E" stopOpacity="0.14" />
              </linearGradient>
              <linearGradient id="arch-rim-stroke" x1="80" y1="540" x2="510" y2="70" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F4C77B" stopOpacity="0.45" />
                <stop offset="45%" stopColor="#FFFDF8" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#FFE8BC" stopOpacity="0.85" />
              </linearGradient>
              <linearGradient id="arch-inner-fin" x1="260" y1="120" x2="460" y2="560" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFDF8" stopOpacity="0.42" />
                <stop offset="100%" stopColor="#E9A52E" stopOpacity="0.06" />
              </linearGradient>
              <filter id="arch-bloom" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="7" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Outer architectural arch */}
            <path
              d="M 520 82 C 295 82 145 255 145 560 L 520 560 Z"
              fill="url(#arch-wall-fill)"
            />
            <path
              d="M 145 560 C 145 255 295 82 520 82"
              stroke="url(#arch-rim-stroke)"
              strokeWidth="3.5"
              filter="url(#arch-bloom)"
            />

            {/* Nested recessed architectural fin & subtle inner arch */}
            <path
              d="M 520 155 C 345 155 225 295 225 560 L 520 560 Z"
              fill="url(#arch-inner-fin)"
            />
            <path
              d="M 225 560 C 225 295 345 155 520 155"
              stroke="#FFF8EC"
              strokeOpacity="0.55"
              strokeWidth="1.5"
            />
            <line x1="295" y1="220" x2="295" y2="560" stroke="#FFF9EE" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="390" y1="150" x2="390" y2="560" stroke="#FFF9EE" strokeOpacity="0.32" strokeWidth="1" />
          </svg>
        </div>

        {/* Reflective Floor & Illuminated Horizon Ring */}
        <div className="hero-studio__floor">
          <div className="hero-studio__horizon-line" />
          <div className="hero-studio__floor-ring" />
          <div className="hero-studio__floor-left-reflection" />
          <div className="hero-studio__floor-right-reflection" />
        </div>
      </div>

      {/* Centered Editorial Content */}
      <motion.div
        className="hero-studio__content"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="hero-studio__logo-wrap">
          <img
            className="hero-studio__logo"
            src="/assets/innovanta-logo.png"
            alt="INNOVANTA — Manifest. Build. Impact."
          />
        </div>

        <div className="hero-studio__label-row">
          <span className="hero-studio__label-line hero-studio__label-line--left" aria-hidden="true" />
          <span className="hero-studio__label">INNOVANTA COMMUNITY</span>
          <span className="hero-studio__label-line hero-studio__label-line--right" aria-hidden="true" />
        </div>

        <h1 className="hero-studio__title">
          Ideas deserve to
          <br />
          become <em>reality.</em>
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

        <div className="hero-studio__pillars">
          <span>A Community of Thinkers</span>
          <span className="hero-studio__dot" aria-hidden="true">•</span>
          <span>Builders</span>
          <span className="hero-studio__dot" aria-hidden="true">•</span>
          <span>Innovators</span>
        </div>

        <button
          type="button"
          className="hero-studio__scroll"
          onClick={scrollToContent}
          aria-label="Scroll to website content"
        >
          <ArrowDown size={15} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </motion.div>
    </section>
  )
}
