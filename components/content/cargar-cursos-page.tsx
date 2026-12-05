"use client"

import { useMemo } from "react"
import { CargarCursosRapido } from "@/components/content/plantilla/cargar-cursos-rapido"
import type { Course, Employee } from "@/lib/hooks/useCapacitacion"

/**
 * Carga de cursos tomados: captura rápida por número de empleado. Usa la plantilla y el catálogo
 * que Plantilla ya tiene en memoria (no los vuelve a descargar).
 */
export function CargarCursosPage({ employees, courses, loading, onSaved }: {
  employees: readonly Employee[]
  courses: Course[]
  loading: boolean
  onSaved?: () => void
}) {
  const empleados = useMemo(
    () => new Map(employees.flatMap(e => e.numero?.trim() ? [[e.numero.trim(), { id: e.id, nombre: e.nombre }] as const] : [])),
    [employees],
  )
  return <CargarCursosRapido empleados={loading ? null : empleados} catalogo={courses} loading={loading} onSaved={onSaved} />
}
