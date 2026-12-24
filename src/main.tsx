import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// import { SpeedInsights } from "@vercel/speed-insights/next"
import './index.css'
import App from './App.tsx'

document.addEventListener('dragstart', (event) => {
  if (
    event.target instanceof HTMLImageElement ||
    event.target instanceof HTMLVideoElement
  ) {
    event.preventDefault()
  }
})

document.addEventListener('contextmenu', (event) => {
  if (
    event.target instanceof HTMLImageElement ||
    event.target instanceof HTMLVideoElement
  ) {
    event.preventDefault()
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
