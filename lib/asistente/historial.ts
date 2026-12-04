import type { MensajeAsistente } from "./conocimiento"

/**
 * La conversación vive solo en este navegador (localStorage), una por usuario: no ocupa espacio
 * en Supabase y sobrevive a recargas y cambios de módulo.
 */
const MAX_GUARDADOS = 24
const claveHistorial = (userId: string) => `asistente-historial:${userId}`

const esMensaje = (m: unknown): m is MensajeAsistente => {
  const msg = m as MensajeAsistente | null
  return Boolean(msg) &&
    typeof msg === "object" &&
    typeof msg!.id === "string" &&
    (msg!.role === "user" || msg!.role === "assistant") &&
    typeof msg!.content === "string" &&
    msg!.content.trim().length > 0
}

export function leerHistorial(userId: string | undefined): MensajeAsistente[] {
  if (!userId || typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(claveHistorial(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter(esMensaje).slice(-MAX_GUARDADOS) : []
  } catch {
    return []
  }
}

export function guardarHistorial(userId: string | undefined, lista: readonly MensajeAsistente[]) {
  if (!userId || typeof window === "undefined") return
  try {
    const limpios = lista.filter(m => !m.stopped && m.content.trim().length > 0).slice(-MAX_GUARDADOS)
    if (limpios.length === 0) window.localStorage.removeItem(claveHistorial(userId))
    else window.localStorage.setItem(claveHistorial(userId), JSON.stringify(limpios))
  } catch {
    // Cuota llena o modo privado: la conversación sigue en memoria.
  }
}

export const nuevoIdMensaje = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
