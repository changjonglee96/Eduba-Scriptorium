import React from 'react'
import ReactDOM from 'react-dom/client'
import { App } from './App'
import './styles.css'
import './research-ui.css'
import './theme-palettes.css'
import './click-feedback.css'
import { installScrollbarVisibility } from './scrollbarVisibility'

const disposeScrollbars = installScrollbarVisibility()
if (import.meta.hot) import.meta.hot.dispose(disposeScrollbars)

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
