"use client"

import { useEffect, useState } from "react"
import { CargarCursosRapido, type EmpleadoResumen } from "@/components/content/plantilla/cargar-cursos-rapido"
import { JsonImportError } from "@/components/content/plantilla/json-import-step"
import type { Course } from "@/lib/hooks/useCapacitacion"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fetchAllRows } from "@/lib/supabase/fetchAll"

interface Referencias {
  empleados: Map<string, EmpleadoResumen>
  catalogo: Course[]
}

/** Carga de cursos tomados: captura rápida por número de empleado. */
export function CargarCursosPage({ onSaved }: { onSaved?: () => void }) {
  const [referencias, setReferencias] = useState<Referencias | null>(null)
  const [refError, setRefError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAllRows<{ id: string; numero: string | null; nombre: string }>("employees", "id, numero, nombre"),
      supabase.from("courses").select("*").order("name"),
    ]).then(([empleados, courses]) => {
      if (!active) return
      if (courses.error) throw courses.error
      const conNumero = empleados.filter(e => e.numero?.trim())
      setReferencias({
        empleados: new Map(conNumero.map(e => [e.numero!.trim(), { id: e.id, nombre: e.nombre }])),
        catalogo: (courses.data ?? []) as Course[],
      })
    }).catch(caught => {
      if (active) setRefError(describeSupabaseError(caught, "No se pudieron cargar la plantilla y el catálogo de cursos"))
    })
    return () => { active = false }
  }, [])

  if (refError) {
    return (
      <div className="max-w-3xl">
        <JsonImportError title={refError} />
      </div>
    )
  }

  return (
    <CargarCursosRapido
      empleados={referencias?.empleados ?? null}
      catalogo={referencias?.catalogo ?? []}
      loading={!referencias}
      onSaved={onSaved}
    />
  )
}
