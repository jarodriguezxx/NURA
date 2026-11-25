import { createContext, useContext, useLayoutEffect, useState } from 'react'

const ThemeContext = createContext(null)

function savedTheme() {
  try { return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light' }
  catch { return 'light' }
}

export function useTheme() { return useContext(ThemeContext) }

export default function ThemeProvider({ enabled, children }) {
  const [theme, setTheme] = useState(savedTheme)

  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', enabled && theme === 'dark')
    root.style.colorScheme = enabled && theme === 'dark' ? 'dark' : 'light'
    return () => { root.classList.remove('dark'); root.style.removeProperty('color-scheme') }
  }, [enabled, theme])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try { localStorage.setItem('theme', next) } catch { /* El tema sigue funcionando sin almacenamiento. */ }
  }

  return <ThemeContext.Provider value={{ darkMode: theme === 'dark', toggleTheme }}>{children}</ThemeContext.Provider>
}
