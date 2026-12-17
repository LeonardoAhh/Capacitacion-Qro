"use client"

import { useState, useCallback, useEffect } from "react"
import { supabase } from "@/lib/supabase/client"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"

/** Opción múltiple (A, B o C) o abierta (se escribe la respuesta; la guía es `respuesta_esperada`). */
export type TipoPregunta = "opcion" | "abierta"

export interface PreguntaExamen {
  id: string
  departamento: string
  pregunta: string
  tipo: TipoPregunta
  opcion_a: string | null
  opcion_b: string | null
  opcion_c: string | null
  respuesta_correcta: "a" | "b" | "c" | null
  respuesta_esperada: string | null
  /** Puestos (positions.id) donde aplica; vacío = general del departamento. */
  puestos: string[]
  created_at: string
}

export type PreguntaInsert = Omit<PreguntaExamen, "id" | "created_at">
export type PreguntaUpdate = Partial<PreguntaInsert>

/** Pregunta con sus puestos (tabla preguntas_examen_puestos) en `puestos`. */
export const PREGUNTA_SELECT = "*, preguntas_examen_puestos(position_id)"

type FilaPregunta = Omit<PreguntaExamen, "puestos"> & { preguntas_examen_puestos?: { position_id: string }[] | null }

export function aPregunta({ preguntas_examen_puestos, ...fila }: FilaPregunta): PreguntaExamen {
  return { ...fila, tipo: fila.tipo ?? "opcion", puestos: (preguntas_examen_puestos ?? []).map(p => p.position_id) }
}

/** Columnas de la pregunta: las de su tipo y, en el otro, null (así lo pide la base). */
function columnas({ puestos: _puestos, ...pregunta }: PreguntaUpdate) {
  if (pregunta.tipo === "abierta") return { ...pregunta, opcion_a: null, opcion_b: null, opcion_c: null, respuesta_correcta: null }
  if (pregunta.tipo === "opcion") return { ...pregunta, respuesta_esperada: null }
  return pregunta
}

/** Deja los puestos de una pregunta como `puestos`: borra los de antes y agrega los nuevos. */
async function guardarPuestos(preguntaId: string, puestos: readonly string[]) {
  const { error: borrar } = await supabase.from("preguntas_examen_puestos").delete().eq("pregunta_id", preguntaId)
  if (borrar) throw borrar
  if (puestos.length === 0) return
  const { error: agregar } = await supabase.from("preguntas_examen_puestos")
    .insert(puestos.map(position_id => ({ pregunta_id: preguntaId, position_id })))
  if (agregar) throw agregar
}

/** Puesto que se puede ligar a una pregunta (positions con el nombre de su departamento). */
export interface PuestoExamen {
  id: string
  nombre: string
  departamento: string
}

/** Puestos del catálogo para ligar preguntas; se leen una vez al abrir el Banco. */
export function usePuestosExamen() {
  const [puestos, setPuestos] = useState<PuestoExamen[]>([])
  useEffect(() => {
    let activo = true
    void supabase.from("positions").select("id, name, department:departments(name)").order("name").then(({ data, error: err }) => {
      if (!activo) return
      if (err) return notify.error(describeSupabaseError(err, "No se pudieron cargar los puestos"))
      const filas = (data ?? []) as unknown as { id: string; name: string; department: { name: string } | null }[]
      setPuestos(filas.map(f => ({ id: f.id, nombre: f.name, departamento: f.department?.name ?? "" })))
    })
    return () => { activo = false }
  }, [])
  return puestos
}

export function useExamenes() {
  const [preguntas, setPreguntas] = useState<PreguntaExamen[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /** Busca por texto, por departamento o por ambos; sin ninguno, la lista queda vacía. */
  const buscar = useCallback(async (term: string, departamento?: string) => {
    const texto = term.trim()
    if (!texto && !departamento) {
      setPreguntas([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      let query = supabase.from("preguntas_examen").select(PREGUNTA_SELECT)
      if (texto) query = query.or(`pregunta.ilike.%${texto}%,departamento.ilike.%${texto}%,opcion_a.ilike.%${texto}%,opcion_b.ilike.%${texto}%,opcion_c.ilike.%${texto}%,respuesta_esperada.ilike.%${texto}%`)
      // Sin comodines: el departamento coincide completo, sin distinguir mayúsculas.
      if (departamento) query = query.ilike("departamento", departamento)
      const { data, error: err } = await query
        .order("departamento")
        .order("created_at", { ascending: false })
      if (err) throw err
      setPreguntas(((data ?? []) as FilaPregunta[]).map(aPregunta))
    } catch (e: unknown) {
      setError(describeSupabaseError(e, "No se pudieron buscar las preguntas"))
      notify.error("No se pudieron buscar las preguntas")
    } finally {
      setLoading(false)
    }
  }, [])

  const crear = useCallback(async (pregunta: PreguntaInsert) => {
    const { data, error: err } = await supabase
      .from("preguntas_examen")
      .insert(columnas(pregunta))
      .select()
      .single()
    if (err) throw err
    await guardarPuestos(data.id, pregunta.puestos)
    const nueva = aPregunta({ ...data, preguntas_examen_puestos: pregunta.puestos.map(position_id => ({ position_id })) })
    setPreguntas((prev) => [nueva, ...prev])
    return nueva
  }, [])

  const actualizar = useCallback(async (id: string, cambios: PreguntaUpdate) => {
    const { data, error: err } = await supabase
      .from("preguntas_examen")
      .update(columnas(cambios))
      .eq("id", id)
      .select(PREGUNTA_SELECT)
      .single()
    if (err) throw err
    if (cambios.puestos) await guardarPuestos(id, cambios.puestos)
    const fila = data as FilaPregunta
    const actualizada = aPregunta(cambios.puestos ? { ...fila, preguntas_examen_puestos: cambios.puestos.map(position_id => ({ position_id })) } : fila)
    setPreguntas((prev) => prev.map((p) => (p.id === id ? actualizada : p)))
    return actualizada
  }, [])

  const eliminar = useCallback(async (id: string) => {
    const { error: err } = await supabase
      .from("preguntas_examen")
      .delete()
      .eq("id", id)
    if (err) throw err
    // La tabla anima la fila con "Pregunta eliminada" y luego la quita con `quitar`.
  }, [])

  /** Quita del banco cargado una pregunta ya borrada (al terminar la animación de su fila). */
  const quitar = useCallback((id: string) => {
    setPreguntas((prev) => prev.filter((p) => p.id !== id))
  }, [])

  const contarTotal = useCallback(async () => {
    const { count, error: err } = await supabase
      .from("preguntas_examen")
      .select("*", { count: "exact", head: true })
    if (err) return 0
    return count ?? 0
  }, [])

  const normalizarDepartamentos = useCallback(async () => {
    // Trae todas las preguntas y actualiza las que tengan departamento en minúsculas
    const { data, error: err } = await supabase
      .from("preguntas_examen")
      .select("id, departamento")
    if (err) throw err
    const filas = (data ?? []) as { id: string; departamento: string }[]
    const aActualizar = filas.filter((f) => f.departamento !== f.departamento.toUpperCase())
    await Promise.all(
      aActualizar.map((f) =>
        supabase
          .from("preguntas_examen")
          .update({ departamento: f.departamento.toUpperCase() })
          .eq("id", f.id)
      )
    )
    return aActualizar.length
  }, [])

  return { preguntas, loading, error, buscar, crear, actualizar, eliminar, quitar, contarTotal, normalizarDepartamentos }
}
