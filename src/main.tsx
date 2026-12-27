import { createRoot } from 'react-dom/client'
import App from './App'
import { read } from './storage'
import { initial } from './closet'
import {
  loadAntigravityCatalog,
  loadOwnershipOverrides,
  mergeUnifiedCloset,
} from './antigravity'
import './styles.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {})
  })
}

const root = createRoot(document.getElementById('root')!)

Promise.all([
  read().then((data) => ({ data, readFailed: false })).catch(() => ({ data: initial, readFailed: true })),
  loadAntigravityCatalog(),
]).then(([{ data, readFailed }, baseCatalog]) => {
  const initialOverrides = loadOwnershipOverrides()
  const start = mergeUnifiedCloset(data, baseCatalog)
  root.render(
    <App
      start={start}
      catalog={baseCatalog}
      initialOverrides={initialOverrides}
      readFailed={readFailed}
    />
  )
})
