import { normalizeDepartamento } from "@/lib/catalogos/organizacion"

/**
 * Zonas de lockers de la planta: cada una numera los suyos (el 123 de Calidad no es el 123 de
 * Almacén). Producción tiene una zona para hombres y otra para mujeres, y Mantenimiento las comparte:
 * se elige por el género del empleado en Plantilla (no por el corte de playera, que los unisex no tienen).
 * Los demás departamentos no usan locker.
 */
export const ZONAS_LOCKER = ["Producción Hombres", "Producción Mujeres", "Calidad", "Almacén", "Taller de moldes"] as const
export type ZonaLocker = (typeof ZONAS_LOCKER)[number]

// "produccion": se elige Hombres o Mujeres según el género del empleado.
const ZONA_POR_DEPARTAMENTO: Record<string, ZonaLocker | "produccion"> = {
  produccion: "produccion",
  mantenimiento: "produccion",
  calidad: "Calidad",
  almacen: "Almacén",
  "taller de moldes": "Taller de moldes",
}

/** Si el departamento tiene lockers (con o sin acentos). */
export const usaLocker = (departamento: string | null | undefined) => normalizeDepartamento(departamento) in ZONA_POR_DEPARTAMENTO

/**
 * Zona de lockers del empleado; null si su departamento no usa locker o, en Producción y
 * Mantenimiento, si aún no tiene género en Plantilla.
 */
export function zonaLocker(departamento: string | null | undefined, genero: string | null | undefined): ZonaLocker | null {
  const zona = ZONA_POR_DEPARTAMENTO[normalizeDepartamento(departamento)]
  if (zona !== "produccion") return zona ?? null
  return genero === "Hombre" ? "Producción Hombres" : genero === "Mujer" ? "Producción Mujeres" : null
}

/** Por qué no se le puede dar locker, o null si sí se puede. */
export function motivoSinZona(departamento: string | null | undefined, genero: string | null | undefined): string | null {
  if (!usaLocker(departamento)) return "Su departamento no usa locker"
  if (!zonaLocker(departamento, genero)) return "Falta su género en Plantilla para saber su zona"
  return null
}
