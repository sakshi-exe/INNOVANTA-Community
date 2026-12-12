import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Briefcase,
  CalendarDays,
  Compass,
  Home,
  Info,
  Rocket,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { nav } from '../data/nav'

const iconMap = {
  '/': Home,
  '/about': Info,
  '/events': CalendarDays,
  '/projects': Rocket,
  '/opportunities': Briefcase,
  '/community': Users,
  '/admin': ShieldCheck,
} as const

const ARC_RADIUS = 144
const STEP_DEG = 15

export function RadialNav({ isAdmin = false }: { isAdmin?: boolean }) {
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const visibleItems = nav.filter((item) => item.to !== '/admin' || isAdmin)

  const activeItem = visibleItems.find((item) => item.to === pathname) ?? visibleItems[0]

  // Hide radial nav whenever a modal, login gate, or admin drawer is open
  useEffect(() => {
    let timer = 0
    const checkOverlay = () => {
      const hasOverlay = Boolean(
        document.querySelector('.modal-backdrop, .admin-drawer, .login-gate-backdrop, .intro-splash'),
      )
      setModalOpen(hasOverlay)
      if (hasOverlay) setOpen(false)
    }
    const scheduleCheck = () => {
      if (timer) return
      timer = window.setTimeout(() => {
        timer = 0
        checkOverlay()
      }, 80)
    }
    checkOverlay()
    const observer = new MutationObserver(scheduleCheck)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      if (timer) window.clearTimeout(timer)
    }
  }, [])

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (modalOpen) return null

  return (
    <nav className="radial-nav" ref={rootRef} aria-label="Primary navigation">
      <div className="radial-stage">
        <AnimatePresence>
          {open &&
            visibleItems.map((item, idx) => {
              const angleRad = (idx * STEP_DEG * Math.PI) / 180
              const x = -Math.round(Math.cos(angleRad) * ARC_RADIUS)
              const y = -Math.round(Math.sin(angleRad) * ARC_RADIUS)
              const isActive = pathname === item.to
              const showTooltip = hovered === item.to
              const IconComp = iconMap[item.to as keyof typeof iconMap] ?? Home

              return (
                <motion.div
                  key={item.to}
                  className="radial-item-wrap"
                  initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
                  animate={{ x, y, scale: 1, opacity: 1 }}
                  exit={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 26,
                    delay: open ? idx * 0.04 : (visibleItems.length - 1 - idx) * 0.025,
                  }}
                >
                  <button
                    type="button"
                    className={`radial-item ${isActive ? 'active' : ''}`}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    onMouseEnter={() => setHovered(item.to)}
                    onMouseLeave={() => setHovered((cur) => (cur === item.to ? null : cur))}
                    onFocus={() => setHovered(item.to)}
                    onBlur={() => setHovered((cur) => (cur === item.to ? null : cur))}
                    onClick={() => {
                      setOpen(false)
                      setHovered(null)
                      navigate(item.to)
                    }}
                  >
                    <IconComp size={16} strokeWidth={1.6} />
                  </button>

                  <AnimatePresence>
                    {showTooltip && (
                      <motion.span
                        className="radial-tooltip"
                        initial={{ opacity: 0, x: 6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 6 }}
                        transition={{ duration: 0.14 }}
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
        </AnimatePresence>
      </div>

      <div className="radial-trigger-row">
        <span className="radial-active-label">{activeItem.label}</span>
        <motion.button
          type="button"
          className="radial-trigger"
          aria-expanded={open}
          aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setOpen((v) => !v)}
          whileTap={{ scale: 0.92 }}
        >
          {open ? <X size={18} strokeWidth={1.75} /> : <Compass size={18} strokeWidth={1.75} />}
        </motion.button>
      </div>
    </nav>
  )
}
