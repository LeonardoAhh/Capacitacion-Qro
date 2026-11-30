import type { EstadoSubida } from "./use-walk-captures"

/** Texto corto del estado de subida (miniatura y foto abierta). */
export const ESTADO_SUBIDA: Record<EstadoSubida, string> = {
  "en-telefono": "En el teléfono",
  subiendo: "Subiendo…",
  subida: "En la bandeja",
  error: "Sin subir",
}

const HORA = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" })
const DIA = new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit" })

/** "10:42" si la foto es de hoy; si no, "28/11 · 10:42". */
export function horaDeCaptura(iso: string, hoy = new Date()): string {
  const fecha = new Date(iso)
  const mismoDia = fecha.toDateString() === hoy.toDateString()
  return mismoDia ? HORA.format(fecha) : `${DIA.format(fecha)} · ${HORA.format(fecha)}`
}
