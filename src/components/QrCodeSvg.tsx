import { useMemo } from 'react'

interface QrCodeSvgProps {
  value: string
  size?: number
}

function hashSeed(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function isFinderModule(r: number, c: number, n: number): boolean {
  const inTopLeft = r < 7 && c < 7
  const inTopRight = r < 7 && c >= n - 7
  const inBottomLeft = r >= n - 7 && c < 7
  return inTopLeft || inTopRight || inBottomLeft
}

function finderDark(r: number, c: number, n: number): boolean {
  const lr = r >= n - 7 ? r - (n - 7) : r
  const lc = c >= n - 7 ? c - (n - 7) : c
  if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true
  if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true
  return false
}

export function QrCodeSvg({ value, size = 128 }: QrCodeSvgProps) {
  const n = 21
  const modules = useMemo(() => {
    let state = hashSeed(value)
    const cells: boolean[] = []
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (isFinderModule(r, c, n)) {
          cells.push(finderDark(r, c, n))
        } else if (r === 6 || c === 6) {
          cells.push((r + c) % 2 === 0)
        } else {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0
          cells.push((state >>> 24) % 100 < 48)
        }
      }
    }
    return cells
  }, [value])

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${n + 2} ${n + 2}`}
      className="qr-svg"
      role="img"
      aria-label={`QR code for ticket ${value}`}
    >
      <rect x="0" y="0" width={n + 2} height={n + 2} rx="1.5" fill="#ffffff" />
      {modules.map((dark, idx) => {
        if (!dark) return null
        const r = Math.floor(idx / n)
        const c = idx % n
        return <rect key={idx} x={c + 1} y={r + 1} width="1" height="1" fill="#161518" />
      })}
    </svg>
  )
}
