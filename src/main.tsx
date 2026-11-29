import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Inter Tight (Google Fonts) liegt als Paket im Bundle, die App lädt nichts von außen nach.
import '@fontsource-variable/inter-tight'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
