import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

import { HeroUIProvider, ToastProvider } from "@heroui/react";

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HeroUIProvider>
        <ToastProvider />
        <main className="dark">
          <App />
        </main>
    </HeroUIProvider>
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js')
      console.log('SW registered', reg)

      // Détection update
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            console.log('New SW available')
            window.dispatchEvent(new CustomEvent('openModal'))
          }
        })
      })

    } catch (err) {
      console.error('SW registration failed:', err)
    }
  })
}
