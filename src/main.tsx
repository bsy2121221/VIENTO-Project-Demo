import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { authService } from '@/services/authService'
import './index.css'

// Restore the session from the httpOnly refresh cookie (if any) while the app renders.
void authService.restore()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
