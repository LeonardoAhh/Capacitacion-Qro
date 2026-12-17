"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { ABRIR_ASISTENTE_EVENT } from "@/lib/changelog"
import { abrirAjustes } from "@/lib/ajustes"
import { saludoPersonalizado, sugerenciasParaRuta, type AdjuntoImagenAsistente } from "@/lib/asistente/conocimiento"
import { normalizarPreferenciasAsistente } from "@/lib/asistente/preferencias"
import { usePaginaLista } from "@/lib/asistente/disponible"
import { usePulsoAsistente } from "@/lib/asistente/use-pulso-asistente"
import { useProfile, useRole, useUser } from "@/lib/hooks"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { abrirPanel, alternarPanel, cerrarPanel, usePanelAbierto } from "@/lib/panel-derecho"
import { LOGIN_PATH } from "@/lib/navigation"
import { AsistenteComposer } from "./asistente-composer"
import { AsistenteConversaciones } from "./asistente-conversaciones"
import { AsistenteEncabezado } from "./asistente-encabezado"
import { AsistenteInicio } from "./asistente-inicio"
import { AsistenteMensajes } from "./asistente-mensajes"
import { AsistenteScrollArea } from "./asistente-scroll-rail"
import { AsistenteVentana } from "./asistente-ventana"
import { useConversacion } from "./use-conversacion"
import { MOTION } from "@/lib/motion"

const NOMBRE_ASISTENTE = "Darío"
const HIDDEN_ROUTES = [LOGIN_PATH, "/guia-evaluador"]
/** Sin pulso a tiempo, el inicio sale sin la sección de pendientes. */
const ESPERA_PULSO_MS = 4000
const PANEL = "asistente"
const cerrar = () => cerrarPanel(PANEL)

/**
 * Asistente a nivel de layout: conserva la conversación al cambiar de módulo y al recargar.
 * Se abre desde el botón del header (o Ctrl/⌘ J) en el panel derecho compartido (SidePanel).
 */
export function AsistentePanel() {
  const pathname = usePathname() ?? "/"
  const router = useRouter()
  const { user, loading: userLoading } = useUser()
  const { profile } = useProfile(user?.id)
  const { isEvaluador, loading: roleLoading } = useRole()
  // Solo sobre una página del sistema ya cargada: nunca en login, cargas, offline o 404.
  const paginaLista = usePaginaLista()
  const lateral = useMediaQuery(SIDE_PANEL_QUERY)
  const reduced = useAppReducedMotion()
  const open = usePanelAbierto(PANEL)

  // Lista de conversaciones en lugar del chat (dentro del mismo panel).
  const [verConversaciones, setVerConversaciones] = useState(false)
  const [input, setInput] = useState("")
  const [imagen, setImagen] = useState<AdjuntoImagenAsistente | null>(null)
  const [pulsoTardo, setPulsoTardo] = useState(false)

  const navegarDesdeChat = useCallback((href: string) => {
    router.push(href)
    if (!lateral) cerrar()
  }, [lateral, router])

  const userId = user?.id
  const {
    messages, mascotState, busy, error, puedeReintentar, enviar, regenerar, editar, detener, reiniciar,
    conversaciones, activa, abrir: abrirConversacion, eliminar: eliminarConversacion,
  } = useConversacion({
    userId,
    pathname,
    onAutoNavigate: navegarDesdeChat,
  })

  const nombreUsuario = profile?.displayName || profile?.firstName || null
  const favoritas = normalizarPreferenciasAsistente(profile?.themePreferences?.asistente).favoritas
  const hidden = HIDDEN_ROUTES.some(route => pathname === route || pathname.startsWith(`${route}/`))
  // El rol Evaluador no tiene asistente (el servidor también lo rechaza).
  const visible = !userLoading && !roleLoading && Boolean(user) && paginaLista && !hidden && !isEvaluador
  const pulso = usePulsoAsistente(userId, visible)

  // Fuera de una página con asistente, el panel queda cerrado.
  useEffect(() => { if (!visible) cerrar() }, [visible])

  useEffect(() => {
    if (!open || pulso) return
    const timer = window.setTimeout(() => setPulsoTardo(true), ESPERA_PULSO_MS)
    return () => window.clearTimeout(timer)
  }, [open, pulso])

  useEffect(() => {
    if (!visible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() !== "j") return
      event.preventDefault()
      alternarPanel(PANEL)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [visible])

  // Abrir desde fuera (p. ej. "Probar ahora" en Novedades), con una pregunta opcional.
  const enviarRef = useRef(enviar)
  useEffect(() => { enviarRef.current = enviar })
  useEffect(() => {
    if (!visible) return
    const onAbrir = (event: Event) => {
      const consulta = (event as CustomEvent<{ consulta?: string }>).detail?.consulta
      abrirPanel(PANEL)
      if (consulta) enviarRef.current(consulta)
    }
    window.addEventListener(ABRIR_ASISTENTE_EVENT, onAbrir)
    return () => window.removeEventListener(ABRIR_ASISTENTE_EVENT, onAbrir)
  }, [visible])

  if (!visible) return null

  const preguntar = (texto: string, adjunto?: AdjuntoImagenAsistente | null) => {
    setVerConversaciones(false)
    setInput("")
    setImagen(null)
    enviar(texto, adjunto ?? undefined)
  }

  const tieneMensajes = messages.length > 0
  // Cada pregunta nueva (o editada) devuelve el hilo al final.
  const ultimaPregunta = [...messages].reverse().find(m => m.role === "user")?.id

  return (
    <AsistenteVentana
      open={open}
      nombre={NOMBRE_ASISTENTE}
      lateral={lateral}
      onCerrar={cerrar}
      error={error}
      onReintentar={puedeReintentar && !busy ? regenerar : undefined}
      encabezado={
        <AsistenteEncabezado
          nombre={NOMBRE_ASISTENTE}
          mascotState={mascotState}
          tieneMensajes={tieneMensajes}
          enLimite={mascotState === "limit"}
          desktop={lateral}
          onNueva={reiniciar}
          hayConversaciones={conversaciones.length > 0}
          viendoConversaciones={verConversaciones}
          onConversaciones={() => setVerConversaciones(actual => !actual)}
          onPersonalizar={() => abrirAjustes("asistente")}
          onCerrar={cerrar}
        />
      }
      composer={
        <AsistenteComposer
          value={input}
          onChange={setInput}
          imagen={imagen}
          onImagenChange={setImagen}
          onSubmit={() => preguntar(input, imagen)}
          onStop={detener}
          busy={busy}
          autoFocus={lateral}
        />
      }
    >
      {/* Inicio, chat y conversaciones se cambian con un fundido corto (una sale y luego entra la otra). */}
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={verConversaciones ? "conversaciones" : tieneMensajes ? "chat" : "inicio"}
        className="flex min-h-0 flex-1 flex-col"
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0, transition: { duration: reduced ? MOTION.fast : MOTION.base, ease: MOTION.easeOut } }}
        exit={{ opacity: 0, transition: { duration: MOTION.fast, ease: MOTION.easeIn } }}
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
          <AsistenteMensajes
            messages={messages}
            streaming={busy}
            onNavigate={navegarDesdeChat}
            onRegenerar={regenerar}
            onEditar={editar}
            onPreguntar={texto => preguntar(texto)}
          />
        </AsistenteScrollArea>
      ) : (
        <AsistenteInicio
          nombre={NOMBRE_ASISTENTE}
          mascotState={mascotState}
          saludo={saludoPersonalizado(nombrePropio(nombreUsuario))}
          // Sin pulso aún: cargando; si no llegó a tiempo, se omite la sección (lista vacía no: diría "todo al día").
          pendientes={pulso ? (pulso.pendientes ?? []) : null}
          ocultarPendientes={!pulso && pulsoTardo}
          favoritas={favoritas}
          sugerencias={sugerenciasParaRuta(pathname)}
          busy={busy}
          onPreguntar={preguntar}
        />
      )}
      </motion.div>
      </AnimatePresence>
    </AsistenteVentana>
  )
}
