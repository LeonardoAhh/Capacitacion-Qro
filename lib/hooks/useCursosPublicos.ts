import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { notify } from '@/lib/notify'
import { describeSupabaseError } from "@/lib/supabase/errors"

export interface CursoPublico {
  id: string
  nombre: string
  descripcion: string | null
  url: string
  imagen_url: string | null
  activo: boolean
  orden: number
  created_at: string
}

export type CursoPublicoInput = Omit<CursoPublico, 'id' | 'created_at'>

async function obtenerCursosPublicos(soloActivos: boolean): Promise<CursoPublico[]> {
  let query = supabase
    .from('cursos_publicos')
    .select('*')
    .order('orden', { ascending: true })
    .order('created_at', { ascending: true })
  if (soloActivos) query = query.eq('activo', true)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

export function useCursosPublicos(soloActivos = false) {
  const [cursos, setCursos] = useState<CursoPublico[]>([])
  const [loading, setLoading] = useState(true)

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() =>
    obtenerCursosPublicos(soloActivos).then(
      setCursos,
      (e: unknown) => notify.error(describeSupabaseError(e, 'No se pudieron cargar los cursos')),
    ).finally(() => setLoading(false)), [soloActivos])

  const fetchCursos = useCallback(() => {
    setLoading(true)
    return leer()
  }, [leer])

  // Al cambiar el filtro, se vuelve a mostrar la carga (durante el render, sin efecto).
  const [cargadoPara, setCargadoPara] = useState(soloActivos)
  if (cargadoPara !== soloActivos) {
    setCargadoPara(soloActivos)
    setLoading(true)
  }
  useEffect(() => { void leer() }, [leer])

  const crear = useCallback(async (input: CursoPublicoInput) => {
    const { error: err } = await supabase.from('cursos_publicos').insert(input)
    if (err) throw err
    await fetchCursos()
  }, [fetchCursos])

  const actualizar = useCallback(async (id: string, input: Partial<CursoPublicoInput>) => {
    const { error: err } = await supabase
      .from('cursos_publicos')
      .update(input)
      .eq('id', id)
    if (err) throw err
    await fetchCursos()
  }, [fetchCursos])

  const eliminar = useCallback(async (id: string) => {
    const { error: err } = await supabase
      .from('cursos_publicos')
      .delete()
      .eq('id', id)
    if (err) throw err
    await fetchCursos()
  }, [fetchCursos])

  return { cursos, loading, refetch: fetchCursos, crear, actualizar, eliminar }
}
