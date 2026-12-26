import { useEffect, useRef, useState } from 'react'

export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let rafId = 0
    const update = () => {
      rafId = 0
      const el = barRef.current
      if (!el) return
      const doc = document.documentElement
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight)
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll))
      el.style.transform = `scaleX(${ratio})`
    }
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <div
      ref={barRef}
      className="scroll-progress-bar"
      style={{ transform: 'scaleX(0)' }}
      aria-hidden="true"
    />
  )
}

export function TiltCard({
  children,
  className = '',
  delay = 0,
  interactive = false,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  interactive?: boolean
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true
    if (typeof IntersectionObserver === 'undefined') return true
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  })

  useEffect(() => {
    if (visible) return
    const node = ref.current
    if (!node) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true)
          io.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    io.observe(node)
    return () => io.disconnect()
  }, [visible])

  return (
    <div
      ref={ref}
      className={`${className} motion-reveal${visible ? ' is-visible' : ''}${interactive ? ' is-interactive' : ''}`.trim()}
      style={delay ? { transitionDelay: `${Math.min(delay, 0.3)}s` } : undefined}
    >
      {children}
    </div>
  )
}
