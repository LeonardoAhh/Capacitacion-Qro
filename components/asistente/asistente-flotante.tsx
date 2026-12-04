"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { BadgeAlert, GripHorizontal, RotateCcw, X } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import type { FrogMascotState } from "@/components/ui/ai-agent-mascot"
import { FrogMascotLazy } from "@/components/ui/ai-agent-mascot-lazy"
import { useAppReducedMotion } from "@/components/app-transition"
import { useWorkspaceSwitchActive } from "@/components/workspace-switch-overlay"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import {
  globoParaRuta,
  saludoPersonalizado,
  subtituloParaRuta,
  type MensajeAsistente,
  type WidgetsAsistente,
} from "@/lib/asistente/conocimiento"
import { usePaginaLista } from "@/lib/asistente/disponible"
import { usePulsoAsistente } from "@/lib/asistente/use-pulso-asistente"
import { useProfile, useRole, useUser } from "@/lib/hooks"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { LOGIN_PATH } from "@/lib/navigation"
import { WORKSPACE_SELECTION_PATH } from "@/lib/workspace-paths"
import { cn } from "@/lib/utils"
import { AsistenteBienvenida } from "./asistente-bienvenida"
import { AsistenteComposer } from "./asistente-composer"
import { AsistenteGlobo } from "./asistente-globo"
import { AsistenteMensajes } from "./asistente-mensajes"
import { AsistenteScrollArea } from "./asistente-scroll-rail"
import { useDraggablePosition } from "./use-draggable-position"

const NOMBRE_ASISTENTE = "라흐"
const HIDDEN_ROUTES = [LOGIN_PATH, WORKSPACE_SELECTION_PATH, "/guia-evaluador"]
const WIDGET_SEPARATOR = "\u001e"
const STATUS_SEPARATOR = "\u001f"
const MAX_GUARDADOS = 24

/** Extrae eventos de actividad (\u001f{...}\u001f) y payload de widgets (\u001e{...}) sin filtrar control chars al texto. */
function analizarFlujo(raw: string): { text: string; steps: string[]; widgetsRaw: string | null } {
  const widgetIdx = raw.indexOf(WIDGET_SEPARATOR)
  const cuerpo = widgetIdx >= 0 ? raw.slice(0, widgetIdx) : raw
  const widgetsRaw = widgetIdx >= 0 ? raw.slice(widgetIdx + 1) : null

  const steps: string[] = []
  let text = ""
  let cursor = 0
  while (cursor < cuerpo.length) {
    const start = cuerpo.indexOf(STATUS_SEPARATOR, cursor)
    if (start < 0) {
      text += cuerpo.slice(cursor)
      break
    }
    text += cuerpo.slice(cursor, start)
    const end = cuerpo.indexOf(STATUS_SEPARATOR, start + 1)
    if (end < 0) break // Marco incompleto; espera siguiente fragmento.
    try {
      const parsed = JSON.parse(cuerpo.slice(start + 1, end)) as { label?: string }
      if (parsed.label && steps[steps.length - 1] !== parsed.label) {
        steps.push(parsed.label)
      }
    } catch {
      // Ignora marco mal formado.
    }
    cursor = end + 1
  }
  return { text, steps, widgetsRaw }
}

const claveHistorial = (userId: string) => `asistente-historial:${userId}`
/** Guarda el inicio de sesión ya saludado: la bienvenida sale una vez por cada inicio de sesión. */
const claveBienvenida = (userId: string) => `asistente-bienvenida:${userId}`
/** Sin pulso a tiempo, la bienvenida sale sin el resumen del día. */
const ESPERA_PULSO_MS = 4000

function leerHistorialGuardado(userId: string | undefined): MensajeAsistente[] {
  if (!userId || typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(claveHistorial(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((m): m is MensajeAsistente => (
        Boolean(m) &&
        typeof m === "object" &&
        typeof (m as MensajeAsistente).id === "string" &&
        ((m as MensajeAsistente).role === "user" || (m as MensajeAsistente).role === "assistant") &&
        typeof (m as MensajeAsistente).content === "string" &&
        (m as MensajeAsistente).content.trim().length > 0
      ))
      .slice(-MAX_GUARDADOS)
  } catch {
    return []
  }
}

function guardarHistorial(userId: string | undefined, lista: readonly MensajeAsistente[]) {
  if (!userId || typeof window === "undefined") return
  try {
    const limpios = lista
      .filter(m => !m.stopped && m.content.trim().length > 0)
      .slice(-MAX_GUARDADOS)
    if (limpios.length === 0) {
      window.localStorage.removeItem(claveHistorial(userId))
    } else {
      window.localStorage.setItem(claveHistorial(userId), JSON.stringify(limpios))
    }
  } catch {
    // Cuota o modo privado: continúa en memoria.
  }
}

const nuevoId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

/**
 * Mascota 3D flotante y ventana de chat minimalista, ambas arrastrables en la pantalla.
 * Vive a nivel de layout para conservar la conversación al cambiar de módulo y al recargar.
 */
export function AsistenteFlotante() {
  const pathname = usePathname() ?? "/"
  const router = useRouter()
  const { user, loading: userLoading } = useUser()
  const { profile } = useProfile(user?.id)
  const { isEvaluador, loading: roleLoading } = useRole()
  // Solo sobre una página del sistema ya cargada: nunca en login, cargas, offline o 404.
  const paginaLista = usePaginaLista()
  const desktop = useMediaQuery(DESKTOP_QUERY)

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [chatState, setChatState] = useState<{ userId: string; items: MensajeAsistente[] } | null>(null)
  const [mascotState, setMascotState] = useState<FrogMascotState>("idle")
  const [error, setError] = useState<string | null>(null)
  const [globoRuta, setGloboRuta] = useState<string | null>(null)
  const [bienvenida, setBienvenida] = useState(false)
  const [pulsoTardo, setPulsoTardo] = useState(false)
  const transicionActiva = useWorkspaceSwitchActive()
  const reduced = useAppReducedMotion()

  const abortRef = useRef<AbortController | null>(null)
  const doneTimerRef = useRef<number | null>(null)
  const rutasConGloboRef = useRef<Set<string>>(new Set())
  const fabRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  const userId = user?.id
  const messages = useMemo(() => {
    if (!userId) return []
    if (chatState?.userId === userId) return chatState.items
    return leerHistorialGuardado(userId)
  }, [chatState, userId])

  const actualizarMensajes = useCallback(
    (updater: (prev: MensajeAsistente[]) => MensajeAsistente[], persistir = true) => {
      if (!userId) return
      setChatState(prev => {
        const base = prev?.userId === userId ? prev.items : leerHistorialGuardado(userId)
        const next = updater(base)
        if (persistir) guardarHistorial(userId, next)
        return { userId, items: next }
      })
    },
    [userId],
  )

  const fabDrag = useDraggablePosition({
    ref: fabRef,
    storageKey: "asistente-mascot-pos",
    enabled: !open,
    fallbackSize: { width: 80, height: 80 },
  })

  const panelDrag = useDraggablePosition({
    ref: panelRef,
    storageKey: "asistente-panel-pos",
    enabled: open && desktop,
    fallbackSize: { width: 480, height: 656 },
  })

  const busy = mascotState === "thinking" || mascotState === "working"
  const nombreUsuario = profile?.displayName || profile?.firstName || null
  const saludo = saludoPersonalizado(nombreUsuario)
  const subtitulo = subtituloParaRuta(pathname)
  const hidden = HIDDEN_ROUTES.some(route => pathname === route || pathname.startsWith(`${route}/`))
  const visible = !userLoading && !roleLoading && Boolean(user) && paginaLista && !hidden && !isEvaluador
  const pulso = usePulsoAsistente(userId, visible)

  const globo = useMemo(() => {
    if (pulso?.globosPorRuta) {
      const entradaViva = Object.entries(pulso.globosPorRuta).find(
        ([prefijo]) => pathname === prefijo || pathname.startsWith(`${prefijo}/`),
      )
      if (entradaViva) return entradaViva[1]
    }
    return globoParaRuta(pathname, nombreUsuario)
  }, [nombreUsuario, pathname, pulso])

  const mostrarGlobo = visible && !open && !bienvenida && !fabDrag.dragging && globoRuta === pathname

  // Bienvenida: al llegar a la primera página después de iniciar sesión (y de la capa "Entrando a…"),
  // la rana entra y saluda con el resumen real del día. Una vez por inicio de sesión.
  const inicioSesion = user?.last_sign_in_at ?? null
  useEffect(() => {
    if (!visible || transicionActiva || open || !userId || !inicioSesion) return
    let yaSaludado = false
    try {
      yaSaludado = window.localStorage.getItem(claveBienvenida(userId)) === inicioSesion
    } catch {
      return
    }
    if (yaSaludado) return
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem(claveBienvenida(userId), inicioSesion) } catch { /* sin almacenamiento */ }
      setBienvenida(true)
      setMascotState("done")
      doneTimerRef.current = window.setTimeout(() => {
        setMascotState(current => (current === "done" ? "idle" : current))
      }, 2400)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [inicioSesion, open, transicionActiva, userId, visible])

  useEffect(() => {
    if (!bienvenida || pulso) return
    const timer = window.setTimeout(() => setPulsoTardo(true), ESPERA_PULSO_MS)
    return () => window.clearTimeout(timer)
  }, [bienvenida, pulso])

  const cerrarBienvenida = () => setBienvenida(false)

  // Muestra un globito contextual breve una sola vez por ruta en la sesión; desaparece solo a los 6 s.
  useEffect(() => {
    if (!visible || open || bienvenida || fabDrag.dragging) return
    if (rutasConGloboRef.current.has(pathname)) return
    let hideTimer: number | null = null
    const showTimer = window.setTimeout(() => {
      rutasConGloboRef.current.add(pathname)
      setGloboRuta(pathname)
      hideTimer = window.setTimeout(() => setGloboRuta(prev => (prev === pathname ? null : prev)), 6000)
    }, 1400)
    return () => {
      window.clearTimeout(showTimer)
      if (hideTimer !== null) window.clearTimeout(hideTimer)
    }
  }, [bienvenida, fabDrag.dragging, open, pathname, visible])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current)
    }
  }, [])

  // En el teléfono el asistente cubre la pantalla: la página de atrás no se desplaza mientras está abierto.
  useEffect(() => {
    if (!open || desktop) return
    const raiz = document.documentElement
    const previo = raiz.style.overflow
    raiz.style.overflow = "hidden"
    return () => { raiz.style.overflow = previo }
  }, [open, desktop])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const limpiarTimerDone = () => {
    if (doneTimerRef.current !== null) {
      window.clearTimeout(doneTimerRef.current)
      doneTimerRef.current = null
    }
  }

  const detener = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setMascotState("idle")
  }, [])

  const reiniciar = useCallback(() => {
    detener()
    limpiarTimerDone()
    if (userId) {
      guardarHistorial(userId, [])
      setChatState({ userId, items: [] })
    }
    setError(null)
    setMascotState("idle")
  }, [detener, userId])

  const navegarDesdeChat = useCallback(
    (href: string) => {
      router.push(href)
      if (!desktop) setOpen(false)
    },
    [desktop, router],
  )

  const enviar = useCallback(async (rawText: string) => {
    const text = rawText.trim()
    if (!text || busy || !userId) return

    limpiarTimerDone()
    setError(null)
    setInput("")

    const userMsg: MensajeAsistente = { id: nuevoId(), role: "user", content: text }
    const assistantId = nuevoId()
    const history = [...messages, userMsg]
    actualizarMensajes(() => [...history, { id: assistantId, role: "assistant", content: "" }], false)
    setMascotState("thinking")

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const response = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pathname,
          messages: history.slice(-14).map(({ role: msgRole, content }) => ({ role: msgRole, content })),
        }),
        signal: controller.signal,
      })

      if (!response.ok || !response.body) {
        let mensajeError = "No se pudo consultar al asistente."
        try {
          const data = (await response.json()) as { error?: string }
          if (data.error) mensajeError = data.error
        } catch {
          // Usa el mensaje genérico.
        }
        actualizarMensajes(prev => prev.filter(item => item.id !== assistantId))
        setError(mensajeError)
        setMascotState(response.status === 429 ? "limit" : "idle")
        return
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let receivedAny = false
      let rawBuffer = ""
      const startedAt = Date.now()

      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          rawBuffer += decoder.decode()
          break
        }
        const chunk = decoder.decode(value, { stream: true })
        if (!chunk) continue
        rawBuffer += chunk
        const { text: visibleText, steps } = analizarFlujo(rawBuffer)

        if (!receivedAny && visibleText.length > 0) {
          receivedAny = true
          setMascotState("working")
        }
        actualizarMensajes(
          prev =>
            prev.map(item =>
              item.id === assistantId
                ? { ...item, content: visibleText, ...(steps.length ? { steps } : {}) }
                : item,
            ),
          false,
        )
      }

      const { text: rawFinalText, steps: finalSteps, widgetsRaw } = analizarFlujo(rawBuffer)
      const finalText = rawFinalText.trim()
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000))
      let parsedWidgets: WidgetsAsistente | undefined
      if (widgetsRaw) {
        try {
          parsedWidgets = JSON.parse(widgetsRaw) as WidgetsAsistente
        } catch {
          parsedWidgets = undefined
        }
      }

      if (!finalText && !parsedWidgets) {
        actualizarMensajes(prev => prev.filter(item => item.id !== assistantId))
        setError("El asistente no devolvió contenido. Intenta reformular tu pregunta.")
        setMascotState("idle")
        return
      }

      const fallbackContent = finalText || "Listo."
      actualizarMensajes(
        prev =>
          prev.map(item =>
            item.id === assistantId
              ? {
                  ...item,
                  content: fallbackContent,
                  ...(finalSteps.length ? { steps: finalSteps, elapsedSec } : {}),
                  ...(parsedWidgets ? { widgets: parsedWidgets } : {}),
                }
              : item,
          ),
        true,
      )

      if (parsedWidgets?.autoNavigate) {
        navegarDesdeChat(parsedWidgets.autoNavigate)
      }

      setMascotState("done")
      doneTimerRef.current = window.setTimeout(() => {
        setMascotState(current => (current === "done" ? "idle" : current))
      }, 3600)
    } catch (cause) {
      if ((cause as { name?: string })?.name === "AbortError") {
        actualizarMensajes(prev =>
          prev.map(item =>
            item.id === assistantId && !item.content
              ? { ...item, content: "Respuesta detenida.", stopped: true }
              : item,
          ),
        )
        setMascotState("idle")
        return
      }
      actualizarMensajes(prev => prev.filter(item => item.id !== assistantId))
      setError("Error de conexión al consultar al asistente.")
      setMascotState("idle")
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [actualizarMensajes, busy, messages, navegarDesdeChat, pathname, userId])

  // El rol Evaluador no tiene asistente (el servidor también lo rechaza).
  if (!visible) return null

  const globoSide: "left" | "right" =
    fabDrag.position && typeof window !== "undefined" && fabDrag.position.x < window.innerWidth / 2
      ? "right"
      : "left"

  if (!open) {
    return (
      <div
        ref={fabRef}
        style={fabDrag.position ? { left: fabDrag.position.x, top: fabDrag.position.y } : undefined}
        className={cn(
          "fixed z-(--z-flotante) print:hidden",
          !fabDrag.position && "bottom-(--notice-edge) right-(--notice-edge) mb-[env(safe-area-inset-bottom)]",
        )}
      >
        <AsistenteBienvenida
          visible={bienvenida && !fabDrag.dragging}
          saludo={saludoPersonalizado(nombrePropio(nombreUsuario))}
          nombreAsistente={NOMBRE_ASISTENTE}
          resumen={pulso?.resumenDia.texto ?? (pulsoTardo ? undefined : null)}
          side={globoSide}
          onCerrar={cerrarBienvenida}
          onAbrir={() => {
            cerrarBienvenida()
            setOpen(true)
          }}
          onResumen={() => {
            cerrarBienvenida()
            setOpen(true)
            if (pulso) void enviar(pulso.resumenDia.consulta)
          }}
        />
        <AsistenteGlobo
          visible={mostrarGlobo}
          texto={globo.texto}
          side={globoSide}
          onDismiss={() => setGloboRuta(null)}
          onSelect={() => {
            setGloboRuta(null)
            setOpen(true)
            if (globo.consulta) void enviar(globo.consulta)
          }}
        />
        {/* Al dar la bienvenida, la rana da un salto de saludo en su lugar (sin volver a montarse). */}
        <motion.div
          animate={bienvenida && !reduced ? { y: [0, 10, -18, 0], scale: [1, 0.9, 1.08, 1] } : { y: 0, scale: 1 }}
          transition={bienvenida && !reduced ? { duration: 0.7, times: [0, 0.2, 0.55, 1], ease: "easeOut" } : { duration: 0 }}
        >
        <button
          type="button"
          aria-label={`Abrir ${NOMBRE_ASISTENTE} (arrastra para mover)`}
          title={`Abrir ${NOMBRE_ASISTENTE} (arrastra para mover)`}
          {...fabDrag.dragHandlers}
          onClick={() => {
            if (fabDrag.consumeMoved()) return
            setGloboRuta(null)
            cerrarBienvenida()
            setOpen(true)
          }}
          className={cn(
            "flex size-20 touch-none select-none items-center justify-center rounded-xl transition-transform duration-(--motion-fast-duration) hover:scale-105",
            fabDrag.dragging ? "cursor-grabbing scale-105" : "cursor-grab",
          )}
        >
          <FrogMascotLazy
            state={mascotState}
            size={76}
            name={NOMBRE_ASISTENTE}
            showTag={false}
            followPointer
            className="pointer-events-none"
          />
        </button>
        </motion.div>
      </div>
    )
  }

  const tieneMensajes = messages.length > 0
  const statusLabel = mascotState === "limit" ? "Límite" : null

  return (
    <section
      ref={panelRef}
      // Región con nombre y no role="dialog": la regla global de [role="dialog"] (globals.css,
      // sheets y drawers) le quitaba el padding inferior y el campo de escribir tocaba el borde.
      aria-label={NOMBRE_ASISTENTE}
      style={desktop && panelDrag.position ? { left: panelDrag.position.x, top: panelDrag.position.y } : undefined}
      className={cn(
        "fixed z-50 flex flex-col overflow-hidden bg-card p-4 print:hidden",
        // Teléfono: pantalla completa sobre el header (se sale con la X), respetando notch y barra inferior.
        "inset-0 h-dvh pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]",
        // Escritorio: panel flotante y arrastrable, como antes.
        "md:inset-x-auto md:top-auto md:h-(--assistant-panel-height) md:w-(--assistant-panel-width) md:rounded-2xl md:border md:border-border md:p-4 md:shadow-(--floating-shadow)",
        (!desktop || !panelDrag.position) && "md:bottom-(--notice-edge) md:right-(--notice-edge)",
        panelDrag.dragging && "select-none",
      )}
    >
      <header
        {...(desktop ? panelDrag.dragHandlers : {})}
        className={cn(
          "flex shrink-0 touch-none items-center gap-2 pb-2",
          desktop && (panelDrag.dragging ? "cursor-grabbing" : "cursor-grab"),
        )}
      >
        {desktop && (
          <GripHorizontal className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
        )}
        {tieneMensajes && (
          <FrogMascotLazy
            state={mascotState}
            size={28}
            name={NOMBRE_ASISTENTE}
            showTag={false}
            className="pointer-events-none shrink-0"
          />
        )}
        <h2 className="truncate text-label-sm text-foreground">{NOMBRE_ASISTENTE}</h2>
        {statusLabel && (
          <span className="flex items-center gap-1.5 text-body-sm text-muted-foreground" aria-live="polite">
            <span aria-hidden="true" className="size-1.5 rounded-sm bg-warning" />
            <span>{statusLabel}</span>
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {tieneMensajes && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-no-drag=""
              className="relative touch-target h-8 w-8 px-0 text-muted-foreground"
              aria-label="Nueva consulta"
              title="Nueva consulta"
              onClick={reiniciar}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-no-drag=""
            className="relative touch-target h-8 w-8 px-0 text-muted-foreground"
            aria-label={desktop ? "Minimizar asistente" : "Cerrar asistente"}
            title={desktop ? "Minimizar" : "Cerrar"}
            onClick={() => setOpen(false)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {!tieneMensajes ? (
        <div className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden">
          <div className="flex flex-col items-center gap-3 px-4 text-center">
            <FrogMascotLazy
              state={mascotState}
              size={112}
              name={NOMBRE_ASISTENTE}
              showTag={false}
              followPointer
            />
            <div className="space-y-1">
              <h3 className="text-heading-md text-foreground">{saludo}</h3>
              <p className="text-body-sm text-muted-foreground">{subtitulo}</p>
              {pulso?.resumenDia && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void enviar(pulso.resumenDia.consulta)}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-body-sm text-primary-text transition-colors duration-(--motion-fast-duration) hover:bg-muted disabled:opacity-50"
                >
                  <span>{pulso.resumenDia.texto}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <AsistenteScrollArea>
          <AsistenteMensajes
            messages={messages}
            thinking={mascotState === "thinking"}
            streaming={busy}
            onNavigate={navegarDesdeChat}
          />
        </AsistenteScrollArea>
      )}

      {error && (
        <div className="shrink-0 pt-2">
          <Alert variant="destructive">
            <BadgeAlert aria-hidden="true" className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </div>
      )}

      <AsistenteComposer
        value={input}
        onChange={setInput}
        onSubmit={() => void enviar(input)}
        onStop={detener}
        busy={busy}
      />
    </section>
  )
}
