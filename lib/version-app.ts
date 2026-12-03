/**
 * Versión de la app y actividad de las cuentas (Ajustes › Usuarios).
 * La versión es la marca de cada publicación: el TIMESTAMP de public/sw.js (next.config.mjs).
 */

/** Marca de la publicación que tiene esta sesión; vacía si no se pudo leer al compilar. */
export const VERSION_APP = process.env.NEXT_PUBLIC_VERSION_APP ?? ""

/** Cada cuánto avisa una sesión abierta que sigue activa. */
export const AVISO_ACTIVIDAD_MS = 4 * 60_000

/** Una cuenta cuenta como conectada si avisó en este lapso. */
export const CONECTADO_MS = 5 * 60_000

/** Marca de la publicación más reciente: la de sw.js en el servidor, sin caché. Vacía si falla. */
export async function leerVersionPublicada(): Promise<string> {
  try {
    const respuesta = await fetch("/sw.js", { cache: "no-store" })
    if (!respuesta.ok) return ""
    return (await respuesta.text()).match(/^\/\/ TIMESTAMP: (.+)$/m)?.[1]?.trim() ?? ""
  } catch {
    return ""
  }
}

/** Fecha legible de una marca de versión ("3 dic 2026, 10:52"); la marca tal cual si no es fecha. */
export function formatoVersion(version: string): string {
  const fecha = new Date(version)
  return Number.isNaN(fecha.getTime())
    ? version
    : fecha.toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })
}
