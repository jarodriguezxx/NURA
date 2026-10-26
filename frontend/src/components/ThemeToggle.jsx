import { useEffect, useState } from 'react'

export default function ThemeToggle() {
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark'
  })

  useEffect(() => {
    const root = document.documentElement
    if (darkMode) {
      root.classList.add('dark')
      localStorage.setItem('theme', 'dark')
    } else {
      root.classList.remove('dark')
      localStorage.setItem('theme', 'light')
    }
  }, [darkMode])

  return (
    <button
      onClick={() => setDarkMode(!darkMode)}
      className="flex items-center gap-2 rounded-xl border border-[#D6CDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#581E4B] transition-all duration-200 hover:bg-[#FCFAF2] dark:border-[#52444C] dark:bg-[#362D32] dark:text-[#F1E6EE] dark:hover:bg-[#40353B]"
      title="Cambiar tema"
    >
      {darkMode ? '☀️ Modo Claro' : '🌙 Modo Oscuro'}
    </button>
  )
}