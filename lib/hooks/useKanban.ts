"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import {
  KANBAN_COLUMNS_SELECT, type DatosTarjeta, type KanbanEstado, type KanbanMiembro, type KanbanTablero, type KanbanTarjeta,
} from "@/lib/kanban"

const TABLA = "kanban_tarjetas"

/** Campos que se pueden cambiar desde el tablero (formulario y acciones rápidas). */
export type CambiosTarjeta = Partial<DatosTarjeta & Pick<KanbanTarjeta, "bloqueo_motivo">>

function upsert<T extends { id: string }>(list: T[], tarjeta: T): T[] {
  return list.some(item => item.id === tarjeta.id)
    ? list.map(item => item.id === tarjeta.id ? tarjeta : item)
    : [...list, tarjeta]
}

/**
 * Tablero compartido: carga inicial, integrantes y cambios en tiempo real de
 * cualquier persona del equipo. Las mutaciones actualizan el estado con la fila
 * que devuelve la base de datos (incluye autoría y fechas de cambio). Cada tablero
 * (el general o el de Reclutamiento) solo ve y crea sus propias tarjetas.
 */
export function useKanban(tablero: KanbanTablero = "general") {
  const [tarjetas, setTarjetas] = useState<KanbanTarjeta[]>([])
  const [miembros, setMiembros] = useState<KanbanMiembro[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Última lista conocida, para revertir un movimiento optimista.
  const tarjetasRef = useRef(tarjetas)
  // Tarjetas borradas aquí que siguen en pantalla mientras su animación termina (ver `quitar`).
  const borrandoRef = useRef(new Set<string>())
  // Se actualiza al confirmar el render, antes de los efectos que lo leen.
  useLayoutEffect(() => { tarjetasRef.current = tarjetas })
  const requestIdRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // Solo cambia el estado después del await; `cargar` marca antes la carga.
  const leer = useCallback(async () => {
    const currentRequest = ++requestIdRef.current
    const [tarjetasResult, miembrosResult] = await Promise.all([
      supabase.from(TABLA).select(KANBAN_COLUMNS_SELECT).eq("tablero", tablero).order("created_at"),
      supabase.rpc("kanban_miembros", { p_tablero: tablero }),
    ])
    if (!mountedRef.current || currentRequest !== requestIdRef.current) return
    const fallo = tarjetasResult.error ?? miembrosResult.error
    if (fallo) {
      setError(describeSupabaseError(fallo, "No se pudo cargar el tablero"))
    } else {
      setTarjetas((tarjetasResult.data ?? []) as unknown as KanbanTarjeta[])
      setMiembros(((miembrosResult.data ?? []) as KanbanMiembro[])
        .sort((left, right) => left.nombre.localeCompare(right.nombre, "es")))
    }
    setLoading(false)
  }, [tablero])

  const cargar = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  useEffect(() => {
    let active = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer solo cambia el estado después de un await; el análisis no lo distingue.
    void leer()

    const channel = supabase
      .channel(`kanban_tarjetas_${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLA }, payload => {
        if (!active) return
        // Los borrados solo traen el id; si no es de este tablero, el filtro de abajo no encuentra nada.
        if (payload.eventType !== "DELETE" && (payload.new as KanbanTarjeta).tablero !== tablero) return
        if (payload.eventType === "DELETE") {
          const id = (payload.old as { id?: string }).id
          // El borrado propio lo quita `quitar` al terminar la animación de su tarjeta.
          if (id && !borrandoRef.current.has(id)) setTarjetas(current => current.filter(tarjeta => tarjeta.id !== id))
          return
        }
        setTarjetas(current => upsert(current, payload.new as KanbanTarjeta))
      })
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [leer, tablero])

  /** Devuelve la tarjeta creada (p. ej. para abrir su ficha). */
  const crear = useCallback(async (datos: DatosTarjeta): Promise<KanbanTarjeta> => {
    const { data, error: dbError } = await supabase.from(TABLA).insert({ ...datos, tablero }).select(KANBAN_COLUMNS_SELECT).single()
    if (dbError) throw new Error(describeSupabaseError(dbError, "No se pudo crear la tarjeta"))
    const creada = data as unknown as KanbanTarjeta
    setTarjetas(current => upsert(current, creada))
    return creada
  }, [tablero])

  const actualizar = useCallback(async (id: string, datos: CambiosTarjeta) => {
    const { data, error: dbError } = await supabase.from(TABLA).update(datos).eq("id", id)
      .select(KANBAN_COLUMNS_SELECT).single()
    if (dbError) throw new Error(describeSupabaseError(dbError, "No se pudo guardar la tarjeta"))
    setTarjetas(current => upsert(current, data as unknown as KanbanTarjeta))
  }, [])

  /** Movimiento optimista: la tarjeta cambia de columna al instante y se revierte si falla. */
  const mover = useCallback(async (id: string, estado: KanbanEstado) => {
    const anterior = tarjetasRef.current.find(tarjeta => tarjeta.id === id)?.estado
    if (!anterior || anterior === estado) return
    setTarjetas(current => current.map(tarjeta => tarjeta.id === id ? { ...tarjeta, estado } : tarjeta))
    try {
      await actualizar(id, { estado })
    } catch (cause) {
      setTarjetas(current => current.map(tarjeta => tarjeta.id === id ? { ...tarjeta, estado: anterior } : tarjeta))
      throw cause
    }
  }, [actualizar])

  /** Borra en la base; la tarjeta sigue en pantalla para su animación hasta llamar a `quitar`. */
  const eliminar = useCallback(async (id: string) => {
    borrandoRef.current.add(id)
    const { error: dbError } = await supabase.from(TABLA).delete().eq("id", id)
    if (dbError) {
      borrandoRef.current.delete(id)
      throw new Error(describeSupabaseError(dbError, "No se pudo eliminar la tarjeta"))
    }
  }, [])

  /** Quita del tablero una tarjeta ya borrada (al terminar la animación de su tarjeta). */
  const quitar = useCallback((id: string) => {
    borrandoRef.current.delete(id)
    setTarjetas(current => current.filter(tarjeta => tarjeta.id !== id))
  }, [])

  return {
    tarjetas, miembros, loading, error, recargar: cargar,
    crear, actualizar, mover, eliminar, quitar,
  }
}
