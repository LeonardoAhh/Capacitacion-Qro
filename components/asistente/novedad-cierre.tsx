"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { Badge } from "@/components/ui/badge"
import { MOTION, SPRINGS } from "@/lib/motion"
import { cn } from "@/lib/utils"

const TOTAL_DAYS = 548
const TICKS = 32
const COUNT_DURATION_MS = 1850

// Segundos después de llegar a 548: golpe del número, insignia, subrayados y al final la firma.
const T = { badge: 0.15, words: 0.55, wordStep: 0.18, firma: 1.15, linea: 1.75 } as const

// Confeti en abanico hacia arriba que luego cae; dos colores para no salirse de la paleta.
const BURST_PARTICLES = Array.from({ length: 18 }, (_, idx) => {
  const angle = (-160 + (140 / 17) * idx) * (Math.PI / 180)
  const dist = idx % 2 === 0 ? 62 : 42
  return {
    dx: Math.round(Math.cos(angle) * dist),
    dy: Math.round(Math.sin(angle) * dist),
    rot: idx % 2 === 0 ? 160 : -140,
    color: idx % 3 === 0 ? "bg-success" : "bg-primary",
  }
})

const HIGHLIGHT_WORDS = [
  { text: "pasión", after: ", ", underline: true, order: 0 },
  { text: "dedicación", after: " ", underline: true, order: 1 },
  { text: "y", after: " ", underline: false, order: 0 },
  { text: "cariño", after: ".", underline: true, order: 2 },
] as const

/** Dígito tipo marcador mecánico: el nuevo entra desde abajo y empuja al anterior. */
function RollingDigit({ digit, reduced }: { digit: string; reduced: boolean }) {
  return (
    <span className="relative inline-block overflow-hidden">
      <span className="invisible">0</span>
      <AnimatePresence initial={false}>
        <motion.span
          key={digit}
          initial={reduced ? false : { y: "100%" }}
          animate={{ y: "0%" }}
          exit={reduced ? undefined : { y: "-100%" }}
          transition={{ duration: MOTION.menu, ease: MOTION.easeOut }}
          className="absolute inset-0 text-center"
        >
          {digit}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Novedad del 10 de diciembre: cierre cinético del sistema (548 días). */
export function NovedadCierre() {
  const reduced = useAppReducedMotion()
  const [conteo, setDays] = useState(1)
  const [terminado, setFinished] = useState(false)
  // Con movimiento reducido no hay conteo: se muestra ya cerrado.
  const days = reduced ? TOTAL_DAYS : conteo
  const finished = reduced || terminado
  const delay = (s: number) => (reduced ? 0 : s)

  useEffect(() => {
    if (reduced) return
    let raf = 0
    const start = performance.now()

    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / COUNT_DURATION_MS)
      // Frena suave en los últimos días para que el cierre en 548 tenga peso.
      const eased = 1 - Math.pow(1 - elapsed, 3.4)
      const current = Math.max(1, Math.round(1 + eased * (TOTAL_DAYS - 1)))
      setDays(current)
      if (elapsed < 1) {
        raf = window.requestAnimationFrame(step)
      } else {
        setDays(TOTAL_DAYS)
        setFinished(true)
      }
    }

    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [reduced])

  const progress = days / TOTAL_DAYS
  const litTicks = Math.round(progress * TICKS)
  const celebrate = finished && !reduced

  return (
    <div className="flex h-full flex-col justify-between gap-3.5 px-(--card-padding) py-4 sm:py-6">
      {/* Cabecera cinética: contador día a día + barra de hitos */}
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background px-3.5 py-2.5">
        <motion.div
          initial={false}
          animate={celebrate ? { y: [0, -10, 0], scale: [1, 1.06, 1] } : { y: 0, scale: 1 }}
          transition={{ duration: MOTION.lento, ease: MOTION.easeOut }}
          className="shrink-0"
        >
          <FrogMascotLazy
            state={finished ? "done" : "working"}
            tamano="chica"
            showTag={false}
            followPointer
          />
        </motion.div>

        <div className="flex items-baseline gap-1.5">
          <motion.span
            initial={false}
            animate={celebrate ? { scale: [1, 1.18, 1] } : { scale: 1 }}
            transition={{ duration: MOTION.lento, ease: MOTION.easeOut }}
            className="inline-flex origin-bottom text-heading-lg text-primary-text"
          >
            <span className="sr-only">{days}</span>
            <span aria-hidden="true" className="inline-flex">
              {String(days)
                .padStart(3, "0")
                .split("")
                .map((digit, idx) => (
                  <RollingDigit key={idx} digit={digit} reduced={reduced} />
                ))}
            </span>
          </motion.span>
          <span className="text-label-sm text-foreground">días</span>
        </div>

        {/* Carril de 32 pulsos: cada uno brinca al encenderse y al cerrar los recorre una ola */}
        <div
          aria-hidden="true"
          className="hidden min-w-0 flex-1 items-center gap-1 px-2 md:flex"
        >
          {Array.from({ length: TICKS }, (_, idx) => {
            const active = idx < litTicks
            return (
              <motion.span
                key={idx}
                initial={false}
                animate={{
                  scaleY: reduced ? 1 : celebrate ? [1, 1.9, 1] : active ? [1, 1.5, 1] : 1,
                }}
                transition={{ duration: MOTION.layout, ease: MOTION.easeOut, delay: celebrate ? idx * 0.018 : 0 }}
                className={cn(
                  "h-2.5 flex-1 rounded-sm transition-colors duration-(--motion-fast-duration)",
                  active ? "bg-primary" : "bg-secondary",
                )}
              />
            )
          })}
        </div>

        <div className="relative ml-auto flex items-center">
          <AnimatePresence mode="wait">
            {finished ? (
              <motion.div
                key="done-badge"
                initial={reduced ? false : { scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ ...SPRINGS.chip, delay: delay(T.badge) }}
                className="relative"
              >
                <Badge variant="success" size="sm">Versión final</Badge>
                {!reduced &&
                  BURST_PARTICLES.map((p, idx) => (
                    <motion.span
                      key={idx}
                      aria-hidden="true"
                      initial={{ x: 0, y: 0, rotate: 0, opacity: 0 }}
                      animate={{
                        x: [0, p.dx, p.dx * 1.15],
                        y: [0, p.dy, p.dy + 38],
                        rotate: [0, p.rot],
                        opacity: [1, 1, 0],
                      }}
                      transition={{
                        duration: MOTION.conteo,
                        delay: T.badge,
                        times: [0, 0.45, 1],
                        ease: ["easeOut", "easeIn"],
                      }}
                      className={cn(
                        "pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-none",
                        p.color,
                      )}
                    />
                  ))}
              </motion.div>
            ) : (
              <motion.span
                key="counting-label"
                initial={false}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: MOTION.fast }}
                className="text-body-sm text-muted-foreground"
              >
                Día {days} de {TOTAL_DAYS}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* En celular el carril no cabe: barra delgada con el mismo avance */}
        <div aria-hidden="true" className="h-1 basis-full overflow-hidden rounded-sm bg-secondary md:hidden">
          <div className="h-full rounded-sm bg-primary" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      {/* Cuerpo: cada párrafo entra distinto y el último espera al cierre */}
      <div className="space-y-2.5 text-body-md text-foreground">
        <motion.p
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: MOTION.layout, delay: delay(0.15), ease: MOTION.easeOut }}
        >

          Hoy concluyo el desarrollo y la implementación del sistema para{" "}
          <span className="font-semibold">ViñoPlastic Inyección, S.A. de C.V.</span> Después de{" "}
          <span className="font-semibold text-primary-text">{days} días</span> de trabajo, ajustes y mejoras, el proyecto está listo: funciona en celular, tablet y computadora, ofrece una navegación ágil y cuenta con el diseño que buscamos desde el inicio.
        </motion.p>

        <motion.p
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: MOTION.lento, delay: delay(0.55), ease: MOTION.easeOut }}
          className="text-muted-foreground"
        >
          Este camino tuvo muchos retos y cambios; me confirmó que cualquier objetivo se puede lograr con disciplina y
          ganas de superarse.
        </motion.p>

        <motion.p
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={finished ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
          transition={{ duration: MOTION.layout, ease: MOTION.easeOut }}
        >
          Disfruten este proyecto hecho con{" "}
          {HIGHLIGHT_WORDS.map((word) => {
            return (
              <span key={word.text}>
                <span className={cn("relative inline-block", word.underline && "font-semibold")}>
                  {word.text}
                  {word.underline && (
                    <motion.span
                      aria-hidden="true"
                      initial={reduced ? false : { scaleX: 0 }}
                      animate={{ scaleX: finished ? 1 : 0 }}
                      transition={{
                        duration: MOTION.layout,
                        delay: delay(T.words + word.order * T.wordStep),
                        ease: MOTION.easeOut,
                      }}
                      className="absolute inset-x-0 -bottom-0.5 h-0.5 origin-left rounded-none bg-primary"
                    />
                  )}
                </span>
                {word.after}
              </span>
            )
          })}
        </motion.p>
      </div>

      {/* Pie: la firma se escribe de izquierda a derecha y luego se subraya */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-body-sm">
        <span className="text-muted-foreground">Sistema ViñoPlastic</span>
        <div className="relative pb-0.5">
          <motion.span
            initial={reduced ? false : { clipPath: "inset(0 100% 0 0)" }}
            animate={{ clipPath: finished ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)" }}
            transition={{ duration: MOTION.lento, delay: delay(T.firma), ease: "easeInOut" }}
            className="inline-block font-semibold text-foreground"
          >
            Diseñado por LAHH
          </motion.span>
          <motion.span
            aria-hidden="true"
            initial={reduced ? false : { scaleX: 0 }}
            animate={{ scaleX: finished ? 1 : 0 }}
            transition={{ duration: MOTION.layout, delay: delay(T.linea), ease: MOTION.easeOut }}
            className="absolute inset-x-0 bottom-0 h-0.5 origin-left rounded-none bg-primary"
          />
        </div>
      </div>
    </div>
  )
}
