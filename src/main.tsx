import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The site ships its own font, so every computer draws the same letters (without it, Windows
// fell back to Segoe UI, which has no black weight for the hero name).
import '@fontsource-variable/inter/wght.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
