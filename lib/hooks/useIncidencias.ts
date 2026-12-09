"use client"

import { useCallback, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { notify } from '@/lib/notify'
import { describeSupabaseError } from '@/lib/supabase/errors'

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/** All supported incidence categories */
export const INCIDENCIA_CATEGORIES = [
  'FALTA INJUSTIFICADA',
  'DIA FESTIVO',
  'FALTAS JUST',
  'SANCIÓN',
  'PERMISO',
  'CAMBIO TURNO',
  'INCAPACIDAD',
  'VACACIÓN',
  'TXT',
  'DESCANSO',
  'PERMISO HORAS',
] as const

export type IncidenciaCategory = (typeof INCIDENCIA_CATEGORIES)[number]

export interface IncidenciaRecord {
  id: string
  numero_empleado: string
  mes: string               // YYYY-MM format
  categoria: IncidenciaCategory
  valor: number
  notas: string | null
  created_at: string
  updated_at: string
}


// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/** YYYY-MM → "Enero 2025" */
export function formatMes(ym: string): string {
  const [y, m] = ym.split('-')
  const idx = parseInt(m, 10) - 1
  return `${MONTH_NAMES[idx] ?? m} ${y}`
}


// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

/** Lectura de las incidencias de un empleado; se escriben solo desde el Reporte diario (Reclutamiento). */
export function useIncidencias() {
  const [loading, setLoading] = useState(false)

  /** Fetch all incidencias for a given employee number */
  const fetchByEmpleado = useCallback(async (numero: string): Promise<IncidenciaRecord[]> => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('incidencias')
        .select('*')
        .eq('numero_empleado', numero)
        .order('mes', { ascending: false })
      if (error) throw new Error(error.message)
      return (data ?? []) as IncidenciaRecord[]
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudieron cargar las incidencias')
      notify.error(msg)
      return []
    } finally {
      setLoading(false)
    }
  }, [])

  return { loading, fetchByEmpleado }
}
