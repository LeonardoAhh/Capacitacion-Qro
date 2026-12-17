import type { MensajeAsistente } from "./conocimiento"

/**
 * Conversaciones con el asistente, solo en este navegador (localStorage) y por usuario: no ocupan
 * espacio en Supabase y sobreviven a recargas y cambios de módulo. Hay una activa; "Nueva
 * consulta" no borra la actual, empieza otra.
 */
const MAX_MENSAJES = 24
const MAX_CONVERSACIONES = 20
const claveConversaciones = (userId: string) => `asistente-conversaciones:${userId}`
/** Versión anterior: una sola conversación por usuario. Se pasa a la lista la primera vez. */
const claveAnterior = (userId: string) => `asistente-historial:${userId}`

export interface Conversacion {
  id: string
  /** La primera pregunta, recortada. */
  titulo: string
  /** Última vez que cambió (ms). */
  actualizada: number
  mensajes: MensajeAsistente[]
}

interface Almacen {
  activa: string | null
  lista: Conversacion[]
}

const esMensaje = (m: unknown): m is MensajeAsistente => {
  const msg = m as MensajeAsistente | null
  return Boolean(msg) &&
    typeof msg === "object" &&
    typeof msg!.id === "string" &&
    (msg!.role === "user" || msg!.role === "assistant") &&
    typeof msg!.content === "string" &&
    msg!.content.trim().length > 0
}

const limpiar = (mensajes: readonly MensajeAsistente[]) =>
  mensajes
    .filter(m => !m.stopped && m.content.trim().length > 0)
    .slice(-MAX_MENSAJES)
    .map(m => (m.imagen ? { ...m, imagen: { nombre: m.imagen.nombre } } : m))

const tituloDe = (mensajes: readonly MensajeAsistente[]) => {
  const pregunta = mensajes.find(m => m.role === "user")?.content.trim().replace(/\s+/g, " ") ?? "Conversación"
  return pregunta.length > 60 ? `${pregunta.slice(0, 59)}…` : pregunta
}

export const nuevoIdMensaje = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`

function leerAlmacen(userId: string): Almacen {
  if (typeof window === "undefined") return { activa: null, lista: [] }
  try {
    const raw = window.localStorage.getItem(claveConversaciones(userId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Almacen>
      const lista = Array.isArray(parsed.lista)
        ? parsed.lista
          .filter((c): c is Conversacion => Boolean(c) && typeof c.id === "string" && Array.isArray(c.mensajes))
          .map(c => ({ ...c, mensajes: c.mensajes.filter(esMensaje).slice(-MAX_MENSAJES) }))
          .filter(c => c.mensajes.length > 0)
        : []
      const activa = typeof parsed.activa === "string" && lista.some(c => c.id === parsed.activa) ? parsed.activa : null
      return { activa, lista }
    }
    // Migración: la conversación única de antes pasa a ser la primera (y activa).
    const anterior = window.localStorage.getItem(claveAnterior(userId))
    const mensajes = anterior ? (JSON.parse(anterior) as unknown[]).filter(esMensaje).slice(-MAX_MENSAJES) : []
    window.localStorage.removeItem(claveAnterior(userId))
    if (mensajes.length === 0) return { activa: null, lista: [] }
    const id = nuevoIdMensaje()
    const almacen = { activa: id, lista: [{ id, titulo: tituloDe(mensajes), actualizada: Date.now(), mensajes }] }
    escribirAlmacen(userId, almacen)
    return almacen
  } catch {
    return { activa: null, lista: [] }
  }
}

function escribirAlmacen(userId: string, almacen: Almacen) {
  try {
    const lista = [...almacen.lista].sort((a, b) => b.actualizada - a.actualizada).slice(0, MAX_CONVERSACIONES)
    const activa = lista.some(c => c.id === almacen.activa) ? almacen.activa : null
    window.localStorage.setItem(claveConversaciones(userId), JSON.stringify({ activa, lista }))
  } catch {
    // Cuota llena o modo privado: la conversación sigue en memoria.
  }
}

/** Mensajes de la conversación activa (vacío si se empezó una nueva). */
export function leerHistorial(userId: string | undefined): MensajeAsistente[] {
  if (!userId) return []
  const { activa, lista } = leerAlmacen(userId)
  return lista.find(c => c.id === activa)?.mensajes ?? []
}

/** Guarda la conversación activa; si aún no existe (primera pregunta), la crea. */
export function guardarHistorial(userId: string | undefined, mensajes: readonly MensajeAsistente[]) {
  if (!userId || typeof window === "undefined") return
  const limpios = limpiar(mensajes)
  const almacen = leerAlmacen(userId)
  if (limpios.length === 0) return
  const actual = almacen.lista.find(c => c.id === almacen.activa)
  if (actual) {
    actual.mensajes = limpios
    actual.actualizada = Date.now()
  } else {
    const id = nuevoIdMensaje()
    almacen.lista.push({ id, titulo: tituloDe(limpios), actualizada: Date.now(), mensajes: limpios })
    almacen.activa = id
  }
  escribirAlmacen(userId, almacen)
}

/** Lista para elegir, la más reciente primero (sin los mensajes). */
export function listarConversaciones(userId: string | undefined): Omit<Conversacion, "mensajes">[] {
  if (!userId) return []
  return leerAlmacen(userId).lista
    .sort((a, b) => b.actualizada - a.actualizada)
    .map(({ id, titulo, actualizada }) => ({ id, titulo, actualizada }))
}

export function conversacionActiva(userId: string | undefined): string | null {
  return userId ? leerAlmacen(userId).activa : null
}

/** "Nueva consulta": deja la actual en la lista y la siguiente pregunta empieza otra. */
export function nuevaConversacion(userId: string | undefined) {
  if (!userId) return
  escribirAlmacen(userId, { ...leerAlmacen(userId), activa: null })
}

export function abrirConversacion(userId: string | undefined, id: string) {
  if (!userId) return
  const almacen = leerAlmacen(userId)
  if (almacen.lista.some(c => c.id === id)) escribirAlmacen(userId, { ...almacen, activa: id })
}

export function eliminarConversacion(userId: string | undefined, id: string) {
  if (!userId) return
  const almacen = leerAlmacen(userId)
  escribirAlmacen(userId, {
    activa: almacen.activa === id ? null : almacen.activa,
    lista: almacen.lista.filter(c => c.id !== id),
  })
}
