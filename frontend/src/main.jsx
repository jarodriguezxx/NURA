import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { UnsavedChangesProvider } from './components/UnsavedChanges.jsx'
import './styles.css'

createRoot(document.getElementById('root')).render(<StrictMode><UnsavedChangesProvider><App /></UnsavedChangesProvider></StrictMode>)
