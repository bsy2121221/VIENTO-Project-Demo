import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { authService } from '@/services/authService'
import './index.css'

// Phase 8: pages are split into files with hashed names. After a new deploy an open tab may ask for a file that no
// longer exists; reload once to pick up the new version (guarded so it can never loop).
window.addEventListener('vite:preloadError', (event) => {
  const key = 'viento.chunkReloadAt'
  const last = Number(sessionStorage.getItem(key) ?? 0)
  if (Date.now() - last < 60_000) return // already reloaded a moment ago: let the error surface
  sessionStorage.setItem(key, String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

// Restore the session from the httpOnly refresh cookie (if any) while the app renders.
void authService.restore()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
