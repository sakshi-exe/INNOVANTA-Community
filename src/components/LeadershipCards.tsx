import { useRef } from 'react'
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion'
import type { ExecutiveMember } from '../data/about'
import { sanitizeHttpUrl } from '../lib/formSecurity'

function GithubGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 1.8 5.4 2.1 5.4 2.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 8.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" />
    </svg>
  )
}

function LinkedinGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  )
}

/** GitHub + LinkedIn actions. A missing link renders as a quiet, non-interactive chip. */
export function LeaderSocials({ member }: { member: ExecutiveMember }) {
  const github = sanitizeHttpUrl(member.github)
  const linkedin = sanitizeHttpUrl(member.linkedin)

  return (
    <div className="exec-actions">
      {github ? (
        <a
          className="exec-social"
          href={github}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${member.name} on GitHub`}
        >
          <GithubGlyph />
          <span>GitHub</span>
        </a>
      ) : (
        <span className="exec-social is-disabled" aria-disabled="true">
          <GithubGlyph />
          <span>GitHub</span>
        </span>
      )}
      {linkedin ? (
        <a
          className="exec-social"
          href={linkedin}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${member.name} on LinkedIn`}
        >
          <LinkedinGlyph />
          <span>LinkedIn</span>
        </a>
      ) : (
        <span className="exec-social is-disabled" aria-disabled="true">
          <LinkedinGlyph />
          <span>LinkedIn</span>
        </span>
      )}
    </div>
  )
}

function initialsOf(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * One identity card for every leader: dark editorial panel, gold frame,
 * pointer-driven 3D tilt, a light that follows the cursor and a slow
 * parallax on the portrait. Motion is disabled for reduced-motion visitors.
 */
function IdentityCard({
  member,
  index,
  eyebrow,
}: {
  member: ExecutiveMember
  index: number
  eyebrow: string
}) {
  const reduced = useReducedMotion()
  const cardRef = useRef<HTMLElement>(null)
  const rectRef = useRef<DOMRect | null>(null)

  const pointerX = useMotionValue(0.5)
  const pointerY = useMotionValue(0.5)
  const spring = { stiffness: 150, damping: 22, mass: 0.5 }
  const smoothX = useSpring(pointerX, spring)
  const smoothY = useSpring(pointerY, spring)

  const rotateY = useTransform(smoothX, [0, 1], [-8, 8])
  const rotateX = useTransform(smoothY, [0, 1], [6, -6])
  const photoX = useTransform(smoothX, [0, 1], [12, -12])
  const photoY = useTransform(smoothY, [0, 1], [10, -10])
  const glowLeft = useTransform(smoothX, (v) => `${v * 100}%`)
  const glowTop = useTransform(smoothY, (v) => `${v * 100}%`)
  const spotlight = useMotionTemplate`radial-gradient(340px circle at ${glowLeft} ${glowTop}, rgba(217, 163, 78, 0.2), transparent 68%)`

  const handleEnter = () => {
    if (reduced || !cardRef.current) return
    rectRef.current = cardRef.current.getBoundingClientRect()
  }

  const handleMove = (event: React.MouseEvent<HTMLElement>) => {
    if (reduced || !cardRef.current) return
    const rect = rectRef.current ?? cardRef.current.getBoundingClientRect()
    rectRef.current = rect
    pointerX.set((event.clientX - rect.left) / rect.width)
    pointerY.set((event.clientY - rect.top) / rect.height)
  }

  const handleLeave = () => {
    rectRef.current = null
    pointerX.set(0.5)
    pointerY.set(0.5)
  }

  return (
    <motion.div
      className="founder-shell"
      initial={{ opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.7, delay: (index - 1) * 0.06, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.article
        ref={cardRef}
        className="founder-card"
        onMouseEnter={handleEnter}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        style={{ rotateX, rotateY }}
      >
        <motion.div className="founder-spot" style={{ background: spotlight }} aria-hidden="true" />
        <span className="founder-index" aria-hidden="true">{String(index).padStart(2, '0')}</span>

        <div className="founder-media">
          <div className="founder-halo" aria-hidden="true" />
          <div className="founder-photo-frame">
            <motion.img
              className="founder-photo"
              src={member.photoUrl}
              alt={`${member.name} — ${member.designation}`}
              loading="lazy"
              decoding="async"
              style={{ x: photoX, y: photoY }}
            />
            <span className="founder-seal" aria-hidden="true">{initialsOf(member.name)}</span>
          </div>
        </div>

        <div className="founder-body">
          <span className="founder-eyebrow">
            <i aria-hidden="true" />
            {eyebrow}
          </span>
          <h3 className="founder-name">{member.name}</h3>
          <span className="founder-role">{member.designation} · INNOVANTA</span>
          <span className="founder-divider" aria-hidden="true" />
          <LeaderSocials member={member} />
        </div>
      </motion.article>
    </motion.div>
  )
}

/** Founder card — first identity card in the leadership list. */
export function FounderIdentityCard({ member }: { member: ExecutiveMember }) {
  return <IdentityCard member={member} index={1} eyebrow="Founder" />
}

/** Executive card — same design as the founder card, stacked below it. */
export function ExecutiveIdentityCard({
  member,
  index,
}: {
  member: ExecutiveMember
  index: number
}) {
  return <IdentityCard member={member} index={index} eyebrow="Executive" />
}
