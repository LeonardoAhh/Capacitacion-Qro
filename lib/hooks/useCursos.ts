import { useState, useEffect, useCallback } from "react"
import { supabase } from "@/lib/supabase/client"
import { notify } from "@/lib/notify"

export interface Curso {
  id: string
  title: string
  description: string | null
  category: string | null
  duration: string | null
  instructor: string | null
  instructor_role: string | null
  company: string | null
  year: string | null
  published: boolean
  slide_count: number
  contenido_url: string | null
  candidate_view: boolean
  puestos_aplicables: string[]
  tipo: string | null
  activo: boolean
  native_course_id: string | null
  examen_url: string | null
  orden: number | null
  created_at: string | null
  updated_at: string | null
}

interface UseCursosReturn {
  cursos: Curso[]
  loading: boolean
  error: string | null
  refetch: () => void
}

async function obtenerCursos(): Promise<Curso[]> {
  const { data, error } = await supabase
    .from("cursos")
    .select("*")
    .eq("activo", true)
    .order("orden", { ascending: true, nullsFirst: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

export function useCursos(): UseCursosReturn {
  const [cursos, setCursos] = useState<Curso[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() =>
    obtenerCursos().then(
      (data) => { setCursos(data); setError(null) },
      (cause: unknown) => {
        setError(cause instanceof Error ? cause.message : String(cause))
        notify.error("No se pudieron cargar los cursos")
      },
    ).finally(() => setLoading(false)), [])

  const fetchCursos = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  useEffect(() => { void leer() }, [leer])

  return { cursos, loading, error, refetch: fetchCursos }
}
