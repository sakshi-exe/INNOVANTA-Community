import { useEffect, useRef } from 'react'

interface VortexMote {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  gold: boolean
}

interface Wave {
  x: number
  y: number
  radius: number
  maxRadius: number
  strength: number
  color: string
}

export function InteractiveBlueprintCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let dpr = 1
    let t = 0
    const motes: VortexMote[] = []
    const waves: Wave[] = []
    let rafId = 0
    let cachedRect: DOMRect | null = null
    let isRunning = false

    const pointer = { x: -9999, y: -9999, active: false }

    const readColors = () => {
      const s = getComputedStyle(document.documentElement)
      return {
        purple: s.getPropertyValue('--purple').trim() || '#b99be8',
        gold: s.getPropertyValue('--gold').trim() || '#d9a34e',
        grid: s.getPropertyValue('--grid').trim() || '#3d332b',
      }
    }
    let colors = readColors()

    const refreshRect = () => {
      cachedRect = canvas.getBoundingClientRect()
    }

    const rebuildMesh = () => {
      const parent = canvas.parentElement
      if (!parent) return
      const rect = parent.getBoundingClientRect()
      cachedRect = rect
      width = rect.width
      height = rect.height
      dpr = 1
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      if (motes.length === 0 && width > 0 && height > 0) {
        const maxMotes = width < 768 ? 24 : 65
        const minMotes = width < 768 ? 14 : 36
        const count = Math.min(maxMotes, Math.max(minMotes, Math.floor((width * height) / 22000)))
        for (let i = 0; i < count; i++) {
          motes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: 0,
            vy: 0,
            size: 1.2 + Math.random() * 2.1,
            gold: i % 3 === 0,
          })
        }
      }
    }

    const toLocal = (cx: number, cy: number) => {
      const rect = cachedRect ?? canvas.getBoundingClientRect()
      return {
        x: cx - rect.left,
        y: cy - rect.top,
        inside: cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom,
      }
    }

    let lastActiveMs = performance.now()
    const wakeLoop = () => {
      lastActiveMs = performance.now()
      if (reducedMotion || isRunning || document.hidden) return
      isRunning = true
      rafId = window.requestAnimationFrame(tick)
    }

    const onMouseMove = (e: MouseEvent) => {
      const loc = toLocal(e.clientX, e.clientY)
      pointer.x = loc.x
      pointer.y = loc.y
      pointer.active = loc.inside
      if (loc.inside && !reducedMotion) {
        wakeLoop()
      }
    }

    const onMouseLeave = () => {
      pointer.active = false
    }

    const onClick = (e: MouseEvent) => {
      const loc = toLocal(e.clientX, e.clientY)
      if (!loc.inside || reducedMotion) return
      colors = readColors()
      waves.push({
        x: loc.x,
        y: loc.y,
        radius: 8,
        maxRadius: 320,
        strength: 1,
        color: waves.length % 2 === 0 ? colors.purple : colors.gold,
      })
      wakeLoop()
    }

    const themeObs = new MutationObserver(() => {
      colors = readColors()
      wakeLoop()
    })
    themeObs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    const resizeObs = new ResizeObserver(() => {
      rebuildMesh()
      wakeLoop()
    })
    if (canvas.parentElement) resizeObs.observe(canvas.parentElement)
    rebuildMesh()

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('click', onClick, { passive: true })
    window.addEventListener('scroll', refreshRect, { passive: true })
    document.addEventListener('mouseleave', onMouseLeave)

    let lastFrameTime = 0
    const tick = (now = 0) => {
      isRunning = false
      if (document.hidden) return
      if (document.documentElement.dataset.introActive === 'true') {
        if (!reducedMotion) {
          isRunning = true
          rafId = window.requestAnimationFrame(tick)
        }
        return
      }
      const minInterval = pointer.active || waves.length > 0 ? 16 : 33
      if (now && now - lastFrameTime < minInterval) {
        if (!reducedMotion) {
          isRunning = true
          rafId = window.requestAnimationFrame(tick)
        }
        return
      }
      lastFrameTime = now
      ctx.clearRect(0, 0, width, height)
      t += 0.016

      // 1. Update click pulse waves
      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i]
        w.radius += 7
        w.strength *= 0.955
        if (w.radius >= w.maxRadius || w.strength < 0.02) {
          waves.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.strokeStyle = w.color
        ctx.globalAlpha = w.strength * 0.38
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // 2. Magnetic Flow Vortex motes
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i]
        const angle = Math.sin(m.x * 0.008 + t * 0.65) + Math.cos(m.y * 0.008 - t * 0.5)
        m.vx = m.vx * 0.92 + Math.cos(angle) * 0.24
        m.vy = m.vy * 0.92 + Math.sin(angle) * 0.24

        if (pointer.active && !reducedMotion) {
          const dx = m.x - pointer.x
          const dy = m.y - pointer.y
          const d = Math.hypot(dx, dy)
          if (d < 160 && d > 1) {
            const f = (1 - d / 160) * 1.45
            m.vx += (-dy / d) * f + (dx / d) * f * 0.35
            m.vy += (dx / d) * f + (dy / d) * f * 0.35
          }
        }

        for (const w of waves) {
          const dx = m.x - w.x
          const dy = m.y - w.y
          const d = Math.hypot(dx, dy)
          if (Math.abs(d - w.radius) < 42 && d > 1) {
            const f = w.strength * 1.35
            m.vx += (dx / d) * f
            m.vy += (dy / d) * f
          }
        }

        m.x += m.vx
        m.y += m.vy
        if (m.x < 0) m.x = width
        if (m.x > width) m.x = 0
        if (m.y < 0) m.y = height
        if (m.y > height) m.y = 0

        ctx.globalAlpha = 0.62
        ctx.fillStyle = m.gold ? colors.gold : colors.purple
        ctx.beginPath()
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2)
        ctx.fill()
      }

      if (!reducedMotion && (waves.length > 0 || performance.now() - lastActiveMs < 1600)) {
        isRunning = true
        rafId = window.requestAnimationFrame(tick)
      }
    }

    wakeLoop()

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('click', onClick)
      window.removeEventListener('scroll', refreshRect)
      document.removeEventListener('mouseleave', onMouseLeave)
      resizeObs.disconnect()
      themeObs.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className="blueprint-canvas" aria-hidden="true" />
}
