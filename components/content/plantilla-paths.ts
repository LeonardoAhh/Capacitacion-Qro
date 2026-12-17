import { PERFIL_PUESTO_PATH, PLANTILLA_PATH } from "@/lib/workspace-paths"
/** Rutas de /plantilla y sus páginas de detalle (la base, PLANTILLA_PATH, vive en lib/workspace-paths). */

/** Apartado Puestos de /plantilla: a donde regresa la página de cursos de un puesto. */
export const PLANTILLA_PUESTOS_PATH = `${PLANTILLA_PATH}?seccion=puestos`

/** Cursos de un puesto; `origen=plantilla` hace que el título regrese con historial. */
export function puestoCursosHref(puestoId: string, origen?: "plantilla") {
  const base = `${PLANTILLA_PATH}/puestos/${encodeURIComponent(puestoId)}`
  return origen ? `${base}?origen=${origen}` : base
}

/** Perfil del puesto de un empleado: la página lee el puesto de su registro. */
export function perfilPuestoHref(numero: string, origen?: string) {
  return `${PERFIL_PUESTO_PATH}?${new URLSearchParams({ empleado: numero, ...(origen ? { origen } : {}) })}`
}

/** Apartados de la página de registros de un empleado, en el orden de su navegación interna. */
export const REGISTROS_SECCIONES = ["incidencias", "actas", "incumplimientos", "retardos", "omisiones", "accidentes"] as const
export type RegistrosSeccion = (typeof REGISTROS_SECCIONES)[number]

export interface EmpleadoIdentidad {
  nombre: string
  puesto: string | null
}

export function isRegistrosSeccion(value: unknown): value is RegistrosSeccion {
  return typeof value === "string" && (REGISTROS_SECCIONES as readonly string[]).includes(value)
}

/** Registros de un empleado (incidencias, actas, incumplimientos, retardos, omisiones, accidentes) en un apartado. */
export function registrosEmpleadoHref(numero: string, seccion: RegistrosSeccion, origen?: string) {
  const query = new URLSearchParams({ seccion, ...(origen ? { origen } : {}) })
  return `${PLANTILLA_PATH}/empleado/${encodeURIComponent(numero)}?${query}`
}
