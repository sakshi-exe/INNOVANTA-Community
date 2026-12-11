import { useEffect, useRef } from 'react'

interface MeshPoint {
  bx: number
  by: number
  x: number
  y: number
  vx: number
  vy: number
}

interface TrailPoint {
  x: number
  y: number
  life: number
}

interface Wave {
  x: number
  y: number
  radius: number
  maxRadius: number
  strength: number
  color: string
}

const GRID_STEP = 72
const SUB_STEP = 24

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
    let cols = 0
    let rows = 0
    let mesh: MeshPoint[] = []
    const trail: TrailPoint[] = []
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
      dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.max(1, Math.floor(width * dpr))
      canvas.height = Math.max(1, Math.floor(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      cols = Math.ceil(width / SUB_STEP) + 1
      rows = Math.ceil(height / SUB_STEP) + 1
      mesh = []
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * SUB_STEP
          const y = r * SUB_STEP
          mesh.push({ bx: x, by: y, x, y, vx: 0, vy: 0 })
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

    const wakeLoop = () => {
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
        trail.push({ x: loc.x, y: loc.y, life: 1 })
        if (trail.length > 22) trail.shift()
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

    const tick = () => {
      isRunning = false
      if (document.hidden) return
      if (document.documentElement.dataset.introActive === 'true') {
        if (!reducedMotion) {
          isRunning = true
          rafId = window.requestAnimationFrame(tick)
        }
        return
      }
      ctx.clearRect(0, 0, width, height)

      // 1. Update waves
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
        ctx.globalAlpha = w.strength * 0.35
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2)
        ctx.stroke()
        ctx.restore()
      }

      // 2. Update elastic mesh points
      const influence = 180
      let anyMoving = false
      for (let i = 0; i < mesh.length; i++) {
        const p = mesh[i]
        let tx = p.bx
        let ty = p.by

        if (pointer.active && !reducedMotion) {
          const dx = p.bx - pointer.x
          const dy = p.by - pointer.y
          const dist = Math.hypot(dx, dy)
          if (dist < influence && dist > 1) {
            const f = Math.pow(1 - dist / influence, 1.6)
            // Gentle outward lens warp
            tx += (dx / dist) * f * 22
            ty += (dy / dist) * f * 22
          }
        }

        for (const w of waves) {
          const dx = p.bx - w.x
          const dy = p.by - w.y
          const dist = Math.hypot(dx, dy)
          const band = Math.abs(dist - w.radius)
          if (band < 48 && dist > 1) {
            const f = (1 - band / 48) * w.strength * 20
            tx += (dx / dist) * f
            ty += (dy / dist) * f
          }
        }

        p.vx = (p.vx + (tx - p.x) * 0.16) * 0.74
        p.vy = (p.vy + (ty - p.y) * 0.16) * 0.74
        p.x += p.vx
        p.y += p.vy
        if (Math.abs(p.vx) > 0.04 || Math.abs(p.vy) > 0.04 || Math.abs(tx - p.x) > 0.08 || Math.abs(ty - p.y) > 0.08) {
          anyMoving = true
        }
      }

      // 3. Draw warped blueprint lines (every 3rd sub-step = 72px)
      const stride = Math.round(GRID_STEP / SUB_STEP)
      ctx.save()
      ctx.lineWidth = 1
      ctx.strokeStyle = colors.purple
      ctx.globalAlpha = 0.14

      // Horizontal warped lines
      for (let r = stride; r < rows; r += stride) {
        ctx.beginPath()
        for (let c = 0; c < cols; c++) {
          const p = mesh[r * cols + c]
          if (c === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()
      }

      // Vertical warped lines
      for (let c = stride; c < cols; c += stride) {
        ctx.beginPath()
        for (let r = 0; r < rows; r++) {
          const p = mesh[r * cols + c]
          if (r === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        }
        ctx.stroke()
      }
      ctx.restore()

      // 4. Crisp rotating '+' crosshairs near cursor (single neutral/accent tint)
      if (pointer.active && !reducedMotion) {
        for (let r = stride; r < rows; r += stride) {
          for (let c = stride; c < cols; c += stride) {
            const p = mesh[r * cols + c]
            const dx = p.x - pointer.x
            const dy = p.y - pointer.y
            const dist = Math.hypot(dx, dy)
            if (dist < 190) {
              const s = 1 - dist / 190
              const angle = s * (Math.PI / 4)
              const size = 3 + s * 3
              ctx.save()
              ctx.translate(p.x, p.y)
              ctx.rotate(angle)
              ctx.strokeStyle = colors.purple
              ctx.globalAlpha = 0.16 + s * 0.45
              ctx.lineWidth = 1
              ctx.beginPath()
              ctx.moveTo(-size, 0)
              ctx.lineTo(size, 0)
              ctx.moveTo(0, -size)
              ctx.lineTo(0, size)
              ctx.stroke()
              ctx.restore()
            }
          }
        }
      }

      if (!reducedMotion && (pointer.active || waves.length > 0 || anyMoving)) {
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
