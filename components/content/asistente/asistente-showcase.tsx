"use client"

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowUpRight,
  BadgeAlert,
  BadgeCheck,
  BarChart3,
  CalendarClock,
  ClipboardPen,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  ShieldCheck,
  SquareKanban,
  Target,
  UserSearch,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import { useAppReducedMotion } from "@/components/app-transition"
import { IconoRana } from "@/components/asistente/icono-rana"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Button } from "@/components/ui/button"
import { abrirAsistente } from "@/lib/changelog"
import { MOTION } from "@/lib/motion"
import { cn } from "@/lib/utils"

interface ModuloOrbita {
  id: string
  titulo: string
  detalle: string
  icon: LucideIcon
  svgPath: string
  tonoVar: string
  phi: number
  arc: number
  y: number
  h: number
}

const MODULOS: readonly ModuloOrbita[] = [
  {
    id: "capacitacion",
    titulo: "Capacitación",
    detalle: "Cumplimiento, grupos y DNC",
    icon: GraduationCap,
    svgPath: "M22 10v6M2 10l10-5 10 5-10 5z M6 12v5c3 3 9 3 12 0v-5",
    tonoVar: "var(--chart-1)",
    phi: -18,
    arc: 34,
    y: -36,
    h: 82,
  },
  {
    id: "plantilla",
    titulo: "Plantilla",
    detalle: "Expedientes, contratos e incidencias",
    icon: UsersRound,
    svgPath: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
    tonoVar: "var(--chart-2)",
    phi: 26,
    arc: 34,
    y: 52,
    h: 80,
  },
  {
    id: "desempeno",
    titulo: "Desempeño",
    detalle: "Evaluaciones, objetivos y ascensos",
    icon: Target,
    svgPath: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12 M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
    tonoVar: "var(--chart-3)",
    phi: 72,
    arc: 34,
    y: -14,
    h: 80,
  },
  {
    id: "seguridad",
    titulo: "Seguridad",
    detalle: "Safe Walk, PDF y lockers",
    icon: ShieldCheck,
    svgPath: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10 M9 12l2 2 4-4",
    tonoVar: "var(--chart-4)",
    phi: 118,
    arc: 34,
    y: 62,
    h: 78,
  },
  {
    id: "reclutamiento",
    titulo: "Reclutamiento",
    detalle: "Vacantes, candidatos y ausencias",
    icon: UserSearch,
    svgPath: "M10 15H6a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 17a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M21 21l-1.9-1.9",
    tonoVar: "var(--chart-5)",
    phi: 164,
    arc: 36,
    y: -26,
    h: 82,
  },
  {
    id: "kanban",
    titulo: "Kanban",
    detalle: "Recordatorios y pendientes",
    icon: SquareKanban,
    svgPath: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M8 7v7 M12 7v4 M16 7v9",
    tonoVar: "var(--chart-6)",
    phi: -152,
    arc: 32,
    y: 44,
    h: 78,
  },
  {
    id: "graficas",
    titulo: "Gráficas",
    detalle: "Comparativas en vivo al instante",
    icon: BarChart3,
    svgPath: "M3 3v18h18 M18 17V9 M13 17V5 M8 17v-3",
    tonoVar: "var(--chart-7)",
    phi: -108,
    arc: 34,
    y: -22,
    h: 80,
  },
  {
    id: "reportes",
    titulo: "Reportes",
    detalle: "PDF oficial y exportación Excel",
    icon: FileText,
    svgPath: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8",
    tonoVar: "var(--chart-8)",
    phi: -62,
    arc: 34,
    y: 58,
    h: 78,
  },
] as const

const BARRAS_EJEMPLO = [
  { area: "Calidad", valor: 94, tono: "bg-chart-1" },
  { area: "Almacén", valor: 86, tono: "bg-chart-2" },
  { area: "Producción", valor: 74, tono: "bg-chart-3" },
  { area: "Mantenimiento", valor: 89, tono: "bg-chart-4" },
] as const

const CONSULTAS_CIERRE = [
  { modulo: "Capacitación", texto: "¿Cómo va el cumplimiento de capacitación por departamento?" },
  { modulo: "Plantilla", texto: "¿Qué contratos a prueba están por vencer este mes?" },
  { modulo: "Seguridad", texto: "Dame el reporte PDF de Safe Walk de esta semana" },
  { modulo: "Reclutamiento", texto: "¿Qué vacantes faltan contra la plantilla autorizada?" },
] as const

const ORBIT_CSS = `
.vp-orbit-scene {
  perspective: 1800px;
  perspective-origin: 50% 56%;
}
.vp-orbit-world,
.vp-orbit-ringwrap,
.vp-orbit-tilt,
.vp-orbit-spin,
.vp-orbit-pnl {
  transform-style: preserve-3d;
}
.vp-orbit-track {
  position: absolute;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px var(--border);
  clip-path: inset(0 0 50% 0);
}
.vp-orbit-slice {
  position: absolute;
  overflow: hidden;
}
.vp-orbit-card {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: var(--radius-card);
  overflow: hidden;
  background: var(--card);
  box-shadow: inset 0 0 0 1px var(--border);
  transition: background-color .35s ease;
}
.vp-orbit-card-body {
  position: absolute;
  inset: 0;
  transition: opacity .35s ease;
}
.vp-orbit-pnl.is-back .vp-orbit-card-body {
  opacity: 0;
}
.vp-orbit-pnl.is-back .vp-orbit-card {
  background: var(--muted);
  box-shadow: inset 0 0 0 1px var(--border);
}
.vp-orbit-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  width: 30px;
  height: 30px;
  margin-top: -15px;
  border-radius: var(--radius-control);
  display: grid;
  place-items: center;
  color: var(--primary-foreground);
}
.vp-orbit-icon svg {
  width: 15px;
  height: 15px;
}
.vp-orbit-title {
  position: absolute;
  left: 54px;
  right: 12px;
  font-size: 15px;
  font-weight: 500;
  line-height: 20px;
  color: var(--foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.vp-orbit-sub {
  position: absolute;
  left: 54px;
  right: 12px;
  font-size: 13px;
  font-weight: 400;
  line-height: 18px;
  color: var(--muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@keyframes vp-pulse-line {
  0% { stroke-dashoffset: 32; opacity: 0; }
  12% { opacity: 1; }
  62% { opacity: 1; }
  78%, 100% { stroke-dashoffset: -320; opacity: 0; }
}
@keyframes vp-eq {
  0%, 100% { transform: scaleY(1); }
  50% { transform: scaleY(0.32); }
}
@keyframes vp-float-left {
  0%, 100% { transform: translateY(0) rotate(-3deg); }
  50% { transform: translateY(-4px) rotate(-3deg); }
}
@keyframes vp-float-right {
  0%, 100% { transform: translateY(0) rotate(3deg); }
  50% { transform: translateY(-4px) rotate(3deg); }
}
.vp-line-pulse {
  stroke-dasharray: 28 520;
  animation: vp-pulse-line 5.6s cubic-bezier(.37, 0, .63, 1) 1.2s infinite both;
}
.vp-line-pulse-r {
  animation-delay: 3.4s;
}
.vp-eq-bar {
  animation: vp-eq 1.4s cubic-bezier(.37, 0, .63, 1) infinite;
}
.vp-eq-bar-fast {
  animation: vp-eq 0.7s cubic-bezier(.37, 0, .63, 1) infinite;
}
.vp-float-l {
  animation: vp-float-left 7s cubic-bezier(.37, 0, .63, 1) infinite;
}
.vp-float-r {
  animation: vp-float-right 7.6s cubic-bezier(.37, 0, .63, 1) 0.6s infinite;
}
@media (prefers-reduced-motion: reduce) {
  .vp-line-pulse,
  .vp-eq-bar,
  .vp-eq-bar-fast,
  .vp-float-l,
  .vp-float-r {
    animation: none !important;
  }
}
`

function tarjetaCurvaHtml(modulo: ModuloOrbita, widthPx: number): string {
  const topTitle = Math.round(modulo.h / 2 - 19)
  const topSub = Math.round(modulo.h / 2 + 2)
  const iconSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${modulo.svgPath}" /></svg>`
  return (
    `<div class="vp-orbit-card" style="width:${widthPx.toFixed(1)}px;height:${modulo.h}px">` +
      `<div class="vp-orbit-card-body">` +
        `<span class="vp-orbit-icon" style="background:${modulo.tonoVar}">${iconSvg}</span>` +
        `<span class="vp-orbit-title" style="top:${topTitle}px">${modulo.titulo}</span>` +
        `<span class="vp-orbit-sub" style="top:${topSub}px">${modulo.detalle}</span>` +
      `</div>` +
    `</div>`
  )
}

/** Titular con reveal por palabra desde máscara inferior. */
function TitularReveal({ texto, reduced }: { texto: string; reduced: boolean }) {
  const palabras = texto.split(" ")
  const clase = "text-heading-lg text-foreground text-balance sm:text-heading-xl"
  if (reduced) return <h2 className={clase}>{texto}</h2>

  return (
    <h2 className={clase} aria-label={texto}>
      {palabras.map((palabra, i) => (
        <span key={`${palabra}-${i}`} aria-hidden="true" className="mr-1.5 inline-block overflow-hidden align-bottom">
          <motion.span
            className="inline-block"
            initial={{ y: "105%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            exit={{ y: "-80%", opacity: 0 }}
            transition={{ duration: MOTION.layout, delay: MOTION.menu + i * (MOTION.menu / 3), ease: MOTION.easeOut }}
          >
            {palabra}
          </motion.span>
        </span>
      ))}
    </h2>
  )
}

/** Marco hairline común para los mockups ilustrativos de la historia. */
function MarcoMockup({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-(--radius-card) border border-border bg-card p-4 shadow-(--floating-shadow) sm:p-5">
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-md border border-border bg-background text-primary-text">
            <IconoRana className="size-3.5" />
          </span>
          <span className="truncate text-label-sm text-foreground">{etiqueta}</span>
        </div>
        <span className="shrink-0 text-body-sm text-muted-foreground">Ejemplo ilustrativo</span>
      </div>
      {children}
    </div>
  )
}

function PreguntaMockup({ texto, reduced }: { texto: string; reduced: boolean }) {
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: MOTION.layout, delay: MOTION.base, ease: MOTION.easeOut }}
      className="ml-auto max-w-md rounded-md border border-border bg-muted px-3 py-2 text-body-sm text-foreground"
    >
      {texto}
    </motion.div>
  )
}

/** Anillo 3D con paralaje al puntero, frenado suave al hover y rana 3D reactiva al centro. */
function AnilloOrbita({
  reduced,
  frogState,
  onFrogHover,
  ringSeconds = 42,
}: {
  reduced: boolean
  frogState: FrogMascotState
  onFrogHover: (hovering: boolean) => void
  ringSeconds?: number
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const tiltRef = useRef<HTMLDivElement>(null)
  const spinRef = useRef<HTMLDivElement>(null)
  const leftCardRef = useRef<HTMLDivElement>(null)
  const rightCardRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef({ tx: 0, ty: 0, cx: 0, cy: 0, hover: false })
  const [radio, setRadio] = useState(310)

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const actualizar = () => {
      const ancho = el.clientWidth
      const next = Math.max(210, Math.min(340, Math.round(ancho * 0.31)))
      setRadio(prev => (Math.abs(prev - next) >= 6 ? next : prev))
    }
    actualizar()
    const ro = new ResizeObserver(actualizar)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const spin = spinRef.current
    const tilt = tiltRef.current
    if (!spin || !tilt) return
    const MAXSTEP = 3.6
    const baseSpeed = 360 / ringSeconds

    spin.innerHTML = ""
    spin.parentNode?.querySelector(".vp-orbit-track")?.remove()

    const track = document.createElement("div")
    track.className = "vp-orbit-track"
    const diam = 2 * (radio + 4)
    track.style.cssText = `width:${diam}px;height:${diam}px;left:${-(radio + 4)}px;top:${-(radio + 4)}px;transform:translateY(-44px) rotateX(90deg)`
    spin.parentNode?.insertBefore(track, spin)

    const paneles = MODULOS.map(modulo => {
      const n = Math.ceil(modulo.arc / MAXSTEP)
      const step = modulo.arc / n
      const rad = Math.PI / 180
      const widthPx = radio * modulo.arc * rad
      const slice = widthPx / n
      const chord = 2 * radio * Math.sin((step * rad) / 2) + 1.2
      const el = document.createElement("div")
      el.className = "vp-orbit-pnl absolute left-0 top-0"
      const cardHtml = tarjetaCurvaHtml(modulo, widthPx)

      let html = ""
      for (let i = 0; i < n; i++) {
        const angulo = modulo.phi - modulo.arc / 2 + step * (i + 0.5)
        const offsetX = -(i * slice) - (chord - slice) / 2
        const z = radio * Math.cos((step * rad) / 2)
        html +=
          `<div class="vp-orbit-slice" style="width:${chord.toFixed(2)}px;height:${modulo.h}px;left:${(-chord / 2).toFixed(2)}px;top:${modulo.y - modulo.h / 2}px;transform:rotateY(${angulo.toFixed(3)}deg) translateZ(${z.toFixed(2)}px)">` +
            `<div style="position:absolute;top:0;left:${offsetX.toFixed(2)}px">${cardHtml}</div>` +
          `</div>`
      }
      el.innerHTML = html
      spin.appendChild(el)
      return { el, phi: modulo.phi, back: null as boolean | null }
    })

    const colocar = (deg: number) => {
      spin.style.transform = `rotateY(${deg.toFixed(2)}deg)`
      for (const panel of paneles) {
        const atras = Math.cos(((panel.phi + deg) * Math.PI) / 180) < 0.05
        if (atras !== panel.back) {
          panel.back = atras
          panel.el.classList.toggle("is-back", atras)
        }
      }
    }

    tilt.style.transform = "rotateX(15deg) rotateZ(-2.5deg)"
    colocar(0)
    if (reduced) return () => { track.remove() }

    let raf = 0
    let angulo = 0
    let factor = 1
    let ultimo = performance.now()
    const ptr = pointerRef.current

    const frame = (ahora: number) => {
      const dt = Math.min(0.05, (ahora - ultimo) / 1000)
      ultimo = ahora
      const objetivoFactor = ptr.hover ? 0.28 : 1
      factor += (objetivoFactor - factor) * Math.min(1, dt * 5)
      angulo = (angulo + dt * baseSpeed * factor) % 360
      colocar(angulo)

      ptr.cx += (ptr.tx - ptr.cx) * Math.min(1, dt * 6)
      ptr.cy += (ptr.ty - ptr.cy) * Math.min(1, dt * 6)
      const rx = 15 - ptr.cy * 3.5
      const rz = -2.5 + ptr.cx * 1.8
      tilt.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`

      if (leftCardRef.current) {
        leftCardRef.current.style.translate = `${(ptr.cx * -10).toFixed(1)}px ${(ptr.cy * -7).toFixed(1)}px`
      }
      if (rightCardRef.current) {
        rightCardRef.current.style.translate = `${(ptr.cx * 10).toFixed(1)}px ${(ptr.cy * 7).toFixed(1)}px`
      }

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      track.remove()
    }
  }, [radio, reduced, ringSeconds])

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || !stageRef.current) return
    const rect = stageRef.current.getBoundingClientRect()
    pointerRef.current.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    pointerRef.current.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2
  }

  const activo = frogState === "thinking" || frogState === "working"
  const confirmado = frogState === "done"

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => { pointerRef.current.hover = true }}
      onPointerLeave={() => { pointerRef.current.hover = false; pointerRef.current.tx = 0; pointerRef.current.ty = 0 }}
      className="vp-orbit-scene relative mx-auto h-80 w-full max-w-5xl md:h-96"
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible xl:block"
        viewBox="0 0 1024 384"
        preserveAspectRatio="none"
      >
        <path d="M 188 128 C 206 184, 248 216, 336 226" fill="none" stroke="var(--border)" strokeWidth="1.2" />
        <path d="M 836 146 C 818 196, 774 222, 688 232" fill="none" stroke="var(--border)" strokeWidth="1.2" />
        {!reduced && (
          <>
            <path d="M 188 128 C 206 184, 248 216, 336 226" fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeLinecap="round" className="vp-line-pulse" />
            <path d="M 836 146 C 818 196, 774 222, 688 232" fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeLinecap="round" className="vp-line-pulse vp-line-pulse-r" />
          </>
        )}
      </svg>

      <motion.div
        ref={leftCardRef}
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0, x: -20, y: 12 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: MOTION.layout, delay: MOTION.base, ease: MOTION.easeOut }}
        className={cn(
          "pointer-events-none absolute left-2 top-2 z-10 hidden w-52 rounded-(--radius-card) border border-border bg-card p-4 shadow-(--floating-shadow) xl:block",
          !reduced && "vp-float-l",
        )}
      >
        <div className="mb-3 flex size-9 items-center justify-center gap-0.5 rounded-md border border-border bg-muted">
          {[5, 11, 16, 10, 6].map((h, i) => (
            <span
              key={i}
              className={cn("w-0.5 rounded-sm bg-primary", activo ? "vp-eq-bar-fast" : "vp-eq-bar")}
              style={{ height: `${h}px`, animationDelay: `${-0.15 * (i + 1)}s` } as CSSProperties}
            />
          ))}
        </div>
        <p className="text-label-sm text-foreground">Datos en vivo</p>
        <p className="mt-1 text-body-sm text-muted-foreground">Calcula indicadores reales en cada pregunta.</p>
      </motion.div>

      <motion.div
        ref={rightCardRef}
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0, x: 20, y: 12 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={{ duration: MOTION.layout, delay: MOTION.layout, ease: MOTION.easeOut }}
        className={cn(
          "pointer-events-none absolute right-2 top-8 z-10 hidden w-52 rounded-(--radius-card) border border-border bg-card p-4 shadow-(--floating-shadow) xl:block",
          !reduced && "vp-float-r",
        )}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="grid size-9 place-items-center rounded-md border border-border bg-muted text-success">
            <BadgeCheck className="size-4" aria-hidden="true" />
          </span>
          <span className={cn(
            "text-body-sm font-medium transition-colors duration-(--motion-fast-duration)",
            confirmado ? "text-success" : "text-muted-foreground",
          )}>
            {confirmado ? "Listo" : "Revisión"}
          </span>
        </div>
        <p className="text-label-sm text-foreground">Confirmación previa</p>
        <p className="mt-1 text-body-sm text-muted-foreground">Propone registros y nada se guarda sin tu visto bueno.</p>
      </motion.div>

      <div className="vp-orbit-world absolute inset-0">
        <div className="absolute left-1/2 top-1/2" style={{ transform: "translate3d(-50%, -50%, 0px)" }}>
          <motion.button
            type="button"
            aria-label="Abrir asistente ViñoPlastic"
            onClick={() => abrirAsistente()}
            onMouseEnter={() => onFrogHover(true)}
            onMouseLeave={() => onFrogHover(false)}
            onFocus={() => onFrogHover(true)}
            onBlur={() => onFrogHover(false)}
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            whileHover={reduced ? undefined : { scale: 1.03 }}
            whileTap={reduced ? undefined : { scale: 0.98 }}
            transition={{ duration: MOTION.layout, ease: MOTION.easeOut }}
            className="grid size-36 place-items-center rounded-(--radius-card)"
          >
            <FrogMascotLazy state={frogState} tamano="grande" showTag={false} followPointer={!reduced} />
          </motion.button>
        </div>

        <div className="vp-orbit-ringwrap pointer-events-none absolute left-1/2 top-1/2 h-0 w-0" aria-hidden="true">
          <div ref={tiltRef} className="vp-orbit-tilt absolute left-0 top-0">
            <div ref={spinRef} className="vp-orbit-spin absolute left-0 top-0" />
          </div>
        </div>
      </div>
    </div>
  )
}

/** Layout editorial de 2 columnas para los capítulos intermedios de la historia. */
function CapituloHistoria({
  capitulo,
  titulo,
  descripcion,
  capacidades,
  reduced,
  visual,
}: {
  capitulo: string
  titulo: string
  descripcion: string
  capacidades: readonly string[]
  reduced: boolean
  visual: ReactNode
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
      <div className="space-y-5 lg:col-span-6">
        <motion.p
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
          className="text-label-sm uppercase text-primary-text"
        >
          {capitulo}
        </motion.p>

        <TitularReveal texto={titulo} reduced={reduced} />

        <motion.p
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION.layout, delay: MOTION.layout, ease: MOTION.easeOut }}
          className="text-body-lg text-muted-foreground"
        >
          {descripcion}
        </motion.p>

        <ul className="space-y-2.5 pt-1">
          {capacidades.map((cap, idx) => (
            <motion.li
              key={cap}
              initial={reduced ? false : { opacity: 0, clipPath: "inset(0 100% 0 0)" }}
              animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }}
              transition={{ duration: MOTION.layout, delay: MOTION.base + MOTION.fast + idx * (MOTION.fast / 2), ease: MOTION.easeOut }}
              className="flex items-center gap-2.5 text-body-md text-foreground"
            >
              <BadgeCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
              <span>{cap}</span>
            </motion.li>
          ))}
        </ul>
      </div>

      <motion.div
        initial={reduced ? false : { opacity: 0, clipPath: "inset(0 100% 0 0)" }}
        animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }}
        exit={reduced ? undefined : { opacity: 0, x: -16 }}
        transition={{ duration: MOTION.layout + MOTION.fast, delay: MOTION.fast, ease: MOTION.easeOut }}
        className="min-w-0 lg:col-span-6"
      >
        {visual}
      </motion.div>
    </div>
  )
}

/** Acto 1: Hero con órbita 3D y rana reactiva con coreografía propia en cada vuelta. */
function ActoHero({ reduced }: { reduced: boolean }) {
  const [cicloRana, setCicloRana] = useState<FrogMascotState>("idle")
  const [hoverRana, setHoverRana] = useState(false)

  useEffect(() => {
    if (reduced) return
    const t1 = window.setTimeout(() => setCicloRana("thinking"), 1200)
    const t2 = window.setTimeout(() => setCicloRana("working"), 3600)
    const t3 = window.setTimeout(() => setCicloRana("done"), 6200)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
    }
  }, [reduced])

  const frogState: FrogMascotState = reduced ? "idle" : hoverRana ? "done" : cicloRana

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 text-center">
        <p className="text-eyebrow uppercase text-primary-text">Asistente ViñoPlastic</p>
        <TitularReveal texto="Todo el sistema en una sola conversación." reduced={reduced} />
        <p className="text-body-md text-muted-foreground sm:text-body-lg">
          Consulta datos en vivo de toda la planta, genera gráficas y reportes oficiales, y prepara registros sin saltar entre pantallas.
        </p>
        <div className="pt-2">
          <Button
            type="button"
            onClick={() => abrirAsistente()}
            onMouseEnter={() => setHoverRana(true)}
            onMouseLeave={() => setHoverRana(false)}
            onFocus={() => setHoverRana(true)}
            onBlur={() => setHoverRana(false)}
          >
            <IconoRana className="size-4" />
            Abrir asistente
          </Button>
        </div>
      </div>

      <div className="hidden w-full md:block">
        <AnilloOrbita reduced={reduced} frogState={frogState} onFrogHover={setHoverRana} />
      </div>

      <div className="w-full space-y-4 pt-2 md:hidden">
        <div className="flex justify-center">
          <button
            type="button"
            aria-label="Abrir asistente ViñoPlastic"
            onClick={() => abrirAsistente()}
            className="grid size-24 place-items-center rounded-(--radius-card)"
          >
            <FrogMascotLazy state={frogState} tamano="mediana" showTag={false} followPointer={false} />
          </button>
        </div>

        <ul aria-label="Módulos del asistente" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MODULOS.map(modulo => (
            <li key={modulo.id} className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-md text-primary-foreground"
                style={{ background: modulo.tonoVar }}
              >
                <modulo.icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-label-sm text-foreground">{modulo.titulo}</p>
                <p className="truncate text-body-sm text-muted-foreground">{modulo.detalle}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Acto 2: Consultas en vivo, gráficas y exportación. */
function ActoGraficas({ reduced }: { reduced: boolean }) {
  return (
    <CapituloHistoria
      capitulo="Consultas y gráficas"
      titulo="Pregunta en español. Recibe gráficas listas."
      descripcion="Calcula indicadores en vivo por departamento, puesto o periodo, dibuja comparativas claras y prepara archivos listos para descargar."
      capacidades={[
        "Gráficas comparativas directo en la conversación",
        "Exportación a Excel y reportes oficiales en PDF",
        "Enlaces directos al módulo exacto para seguir trabajando",
      ]}
      reduced={reduced}
      visual={
        <MarcoMockup etiqueta="Cumplimiento y gráficas">
          <PreguntaMockup texto="¿Cómo va la capacitación por departamento?" reduced={reduced} />
          <div className="space-y-2.5 rounded-md border border-border bg-background p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-eyebrow uppercase text-muted-foreground">Cumplimiento por área</span>
              <span className="text-body-sm tabular-nums text-muted-foreground">Meta 90%</span>
            </div>
            <ul className="space-y-2.5">
              {BARRAS_EJEMPLO.map((fila, idx) => (
                <li key={fila.area} className="space-y-1">
                  <div className="flex items-center justify-between text-body-sm">
                    <span className="text-foreground">{fila.area}</span>
                    <span className="tabular-nums text-muted-foreground">{fila.valor}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-sm bg-muted">
                    <motion.div
                      className={cn("h-full origin-left rounded-sm", fila.tono)}
                      initial={reduced ? { scaleX: fila.valor / 100 } : { scaleX: 0 }}
                      animate={{ scaleX: fila.valor / 100 }}
                      transition={{ duration: MOTION.layout * 2, delay: MOTION.layout + idx * MOTION.menu, ease: MOTION.easeOut }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-body-sm text-foreground">
              <FileSpreadsheet className="size-3.5 text-primary-text" aria-hidden="true" />
              Exportar Excel
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-body-sm text-foreground">
              <ArrowUpRight className="size-3.5 text-primary-text" aria-hidden="true" />
              Abrir Cumplimiento
            </span>
          </div>
        </MarcoMockup>
      }
    />
  )
}

/** Acto 3: Transacciones seguras con confirmación previa. */
function ActoTransacciones({ reduced }: { reduced: boolean }) {
  const [confirmado, setConfirmado] = useState(reduced)

  useEffect(() => {
    if (reduced) return
    const timer = window.setTimeout(() => setConfirmado(true), 2400)
    return () => window.clearTimeout(timer)
  }, [reduced])

  return (
    <CapituloHistoria
      capitulo="Propone y tú confirmas"
      titulo="Registra sin saltar entre pantallas."
      descripcion="Pídele capturar incidencias, crear recordatorios en Kanban, dar de alta candidatos, gestionar ausencias o asignar lockers. Nada se guarda sin tu confirmación."
      capacidades={[
        "Retardos, omisiones de marcaje e incumplimientos",
        "Recordatorios en Kanban para ti o tu equipo",
        "Candidatos, etapas, ausencias y lockers con revisión",
      ]}
      reduced={reduced}
      visual={
        <MarcoMockup etiqueta="Registro con confirmación">
          <PreguntaMockup texto="Registra un retardo de 15 min al empleado 4172" reduced={reduced} />
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: MOTION.layout, delay: MOTION.layout + MOTION.fast, ease: MOTION.easeOut }}
            className="rounded-md border border-border bg-background p-3.5"
          >
            <div className="flex items-start gap-2.5">
              <ClipboardPen className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-label-sm text-foreground">Registrar retardo</p>
                <p className="text-body-sm tabular-nums text-muted-foreground">Empleado #4172 · Hoy · 15 minutos</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
              <span className="text-body-sm text-muted-foreground">Revisa antes de guardar</span>
              <AnimatePresence mode="wait" initial={false}>
                {confirmado ? (
                  <motion.span
                    key="guardado"
                    initial={reduced ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
                    className="inline-flex items-center gap-1.5 text-body-sm font-medium text-success"
                  >
                    <BadgeCheck className="size-4" aria-hidden="true" />
                    Guardado
                  </motion.span>
                ) : (
                  <motion.span
                    key="confirmar"
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
                    className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-body-sm font-medium text-primary-foreground"
                  >
                    Confirmar
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          <div className="flex flex-wrap gap-2">
            {["Incidencias", "Kanban", "Candidatos", "Ausencias", "Lockers"].map(etiqueta => (
              <span key={etiqueta} className="rounded-md border border-border bg-background px-2.5 py-1 text-body-sm text-muted-foreground">
                {etiqueta}
              </span>
            ))}
          </div>
        </MarcoMockup>
      }
    />
  )
}

/** Acto 4: Capacitación, DNC, Desempeño y Promociones. */
function ActoFormacionDesempeno({ reduced }: { reduced: boolean }) {
  return (
    <CapituloHistoria
      capitulo="Capacitación y Desempeño"
      titulo="Planea cursos, sigue evaluaciones y ascensos."
      descripcion="Arma grupos por turno para cursos pendientes, compara DNC contra Plan Anual y vigila evaluaciones 30, 60 y 80 días, objetivos SMART y elegibles a promoción."
      capacidades={[
        "Armado de grupos por turno y avisos a jefes",
        "Seguimiento a evaluaciones semestrales y nuevo ingreso",
        "Objetivos SMART por puesto y candidatos a ascenso",
      ]}
      reduced={reduced}
      visual={
        <MarcoMockup etiqueta="Formación y evaluaciones">
          <PreguntaMockup texto="Arma grupos de LOTO y revisa evaluaciones por vencer" reduced={reduced} />
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-background">
            {[
              { titulo: "Grupos LOTO por turno", detalle: "1er, 2do y 3er turno listos para programar", tono: "text-primary-text", Icono: GraduationCap },
              { titulo: "Evaluación 60 días", detalle: "Hitos de nuevo ingreso próximos a vencer", tono: "text-warning-deep", Icono: BadgeAlert },
              { titulo: "Elegibles a promoción", detalle: "Cumplen antigüedad, cursos y evaluación", tono: "text-success", Icono: BadgeCheck },
            ].map((item, idx) => (
              <motion.li
                key={item.titulo}
                initial={reduced ? false : { opacity: 0, clipPath: "inset(0 100% 0 0)" }}
                animate={{ opacity: 1, clipPath: "inset(0 0% 0 0)" }}
                transition={{ duration: MOTION.layout, delay: MOTION.base * 2 + idx * MOTION.menu, ease: MOTION.easeOut }}
                className="flex items-start gap-2.5 px-3 py-2.5"
              >
                <item.Icono className={cn("mt-0.5 size-4 shrink-0", item.tono)} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label-sm text-foreground">{item.titulo}</p>
                  <p className="truncate text-body-sm text-muted-foreground">{item.detalle}</p>
                </div>
              </motion.li>
            ))}
          </ul>
        </MarcoMockup>
      }
    />
  )
}

/** Acto 5: Seguridad e Higiene (EHS) y Reclutamiento. */
function ActoSeguridadReclutamiento({ reduced }: { reduced: boolean }) {
  return (
    <CapituloHistoria
      capitulo="Seguridad y Reclutamiento"
      titulo="Safe Walk, reportes PDF y cobertura de plantilla."
      descripcion="Detecta hallazgos vencidos o sin evidencia, descarga el reporte semanal con fotos y controla vacantes de plantilla autorizada, respaldo, candidatos y rutas."
      capacidades={[
        "Hallazgos Safe Walk, tendencias, lockers y uniformes",
        "Vacantes reales contra plantilla autorizada y respaldo",
        "Candidatos, ausentismo, rotación y rutas de ingreso",
      ]}
      reduced={reduced}
      visual={
        <MarcoMockup etiqueta="EHS y Reclutamiento">
          <PreguntaMockup texto="Dame el PDF de Safe Walk y las vacantes abiertas" reduced={reduced} />
          <div className="grid gap-2.5">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION.layout, delay: MOTION.base * 2, ease: MOTION.easeOut }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background p-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <BadgeAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-label-sm text-foreground">Safe Walk semanal</p>
                  <p className="truncate text-body-sm text-muted-foreground">Hallazgos vencidos y reporte con fotos</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-body-sm font-medium text-foreground">
                <Download className="size-3.5 text-primary-text" aria-hidden="true" />
                PDF
              </span>
            </motion.div>

            <motion.div
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION.layout, delay: MOTION.layout * 2, ease: MOTION.easeOut }}
              className="flex items-center justify-between gap-2 rounded-md border border-border bg-background p-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <CalendarClock className="size-4 shrink-0 text-primary-text" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-label-sm text-foreground">Cobertura y vacantes</p>
                  <p className="truncate text-body-sm text-muted-foreground">Autorizados + respaldo, candidatos y rutas</p>
                </div>
              </div>
              <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
            </motion.div>
          </div>
        </MarcoMockup>
      }
    />
  )
}

/** Acto 6: Cierre accionable con rana 3D y 4 consultas reales en 1 clic. */
function ActoCierre({ reduced }: { reduced: boolean }) {
  const [hoverCierre, setHoverCierre] = useState(false)

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 text-center">
      <motion.button
        type="button"
        aria-label="Abrir asistente ViñoPlastic"
        onClick={() => abrirAsistente()}
        onMouseEnter={() => setHoverCierre(true)}
        onMouseLeave={() => setHoverCierre(false)}
        whileHover={reduced ? undefined : { scale: 1.03 }}
        whileTap={reduced ? undefined : { scale: 0.98 }}
        transition={{ duration: MOTION.base, ease: MOTION.easeOut }}
        className="grid size-32 place-items-center rounded-(--radius-card)"
      >
        <FrogMascotLazy state={hoverCierre ? "done" : "idle"} tamano="grande" showTag={false} followPointer={!reduced} />
      </motion.button>

      <div className="space-y-2">
        <p className="text-label-sm uppercase text-primary-text">Empieza ahora</p>
        <TitularReveal texto="Pruébalo con tus datos reales hoy." reduced={reduced} />
        <p className="text-body-lg text-muted-foreground">
          Elige una consulta para abrir el asistente directo en ese tema o pregúntale lo que necesites.
        </p>
      </div>

      <div className="grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
        {CONSULTAS_CIERRE.map(item => (
          <button
            key={item.texto}
            type="button"
            onClick={() => abrirAsistente(item.texto)}
            onMouseEnter={() => setHoverCierre(true)}
            onMouseLeave={() => setHoverCierre(false)}
            className="group flex min-h-(--control-height) items-start justify-between gap-3 rounded-(--radius-card) border border-border bg-card p-3.5 text-left shadow-(--floating-shadow) transition-colors hover:bg-muted"
          >
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="block text-eyebrow uppercase text-primary-text">{item.modulo}</span>
              <span className="block text-body-md text-foreground underline-offset-4 group-hover:underline">
                “{item.texto}”
              </span>
            </span>
            <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-fast-duration) group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary-text" aria-hidden="true" />
          </button>
        ))}
      </div>

      <Button type="button" onClick={() => abrirAsistente()}>
        <IconoRana className="size-4" />
        Abrir asistente
      </Button>
    </div>
  )
}

interface ActoDef {
  id: string
  duracionMs: number
}

const ACTOS: readonly ActoDef[] = [
  { id: "hero", duracionMs: 9500 },
  { id: "graficas", duracionMs: 7000 },
  { id: "transacciones", duracionMs: 7500 },
  { id: "formacion", duracionMs: 7500 },
  { id: "seguridad", duracionMs: 7500 },
  { id: "cierre", duracionMs: 8500 },
]

/**
 * Historia automática en una sola pantalla a todo el ancho de main: abre con la órbita 3D y la
 * rana reactiva y recorre en bucle las capacidades reales del asistente sin pestañas ni pausa.
 * Con movimiento reducido despliega los 6 actos en lectura continua estática.
 */
export function AsistenteShowcase() {
  const reduced = useAppReducedMotion()
  const [actoIdx, setActoIdx] = useState(0)

  // Avance automático continuo entre los 6 actos.
  useEffect(() => {
    if (reduced) return
    const timer = window.setTimeout(() => {
      setActoIdx(actual => (actual + 1) % ACTOS.length)
    }, ACTOS[actoIdx].duracionMs)
    return () => window.clearTimeout(timer)
  }, [actoIdx, reduced])

  const renderActo = (id: string) => {
    switch (id) {
      case "hero":
        return <ActoHero reduced={reduced} />
      case "graficas":
        return <ActoGraficas reduced={reduced} />
      case "transacciones":
        return <ActoTransacciones reduced={reduced} />
      case "formacion":
        return <ActoFormacionDesempeno reduced={reduced} />
      case "seguridad":
        return <ActoSeguridadReclutamiento reduced={reduced} />
      default:
        return <ActoCierre reduced={reduced} />
    }
  }

  if (reduced) {
    return (
      <section aria-label="Capacidades del asistente" className="space-y-12 py-6">
        <style>{ORBIT_CSS}</style>
        {ACTOS.map(acto => (
          <div key={acto.id}>{renderActo(acto.id)}</div>
        ))}
      </section>
    )
  }

  const actoActual = ACTOS[actoIdx]

  return (
    <section aria-label="Historia del asistente" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <style>{ORBIT_CSS}</style>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-y-auto py-4 sm:py-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={actoActual.id}
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: MOTION.layout * 1.5, ease: MOTION.easeOut }}
            className="flex w-full items-center justify-center"
          >
            {renderActo(actoActual.id)}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
