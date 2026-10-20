import { useState } from "react";
import { IconEye, IconEyeOff, IconLock, IconMail, IconPlant2 } from "@tabler/icons-react";

function Atmosphere() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute -bottom-[260px] -left-[260px] size-[520px] rounded-full md:size-[750px] md:-bottom-[190px] md:-left-[250px]"
        style={{ background: "radial-gradient(circle, #E7EBDD 0%, rgba(231,235,221,0) 70%)" }}
      />
      <div
        className="absolute -right-[200px] -top-[160px] h-[420px] w-[380px] rounded-full md:-right-[270px] md:-top-[160px] md:size-[660px]"
        style={{ background: "radial-gradient(circle, #EEE7F1 0%, rgba(238,231,241,0) 70%)" }}
      />
      <svg
        className="absolute bottom-0 left-0 h-[200px] w-[200px] opacity-50 md:h-[300px] md:w-[355px]"
        viewBox="0 0 355 300"
        fill="none"
      >
        <g stroke="#AAB59C" strokeWidth="1">
          <path d="M175 300C130 240 100 180 120 120c60 20 90 90 78 170" transform="translate(0 0)" />
          <path d="M62 300C20 260 0 200 10 160c40 10 80 70 52 140" />
          <path d="M230 240c60 2 114-50 119-108-57 4-97 42-119 108z" />
        </g>
      </svg>
    </div>
  );
}

function Logo() {
  return (
    <svg width="58" height="68" viewBox="0 0 58 68" fill="none" aria-hidden>
      <path d="M31 10C37 19 54 23 54 41C54 56 44 65 31 65V10Z" fill="#6B4E71" />
      <path d="M28 4C25 17 4 21 4 41C4 56 14 65 28 65V4Z" fill="#3A4D39" />
      <path
        d="M27.4449 23.0919C22.3348 18.104 17.2246 23.0919 18.2467 27.0823C11.0925 28.0798 12.1145 35.0629 16.2026 37.0581M16.2026 37.0581C12.1145 43.0436 19.2687 48.0315 24.3788 44.0411M16.2026 37.0581C20.2907 34.0653 23.3568 36.0605 23.3568 39.0532M19.2687 28.0798C24.3788 26.0847 26.4229 30.075 24.3788 33.0677M33.5771 23.0919C38.6872 19.1016 43.7974 23.0919 41.7533 28.0798M35.6212 33.0677C33.5771 30.075 36.6432 26.0847 41.7533 28.0798C48.9075 29.0774 47.8855 35.0629 43.7974 37.0581M43.7974 37.0581C47.8855 43.0436 40.7313 47.0339 35.6212 43.0436M43.7974 37.0581C39.7093 34.0653 36.6432 36.0605 36.6432 39.0532M28.467 34.0653C25.4009 43.0436 28.467 48.0315 25.4009 53.0194L19.2687 58.0073M25.4009 50.0266L18.2467 51.0242L15.1806 54.0169M30.511 41.0484C33.5771 47.0339 31.533 51.0242 34.5991 55.0145M34.5991 55.0145L40.7313 59.0048M34.5991 55.0145V61M33.5771 50.0266L41.7533 49.029L44.8194 52.0218M28.467 52.0218V60.0024"
        stroke="#FAF8F5"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M29 13C29 7 33 4 38 3" stroke="#3A4D39" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

const fieldClass =
  "relative flex h-12 items-center gap-3 rounded-xl border border-[#898E82] bg-white/70 pl-4 focus-within:border-[#3A4D39] focus-within:ring-2 focus-within:ring-[#3A4D39]/30";
const labelClass =
  "absolute -top-2 left-3 bg-[#FAF8F5] px-1 text-xs font-medium leading-4 text-[#3A4D39]";
const inputClass =
  "min-w-0 flex-1 bg-transparent text-[15px] text-[#1C201B] outline-none placeholder:text-[#61665D]";

export default function LoginPage({ onLogin }) {
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [remember, setRemember] = useState(() => {
    try { return Boolean(localStorage.getItem("nura.correo")); } catch { return false; }
  });
  const [correo, setCorreo] = useState(() => {
    try { return localStorage.getItem("nura.correo") || ""; } catch { return ""; }
  });

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      await onLogin(correo, password);
      try {
        if (remember) localStorage.setItem("nura.correo", correo);
        else localStorage.removeItem("nura.correo");
      } catch { /* Login also works when browser storage is unavailable. */ }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center gap-7 overflow-hidden bg-[#FAF8F5] px-6 pb-4 pt-[52px] md:gap-8 md:pb-12 md:pt-28">
      <Atmosphere />

      <header className="relative flex w-full max-w-[520px] flex-col items-center gap-3">
        <Logo />
        <p className="text-[32px] font-medium text-[#3A4D39] md:text-4xl">NURA</p>
        <p className="text-center text-sm text-[#3A4D39] md:text-base" style={{ lineHeight: 1.5 }}>
          Tu espacio seguro para nutrir mente y cuerpo libre de juicios
        </p>
      </header>

      <section
        aria-labelledby="login-title"
        className="relative flex w-full max-w-[496px] flex-col gap-6 rounded-3xl border border-white bg-white/70 p-6 shadow-[0_6px_24px_rgba(58,77,57,0.05)] md:p-9"
      >
        <div className="flex flex-col gap-2">
          <h1 id="login-title" className="text-[26px] font-semibold leading-tight text-[#3A4D39] md:text-[28px]">
            Iniciar Sesión
          </h1>
          <p className="text-sm text-[#61665D]" style={{ lineHeight: 1.5 }}>
            Ingresa tus datos para acceder a tus módulos y seguimiento
          </p>
        </div>

        <form className="flex flex-col gap-6" onSubmit={submit}>
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-col gap-5">
            <div className={fieldClass}>
              <label htmlFor="email" className={labelClass}>
                Correo electrónico
              </label>
              <IconMail size={18} stroke={1.5} className="shrink-0 text-[#61665D]" aria-hidden />
              <input
                id="email"
                name="email"
                value={correo}
                onChange={(event) => setCorreo(event.target.value)}
                type="email"
                autoComplete="email"
                required
                placeholder="ejemplo@correo.com"
                className={inputClass + " pr-4"}
              />
            </div>

            <div className={fieldClass + " pr-0"}>
              <label htmlFor="password" className={labelClass}>
                Contraseña
              </label>
              <IconLock size={18} stroke={1.5} className="shrink-0 text-[#61665D]" aria-hidden />
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                className="flex size-12 shrink-0 items-center justify-center rounded-xl text-[#61665D] outline-none focus-visible:ring-2 focus-visible:ring-[#3A4D39]"
              >
                {showPassword ? <IconEyeOff size={20} stroke={1.5} /> : <IconEye size={20} stroke={1.5} />}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col items-start md:flex-row md:items-center md:justify-between">
              <label htmlFor="remember" className="flex h-12 cursor-pointer items-center text-[13px] text-[#1C201B]">
                <span className="flex size-12 items-center justify-center">
                  <input
                    id="remember"
                    name="remember"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    type="checkbox"
                    className="size-5 cursor-pointer appearance-none rounded border-[1.5px] border-[#3A4D39] checked:bg-[#3A4D39] focus-visible:ring-2 focus-visible:ring-[#3A4D39]/40 focus-visible:ring-offset-2"
                  />
                </span>
                Recordar mi correo
              </label>
              <a
                href="#recuperar"
                className="flex h-12 items-center self-end text-[13px] font-medium text-[#6B4E71] hover:underline md:self-auto"
              >
                ¿Olvidaste tu contraseña?
              </a>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="h-[52px] w-full rounded-full bg-[#E0A96D] text-[15px] font-bold text-[#1C201B] transition-colors hover:bg-[#d89d5c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3A4D39] focus-visible:ring-offset-2"
            >
              {busy ? "Verificando…" : "Iniciar Sesión"}
            </button>
          </div>
        </form>

        <p className="text-center text-xs text-[#61665D]">Demo local: demo@nura.com · demo123</p>
        <div className="flex flex-col items-center gap-4">
          <hr className="h-px w-full border-0 bg-[#DCDDD3]" />
          <p className="flex items-center gap-2 text-xs text-[#3A4D39]">
            <IconPlant2 size={16} stroke={1.5} aria-hidden />
            Tu bienestar, a tu ritmo.
          </p>
        </div>
      </section>

      <footer className="relative flex h-12 items-center justify-center gap-6 text-xs">
        <a href="#ayuda" className="flex h-12 items-center text-[#6B4E71] hover:underline">
          ¿Necesitas ayuda?
        </a>
        <span aria-hidden className="size-[3px] rounded-full bg-[#898E82]" />
        <a href="#privacidad" className="flex h-12 items-center text-[#61665D] hover:underline">
          Privacidad
        </a>
      </footer>
    </main>
  );
}
