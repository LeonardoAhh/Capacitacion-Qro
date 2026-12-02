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

export type IncidenciaInsert = Omit<IncidenciaRecord, 'id' | 'created_at' | 'updated_at'>
export type IncidenciaUpdate = Partial<Omit<IncidenciaRecord, 'id' | 'created_at' | 'updated_at'>>

/** Shape of a single month's data for one employee (JSON import format) */
export interface IncidenciaMensual {
  numero_empleado: string
  mes: string               // YYYY-MM
  [key: string]: string | number | null | undefined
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

/** Normalize category key from JSON (case-insensitive, trim) */
function normalizeCategory(key: string): IncidenciaCategory | null {
  const normalized = key.trim().toUpperCase()
  return (INCIDENCIA_CATEGORIES as readonly string[]).includes(normalized)
    ? (normalized as IncidenciaCategory)
    : null
}

/** Máximo por categoría en un mes: no hay más días que esos. */
const MAX_VALOR_MES = 31
/** Filas por petición al cargar: una sola petición con miles de filas puede fallar a medias. */
const LOTE_IMPORTACION = 500
/** Pares empleado-mes por petición al quitar ceros (el filtro va en la URL). */
const LOTE_CEROS = 40

/** Categoría que el archivo trae en 0: si ya estaba guardada, se quita. */
export type IncidenciaCero = Pick<IncidenciaInsert, 'numero_empleado' | 'mes' | 'categoria'>

export interface IncidenciasArchivo {
  /** Solo valores mayores que 0: un 0 no se guarda (igual que la captura manual). */
  records: IncidenciaInsert[]
  zeros: IncidenciaCero[]
  /** Valores repetidos para el mismo empleado, mes y categoría: se usa el último. */
  repetidas: number
  errors: string[]
}

/** AAAA-MM real (mes 01 a 12) y no posterior al mes actual. */
function mesValido(mes: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return false
  const hoy = new Date()
  const actual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`
  return mes <= actual
}

/**
 * Lee el JSON de la carga masiva. Cada fila es un empleado-mes con una columna por categoría:
 * los valores deben ser enteros de 0 a 31; un 0 o una celda vacía significan "sin incidencia".
 */
export function parseIncidenciasJSON(raw: IncidenciaMensual[]): IncidenciasArchivo {
  const porClave = new Map<string, IncidenciaInsert>()
  const errors: string[] = []
  let repetidas = 0

  raw.forEach((rawItem, idx) => {
    const fila = idx + 1
    // Normaliza llaves: recorta espacios (ej. Excel exporta "mes " con espacio).
    const item: IncidenciaMensual = { numero_empleado: '', mes: '' }
    for (const [k, v] of Object.entries(rawItem ?? {})) item[k.trim()] = v

    const numero = String(item.numero_empleado ?? '').trim()
    const mes = String(item.mes ?? '').trim()
    if (!numero) { errors.push(`Fila ${fila}: falta numero_empleado`); return }
    if (!mesValido(mes)) { errors.push(`Fila ${fila}: mes "${mes}" no válido (AAAA-MM, de 01 a 12 y no futuro)`); return }

    for (const [key, value] of Object.entries(item)) {
      if (key === 'numero_empleado' || key === 'mes') continue
      const cat = normalizeCategory(key)
      if (!cat) { errors.push(`Fila ${fila}: categoría desconocida "${key}"`); continue }
      if (value === null || value === undefined || String(value).trim() === '') continue
      const valor = typeof value === 'number' ? value : Number(String(value).trim())
      if (!Number.isInteger(valor) || valor < 0 || valor > MAX_VALOR_MES) {
        errors.push(`Fila ${fila}: "${key}" debe ser un número entero de 0 a ${MAX_VALOR_MES} (llegó "${value}")`)
        continue
      }
      const clave = `${numero}|${mes}|${cat}`
      if (porClave.has(clave)) repetidas++
      porClave.set(clave, { numero_empleado: numero, mes, categoria: cat, valor, notas: null })
    }
  })

  const todas = [...porClave.values()]
  return {
    records: todas.filter(record => record.valor > 0),
    zeros: todas.filter(record => record.valor === 0).map(({ numero_empleado, mes, categoria }) => ({ numero_empleado, mes, categoria })),
    repetidas,
    errors,
  }
}

/** Valor de un filtro `in` de PostgREST: entre comillas, porque las categorías llevan espacios. */
const enLista = (valores: string[]) => `(${valores.map(valor => `"${valor.replace(/"/g, '\\"')}"`).join(',')})`

// ─────────────────────────────────────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────────────────────────────────────

export function useIncidencias() {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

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

  /** Fetch incidencias for a specific employee and month */
  const fetchByEmpleadoMes = useCallback(async (
    numero: string,
    mes: string,
  ): Promise<IncidenciaRecord[]> => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('incidencias')
        .select('*')
        .eq('numero_empleado', numero)
        .eq('mes', mes)
        .order('categoria')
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

  /** Upsert a single incidencia record (update if exists, insert if not) */
  const upsertRecord = useCallback(async (
    data: IncidenciaInsert,
  ): Promise<{ success: boolean; error?: string }> => {
    setSaving(true)
    try {
      // Check if record exists
      const { data: existing } = await supabase
        .from('incidencias')
        .select('id')
        .eq('numero_empleado', data.numero_empleado)
        .eq('mes', data.mes)
        .eq('categoria', data.categoria)
        .maybeSingle()

      if (existing) {
        const { error } = await supabase
          .from('incidencias')
          .update({ valor: data.valor, notas: data.notas, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('incidencias')
          .insert([data])
        if (error) throw error
      }
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo guardar la incidencia')
      notify.error(msg)
      return { success: false, error: msg }
    } finally {
      setSaving(false)
    }
  }, [])

  /**
   * Carga masiva: primero quita las categorías que el archivo trae en 0 (si estaban guardadas) y
   * luego guarda o actualiza el resto, por lotes. La clave es empleado + mes + categoría.
   */
  const importBulk = useCallback(async (
    records: IncidenciaInsert[],
    zeros: IncidenciaCero[] = [],
  ): Promise<{ success: boolean; error?: string; count: number }> => {
    setSaving(true)
    let guardados = 0
    try {
      if (records.length === 0 && zeros.length === 0) throw new Error('No hay registros para importar')

      // Ceros agrupados por empleado-mes: se borran solo esas categorías de esa persona en ese mes.
      const porEmpleadoMes = new Map<string, IncidenciaCero[]>()
      for (const cero of zeros) {
        const clave = `${cero.numero_empleado}|${cero.mes}`
        porEmpleadoMes.set(clave, [...(porEmpleadoMes.get(clave) ?? []), cero])
      }
      const grupos = [...porEmpleadoMes.values()]
      for (let inicio = 0; inicio < grupos.length; inicio += LOTE_CEROS) {
        const filtro = grupos.slice(inicio, inicio + LOTE_CEROS).map(grupo =>
          `and(numero_empleado.eq.${enLista([grupo[0].numero_empleado]).slice(1, -1)},mes.eq.${grupo[0].mes},categoria.in.${enLista(grupo.map(cero => cero.categoria))})`,
        ).join(',')
        const { error } = await supabase.from('incidencias').delete().or(filtro)
        if (error) throw error
      }

      for (let inicio = 0; inicio < records.length; inicio += LOTE_IMPORTACION) {
        const lote = records.slice(inicio, inicio + LOTE_IMPORTACION)
        const { error } = await supabase
          .from('incidencias')
          .upsert(lote, { onConflict: 'numero_empleado,mes,categoria', ignoreDuplicates: false })
        if (error) throw error
        guardados += lote.length
      }

      notify.success(`${records.length} incidencias cargadas`)
      return { success: true, count: records.length }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudieron importar las incidencias')
      // Lo que entró antes del error ya quedó guardado; volver a cargar el mismo archivo no duplica.
      notify.error(msg, guardados > 0 ? { description: `Se guardaron ${guardados} de ${records.length}. Puedes volver a cargar el mismo archivo.` } : undefined)
      return { success: false, error: msg, count: guardados }
    } finally {
      setSaving(false)
    }
  }, [])

  /** Delete a single record */
  const deleteRecord = useCallback(async (id: string): Promise<{ success: boolean }> => {
    setSaving(true)
    try {
      const { error } = await supabase.from('incidencias').delete().eq('id', id)
      if (error) throw error
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudo eliminar')
      notify.error(msg)
      return { success: false }
    } finally {
      setSaving(false)
    }
  }, [])

  /** Save all categories for a given employee+month (full replacement) */
  const saveMonth = useCallback(async (
    numero: string,
    mes: string,
    values: Record<IncidenciaCategory, number>,
    notas: Record<IncidenciaCategory, string>,
  ): Promise<{ success: boolean }> => {
    setSaving(true)
    try {
      // Delete existing month data
      const { error: deleteError } = await supabase
        .from('incidencias')
        .delete()
        .eq('numero_empleado', numero)
        .eq('mes', mes)
      if (deleteError) throw deleteError

      // Build inserts for non-zero values
      const inserts: IncidenciaInsert[] = INCIDENCIA_CATEGORIES
        .filter(cat => values[cat] > 0 || (notas[cat] && notas[cat].trim()))
        .map(cat => ({
          numero_empleado: numero,
          mes,
          categoria: cat,
          valor: values[cat] || 0,
          notas: notas[cat]?.trim() || null,
        }))

      if (inserts.length > 0) {
        const { error } = await supabase.from('incidencias').insert(inserts)
        if (error) throw error
      }

      notify.success('Incidencias guardadas')
      return { success: true }
    } catch (err) {
      const msg = describeSupabaseError(err, 'No se pudieron guardar las incidencias')
      notify.error(msg)
      return { success: false }
    } finally {
      setSaving(false)
    }
  }, [])

  return {
    loading,
    saving,
    fetchByEmpleado,
    fetchByEmpleadoMes,
    upsertRecord,
    importBulk,
    deleteRecord,
    saveMonth,
  }
}
