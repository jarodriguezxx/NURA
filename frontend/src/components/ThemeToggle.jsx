import { useTheme } from './ThemeProvider.jsx'

export default function ThemeToggle() {
  const { darkMode, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Modo oscuro"
      aria-pressed={darkMode}
      className="flex items-center gap-2 rounded-xl border border-[#D6CDD3] bg-white px-3 py-1.5 text-xs font-semibold text-[#581E4B] transition-all duration-200 hover:bg-[#FCFAF2] dark:border-[#52444C] dark:bg-[#362D32] dark:text-[#F1E6EE] dark:hover:bg-[#40353B]"
      title="Cambiar tema"
    >
      {darkMode ? '𖤓˚࿔' : '⏾⋆.˚'}
    </button>
  )
}
