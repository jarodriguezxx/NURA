# Design System & Guía de Especificaciones UX/UI — Nura

Este documento define los estándares visuales, de interacción y de experiencia de usuario (UX/UI) que deben seguir obligatoriamente todas las interfaces y componentes desarrollados en el proyecto. Su objetivo es garantizar la coherencia visual, la accesibilidad y materializar la filosofía de **espacio seguro y libre de juicios**.

---

## 1. Filosofía de Diseño y Cimientos (Foundations)
Inspirado en los cimientos de Material 3 (`m3.material.io`), Nura está diseñado como un entorno cálido, empático y enfocado en la salud mental y la nutrición no pesocentrista.

- **Espacio Seguro:** Interfaces orgánicas y amables que reducen la ansiedad del usuario. Se evitan contrastes agresivos, patrones restrictivos o elementos visuales culpabilizadores.
- **Salud No Pesocentrista:** Toda la redacción (*microcopias*) y la jerarquía visual priorizan el bienestar integral, la autoreflexión y la salud emocional sobre métricas estrictas de peso.
- **Formas (Shapes):** Radios de borde generosos y redondeados (`rounded-xl` / `rounded-2xl`) para transmitir amabilidad y cercanía.
- **Elevación y Superficies:** Transiciones sutiles, sombras suaves y tarjetas limpias sobre fondos neutros minimalistas.

---

## 2. Regla de Proporción de Color (70 - 20 - 10)
Para mantener el equilibrio visual armónico en todas las vistas, se aplica la siguiente distribución:

- **70% — Color Dominante (Fondos y Superficies):**
  - **Fondo General:** Crema claro y cálido (`#FCFAF2`). Transmite calidez cercana, amplitud y claridad.
  - **Superficies y Tarjetas:** Blanco puro (`#FFFFFF`). Los paneles largos sobre el fondo pueden usar el tono de apoyo (`#EEE9E8`).
- **20% — Color Estructural (Textos y Contenedores):**
  - **Texto Principal:** Gris ciruela (`#40373C`); datos y descripciones de apoyo en `#766C72`.
  - **Acento estructural:** Verde oliva vivo (`#617223`), reservado para eyebrows, etiquetas e íconos informativos.
  - **Bordes:** neutros suaves (`#ECE4E7` para tarjetas/paneles, `#D6CDD3` para campos de entrada).
- **10% — Color de Acento y CTA (Acciones y Destacados):**
  - **Tono Principal:** Ciruela intenso (`#581E4B`), *hover* `#71305F` y variante suave `#7A426E` para énfasis tipográfico (`<em>`).
  - **Uso:** Reservado estrictamente para guiar la atención del usuario hacia elementos interactivos clave (botones de acción, estados activos y confirmaciones).
  - **Feedback:** error en `#A02C41` sobre `#F9EDF1`; éxito en `#3E623A` sobre `#EEF3E9`.

---

## 3. Design Tokens (Paleta Oficial)

| Token / Categoría | Valor Hex | Aplicación |
| :--- | :--- | :--- |
| **Primary / CTA** | `#581E4B` (clase `bg-[#581E4B]` / `--*-plum`) | Botones principales, llamados a la acción y estados activos. |
| **Primary Hover** | `#71305F` | Estado *hover* de elementos primarios. |
| **Énfasis tipográfico** | `#7A426E` | `<em>` de titulares serif (sin cursiva). |
| **Secondary / Eyebrow** | `#617223` | Eyebrows, etiquetas, badges e íconos informativos (Verde oliva). |
| **Background** | `#FCFAF2` | Fondo general de la aplicación (Crema claro). |
| **Surface** | `#FFFFFF` (apoyo `#EEE9E8`) | Tarjetas (*cards*), contenedores y paneles decorativos. |
| **Text Primary** | `#40373C` | Títulos (cuando no son serif ciruela) y cuerpo principal. |
| **Text Secondary** | `#766C72` | Descripciones, tooltips y datos de apoyo. |
| **Border** | `#ECE4E7` / `#D6CDD3` | Bordes de tarjetas / campos de entrada. |
| **Error** | `#A02C41` (fondo `#F9EDF1`) | Validaciones y alertas de credenciales. |
| **Success** | `#3E623A` (fondo `#EEF3E9`) | Confirmaciones y feedback positivo. |

---

## 4. Tipografía y Jerarquía
- **Titulares (Display):** Serif clásica (Georgia) para `h1`/`h2` de alta jerarquía, con peso `500/600`, *tracking* levemente negativo (`-.035em`) y énfasis en `<em>` siempre en ciruela suave `#7A426E` sin cursiva. Mantener textos directos y humanos.
- **UI y Body:** *Sans-serif* de alta legibilidad (Inter Variable) para cuerpo, campos, botones y etiquetas (labels de `12px`/`600` en formularios).
- **Eyebrows:** versión en mayúsculas de etiqueta corta (`10-12px`, `600`) con espaciado de un carácter (`letter-spacing: .11em`) en verde oliva `#617223`.
- **Cuerpo de Texto (Body):** Entre `13px` y `18px` con interlineado holgado (`1.6–1.8`) para facilitar la lectura en reflexiones y diarios de bienestar.

---

## 5. Especificaciones de Componentes (UI Components)

### Botones Principales (CTAs)
- **Estilos:** Fondo `#581E4B`, texto blanco, esquinas redondeadas (`border-radius: 16px`, `rounded-2xl`).
- **Dimensiones:** Altura mínima de `50px` con icono de acción opcional (`IconArrowRight`) junto al texto.
- **Estados:** Obligatorio incluir `hover` (`#71305F`), `disabled` (opacidad reducida + cursor de espera) y `focus-visible` con anillo de enfoque accesible alrededor global (`outline: 3px solid #581E4B`).

### Inputs y Formularios
- **Estilos:** Fondo blanco cálido `#FFFEFD`, altura mínima `48px`, borde `1px #D6CDD3`, radio `12px`.
- **Estados:** Enfoque cambia borde a ciruela suave (`#7A426E`) con halo claro (`#EEE3EB`); error marca el borde en `#A02C41` y agrega el banner de alerta del formulario.
- **Acceso y Usabilidad:** Icono de apoyo a la izquierda, toggle de contraseña con `aria-pressed`, `aria-invalid` + `aria-describedby` en error y foco interactivo sin outline del input (queda cubierto por el halo del contenedor).

### Feedback (alertas dentro de formularios)
- **Banner de alerta:** radio `12px`, ícono a la izquierda, título en `600` + descripción: error (`#F9EDF1`/`#A02C41`) o confirmación (`#EEF3E9`/`#3E623A`).

### Tarjetas y Contenedores (Cards)
- **Estilos:** Fondo `#FFFFFF` con borde `#ECE4E7` (sin sombras agresivas).
- **Radios:** tarjetas de formulario `30px`, tarjetas de contenido/beneficio `26px`, paneles grandes `32-50px`, pills y badges `full`.
- **Eyebrow interno:** cada tarjeta abre con eyebrow oliva en mayúsculas (`10px`, `.12em`) sobre el titular serif.

---

## 6. Leyes Cognitivas y de UX Aplicadas

1. **Umbral de Doherty:** Mantener respuestas de la interfaz y transiciones fluidas por debajo de 400ms para asegurar el flujo cognitivo.
2. **Aesthetic-Usability Effect:** Mantener la limpieza visual y el cuidado estético para aumentar la confianza y la percepción de facilidad de uso.
3. **Ley de Hick & Ley de Miller:** Evitar la saturación visual. Dividir procesos complejos en pasos (Wizards) y agrupar elementos en bloques de máximo 5 a 7 opciones.
4. **Ley de Fitts:** Garantizar áreas de toque e interacción amplias (mínimo `48px` / `h-12`) para entornos móviles y de escritorio.
5. **Efecto Von Restorff:** Destacar únicamente la acción principal de la pantalla mediante el color de acento morado ciruela.
6. **Peak-End Rule:** Cuidar los cierres de interacción (pantallas de éxito, mensajes de agradecimiento al completar un diario) para dejar una impresión empática y positiva.
7. **Ley de Tesler:** Reducir la complejidad percibida absorbiendo la lógica en el backend y presentando interfaces limpias al usuario.
8. **Ley de Prägnanz:** Usar estructuras geométricas ordenadas y alineadas para facilitar la interpretación visual.
9. **Principio de Pareto:** Priorizar la excelencia en el diseño del 20% de las pantallas que representan el 80% del uso principal (ej. Dashboard, Diario, Perfil).
10. **Ley de Jakob:** Seguir patrones de navegación familiares (encabezados claros, menús inferiores/laterales estándar).
11. **Efecto de Posición Serial:** Ubicar la información y los botones de acción clave al inicio y al final de los contenedores o listas.
12. **Efecto Zeigarnik:** Emplear barras de progreso discretas en formularios extensos para motivar el cumplimiento de los pasos de bienestar.