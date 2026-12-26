import { motion } from 'framer-motion'
import './AboutInnovantaSection.css'

const ECOSYSTEM_CATEGORIES = [
  { number: '01', label: 'Technology enthusiasts' },
  { number: '02', label: 'Researchers' },
  { number: '03', label: 'Builders' },
  { number: '04', label: 'Entrepreneurs' },
  { number: '05', label: 'Creative minds' },
] as const

export function AboutInnovantaSection() {
  return (
    <section className="section about-innovanta" aria-labelledby="about-innovanta-heading">
      <motion.div
        className="about-innovanta__frame"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="about-innovanta__top">
          <div className="about-innovanta__left">
            <div className="about-innovanta__eyebrow-row">
              <span className="about-innovanta__eyebrow-dash" aria-hidden="true" />
              <span className="about-innovanta__eyebrow">About Innovanta</span>
            </div>
            <h2 id="about-innovanta-heading" className="about-innovanta__title">
              Where <span className="about-innovanta__hl about-innovanta__hl--lavender">vision</span>
              <br />
              meets
              <br />
              <span className="about-innovanta__hl about-innovanta__hl--gold">execution</span>
            </h2>
          </div>

          <div className="about-innovanta__right">
            <p className="about-innovanta__serif-heading">An ecosystem for the curious</p>
            <p className="about-innovanta__desc">
              Innovanta is a <strong>student-led innovation ecosystem</strong> for technology
              enthusiasts, researchers, builders, entrepreneurs, and creative minds. We turn shared
              curiosity into <strong>real-world experiences.</strong>
            </p>
          </div>
        </div>

        <div className="about-innovanta__media">
          <picture style={{ width: '100%', height: '100%', display: 'block' }}>
            <source srcSet="/assets/about-studio.webp" type="image/webp" />
            <img
              src="/assets/about-studio.jpg"
              alt="INNOVANTA student builders, designers, and researchers collaborating in studio"
              width={1120}
              height={630}
              loading="lazy"
              decoding="async"
            />
          </picture>
        </div>

        <div className="about-innovanta__categories" role="list" aria-label="Community disciplines">
          {ECOSYSTEM_CATEGORIES.map((category, index) => (
            <motion.div
              key={category.number}
              className="about-innovanta__cat"
              role="listitem"
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.42, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="about-innovanta__cat-num">{category.number}</span>
              <span className="about-innovanta__cat-label">{category.label}</span>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </section>
  )
}
