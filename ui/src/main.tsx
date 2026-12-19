import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = createRoot(document.getElementById('root')!)

// Design exploration: VITE_DESIGN=1..5 serves one variant of the skills screen. Removed after the choice.
const design = import.meta.env.VITE_DESIGN as string | undefined
const variants = import.meta.glob<{ default: ComponentType }>('./design/v*/App.tsx')
const loader = design ? variants[`./design/v${design}/App.tsx`] : undefined

if (loader) {
  loader().then((m) =>
    root.render(
      <StrictMode>
        <m.default />
      </StrictMode>,
    ),
  )
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
