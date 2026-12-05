"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { useWorkspaceSwitchActive } from "@/components/workspace-switch-overlay"
import { useAppReducedMotion } from "@/components/app-transition"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { ABRIR_ASISTENTE_EVENT } from "@/lib/changelog"
import { globoParaRuta, presentacionBienvenida, saludoPersonalizado, sugerenciasParaRuta } from "@/lib/asistente/conocimiento"
import { usePaginaLista } from "@/lib/asistente/disponible"
import { useEscenario } from "@/lib/asistente/escenario"
import { usePulsoAsistente } from "@/lib/asistente/use-pulso-asistente"
import { useProfile, useRole, useUser } from "@/lib/hooks"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { DESKTOP_QUERY, useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { LOGIN_PATH } from "@/lib/navigation"
import { WORKSPACE_SELECTION_PATH } from "@/lib/workspace-paths"
import { AsistenteBienvenida } from "./asistente-bienvenida"
import { AsistenteComposer } from "./asistente-composer"
import { AsistenteConversaciones } from "./asistente-conversaciones"
import { AsistenteEncabezado } from "./asistente-encabezado"
import { AsistenteGlobo } from "./asistente-globo"
import { AsistenteInicio } from "./asistente-inicio"
import { AsistenteMascota } from "./asistente-mascota"
import { AsistenteMensajes } from "./asistente-mensajes"
import { AsistenteScrollArea } from "./asistente-scroll-rail"
import { AsistenteVentana } from "./asistente-ventana"
import { useConversacion } from "./use-conversacion"
import { useDraggablePosition } from "./use-draggable-position"
import { useVistaExpandida } from "./use-vista-expandida"

const NOMBRE_ASISTENTE = "다리오"
const HIDDEN_ROUTES = [LOGIN_PATH, WORKSPACE_SELECTION_PATH, "/guia-evaluador"]
/** Guarda el inicio de sesión ya saludado: la bienvenida sale una vez por cada inicio de sesión. */
const claveBienvenida = (userId: string) => `asistente-bienvenida:${userId}`
/** Sin pulso a tiempo, la bienvenida sale sin el resumen del día. */
const ESPERA_PULSO_MS = 4000
const SALUDO_MS = 2400

/**
 * Asistente a nivel de layout: conserva la conversación al cambiar de módulo y al recargar.
 * Cerrado es la rana flotante; abierto, la ventana (flotante, expandida en main o, en el
 * teléfono, a pantalla completa).
 */
export function AsistenteFlotante() {
  const pathname = usePathname() ?? "/"
  const router = useRouter()
  const { user, loading: userLoading } = useUser()
  const { profile } = useProfile(user?.id)
  const { role, isEvaluador, loading: roleLoading } = useRole()
  // Solo sobre una página del sistema ya cargada: nunca en login, cargas, offline o 404.
  const paginaLista = usePaginaLista()
  const desktop = useMediaQuery(DESKTOP_QUERY)
  const reduced = useAppReducedMotion()
  const escenario = useEscenario()
  const [expandidoPreferido, setExpandido] = useVistaExpandida()
  const expandido = desktop && expandidoPreferido

  const [open, setOpen] = useState(false)
  // Lista de conversaciones en lugar del chat (dentro de la misma ventana).
  const [verConversaciones, setVerConversaciones] = useState(false)
  const [input, setInput] = useState("")
  const [globoRuta, setGloboRuta] = useState<string | null>(null)
  const [bienvenida, setBienvenida] = useState(false)
  const [pulsoTardo, setPulsoTardo] = useState(false)
  const transicionActiva = useWorkspaceSwitchActive()
  const rutasConGloboRef = useRef<Set<string>>(new Set())
  const fabRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  // Expandido, el chat ocupa el lugar de la página: al ir a otra, se minimiza para mostrarla.
  useAlCambiar(pathname, () => { if (expandido) setOpen(false) })

  const navegarDesdeChat = useCallback((href: string) => {
    router.push(href)
    if (!desktop || expandido) setOpen(false)
  }, [desktop, expandido, router])

  const userId = user?.id
  const {
    messages, mascotState, busy, error, puedeReintentar, enviar, regenerar, editar, detener, reiniciar, celebrar,
    conversaciones, activa, abrir: abrirConversacion, eliminar: eliminarConversacion,
  } = useConversacion({
    userId,
    pathname,
    onAutoNavigate: navegarDesdeChat,
  })

  const fabDrag = useDraggablePosition({
    ref: fabRef,
    storageKey: "asistente-mascot-pos",
    enabled: !open,
    fallbackSize: { width: 80, height: 80 },
  })

  const panelDrag = useDraggablePosition({
    ref: panelRef,
    storageKey: "asistente-panel-pos",
    enabled: open && desktop && !expandido,
    fallbackSize: { width: 480, height: 656 },
  })

  const nombreUsuario = profile?.displayName || profile?.firstName || null
  const hidden = HIDDEN_ROUTES.some(route => pathname === route || pathname.startsWith(`${route}/`))
  // El rol Evaluador no tiene asistente (el servidor también lo rechaza).
  const visible = !userLoading && !roleLoading && Boolean(user) && paginaLista && !hidden && !isEvaluador
  const pulso = usePulsoAsistente(userId, visible)

  const globo = useMemo(() => {
    const entradaViva = pulso?.globosPorRuta && Object.entries(pulso.globosPorRuta).find(
      ([prefijo]) => pathname === prefijo || pathname.startsWith(`${prefijo}/`),
    )
    return entradaViva ? entradaViva[1] : globoParaRuta(pathname, nombreUsuario)
  }, [nombreUsuario, pathname, pulso])

  const mostrarGlobo = visible && !open && !bienvenida && !fabDrag.dragging && globoRuta === pathname

  // Bienvenida: en la primera página después de iniciar sesión (y de la capa "Entrando a…"),
  // la rana entra y saluda con el resumen real del día. Una vez por inicio de sesión.
  const inicioSesion = user?.last_sign_in_at ?? null
  useEffect(() => {
    if (!visible || transicionActiva || open || !userId || !inicioSesion) return
    try {
      if (window.localStorage.getItem(claveBienvenida(userId)) === inicioSesion) return
    } catch {
      return
    }
    const timer = window.setTimeout(() => {
      try { window.localStorage.setItem(claveBienvenida(userId), inicioSesion) } catch { /* sin almacenamiento */ }
      setBienvenida(true)
      celebrar(SALUDO_MS)
    }, 500)
    return () => window.clearTimeout(timer)
  }, [celebrar, inicioSesion, open, transicionActiva, userId, visible])

  useEffect(() => {
    if (!(bienvenida || open) || pulso) return
    const timer = window.setTimeout(() => setPulsoTardo(true), ESPERA_PULSO_MS)
    return () => window.clearTimeout(timer)
  }, [bienvenida, open, pulso])

  // Un globito breve una sola vez por ruta en la sesión; se va solo a los 6 s.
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

  // En el teléfono el asistente cubre la pantalla: la página de atrás no se desplaza mientras está abierto.
  useEffect(() => {
    if (!open || desktop) return
    const raiz = document.documentElement
    const previo = raiz.style.overflow
    raiz.style.overflow = "hidden"
    return () => { raiz.style.overflow = previo }
  }, [open, desktop])

  useEffect(() => {
    if (!visible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false)
        return
      }
      if (event.repeat || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() !== "j") return
      event.preventDefault()
      setGloboRuta(null)
      setBienvenida(false)
      setOpen(prev => !prev)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, visible])

  // Abrir desde fuera (p. ej. "Probar ahora" en Novedades), con una pregunta opcional.
  const enviarRef = useRef(enviar)
  useEffect(() => { enviarRef.current = enviar })
  useEffect(() => {
    if (!visible) return
    const onAbrir = (event: Event) => {
      const consulta = (event as CustomEvent<{ consulta?: string }>).detail?.consulta
      setGloboRuta(null)
      setBienvenida(false)
      setOpen(true)
      if (consulta) enviarRef.current(consulta)
    }
    window.addEventListener(ABRIR_ASISTENTE_EVENT, onAbrir)
    return () => window.removeEventListener(ABRIR_ASISTENTE_EVENT, onAbrir)
  }, [visible])

  if (!visible) return null

  const preguntar = (texto: string) => {
    setVerConversaciones(false)
    setInput("")
    enviar(texto)
  }
  const abrir = (consulta?: string) => {
    setGloboRuta(null)
    setBienvenida(false)
    setOpen(true)
    if (consulta) preguntar(consulta)
  }

  // Rana y ventana se reemplazan con su propia salida y entrada (AnimatePresence).
  const globoSide: "left" | "right" =
    fabDrag.position && fabDrag.position.x < window.innerWidth / 2 ? "right" : "left"
  const mascota = (
      <AsistenteMascota
        key="mascota"
        nombre={NOMBRE_ASISTENTE}
        mascotState={mascotState}
        fabRef={fabRef}
        posicion={fabDrag.position ? { left: fabDrag.position.x, top: fabDrag.position.y } : undefined}
        arrastre={fabDrag.dragHandlers}
        arrastrando={fabDrag.dragging}
        saludando={bienvenida}
        onAbrir={() => { if (!fabDrag.consumeMoved()) abrir() }}
        globos={
          <>
            <AsistenteBienvenida
              visible={bienvenida && !fabDrag.dragging}
              saludo={saludoPersonalizado(nombrePropio(nombreUsuario))}
              presentacion={presentacionBienvenida(role, NOMBRE_ASISTENTE, inicioSesion ?? "")}
              nombreAsistente={NOMBRE_ASISTENTE}
              resumen={pulso?.resumenDia.texto ?? (pulsoTardo ? undefined : null)}
              side={globoSide}
              onCerrar={() => setBienvenida(false)}
              onAbrir={() => abrir()}
              onResumen={() => abrir(pulso?.resumenDia.consulta)}
            />
            <AsistenteGlobo
              visible={mostrarGlobo}
              texto={globo.texto}
              side={globoSide}
              onDismiss={() => setGloboRuta(null)}
              onSelect={() => abrir(globo.consulta)}
            />
          </>
        }
      />
  )

  const tieneMensajes = messages.length > 0
  // Cada pregunta nueva (o editada) devuelve el hilo al final.
  const ultimaPregunta = [...messages].reverse().find(m => m.role === "user")?.id
  const flotante = desktop && !expandido && panelDrag.position

  // La clave cambia con la forma: al expandir o volver, una sale con fundido mientras entra la otra.
  const forma = !desktop ? "movil" : expandido ? "expandida" : "flotante"
  const ventana = open && (
    <AsistenteVentana
      key={forma}
      nombre={NOMBRE_ASISTENTE}
      movil={!desktop}
      escenario={expandido ? escenario : null}
      panelRef={panelRef}
      posicion={flotante ? { left: panelDrag.position!.x, top: panelDrag.position!.y } : undefined}
      arrastrando={panelDrag.dragging}
      error={error}
      onReintentar={puedeReintentar && !busy ? regenerar : undefined}
      encabezado={
        <AsistenteEncabezado
          nombre={NOMBRE_ASISTENTE}
          mascotState={mascotState}
          tieneMensajes={tieneMensajes}
          enLimite={mascotState === "limit"}
          desktop={desktop}
          expandido={expandido}
          arrastre={desktop && !expandido ? panelDrag.dragHandlers : undefined}
          arrastrando={panelDrag.dragging}
          onNueva={reiniciar}
          hayConversaciones={conversaciones.length > 0}
          viendoConversaciones={verConversaciones}
          onConversaciones={() => setVerConversaciones(actual => !actual)}
          onExpandir={() => setExpandido(!expandido)}
          onCerrar={() => setOpen(false)}
        />
      }
      composer={
        <AsistenteComposer
          value={input}
          onChange={setInput}
          onSubmit={() => preguntar(input)}
          onStop={detener}
          busy={busy}
          autoFocus={desktop}
        />
      }
    >
      {/* Inicio, chat y conversaciones se cambian con un fundido corto (una sale y luego entra la otra). */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={verConversaciones ? "conversaciones" : tieneMensajes ? "chat" : "inicio"}
        className="flex min-h-0 flex-1 flex-col"
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0.1 : 0.18, ease: [0.22, 1, 0.36, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.1 } }}
      >
      {verConversaciones ? (
        <AsistenteConversaciones
          conversaciones={conversaciones}
          activa={activa}
          onAbrir={id => { abrirConversacion(id); setVerConversaciones(false) }}
          onNueva={() => { reiniciar(); setVerConversaciones(false) }}
          onEliminar={eliminarConversacion}
        />
      ) : tieneMensajes ? (
        <AsistenteScrollArea ancla={ultimaPregunta} respondiendo={busy}>
          <AsistenteMensajes messages={messages} streaming={busy} onNavigate={navegarDesdeChat} onRegenerar={regenerar} onEditar={editar} />
        </AsistenteScrollArea>
      ) : (
        <AsistenteInicio
          nombre={NOMBRE_ASISTENTE}
          mascotState={mascotState}
          saludo={saludoPersonalizado(nombrePropio(nombreUsuario))}
          // Sin pulso aún: cargando; si no llegó a tiempo, se omite la sección (lista vacía no: diría "todo al día").
          pendientes={pulso ? (pulso.pendientes ?? []) : null}
          ocultarPendientes={!pulso && pulsoTardo}
          sugerencias={sugerenciasParaRuta(pathname)}
          busy={busy}
          onPreguntar={preguntar}
        />
      )}
      </motion.div>
      </AnimatePresence>
    </AsistenteVentana>
  )

  return (
    <>
      {/* initial={false}: la rana no rebota cada vez que reaparece al cambiar de página, solo al cerrar. */}
      <AnimatePresence initial={false}>{!open && mascota}</AnimatePresence>
      <AnimatePresence>{ventana}</AnimatePresence>
    </>
  )
}
