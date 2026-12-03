"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  CATALOGO_OBJETIVOS_EVENT,
  CATALOGO_OBJETIVOS_VACIO,
  cargarCatalogoObjetivos,
  catalogoObjetivosEnCache,
  puestosHermanos,
  resolverObjetivosDePuestoId,
  type CatalogoObjetivos,
  type PuestoObjetivoMeta,
} from "@/lib/desempeno/objetivos-base"
import { getTipoDesempenoByPuesto } from "@/lib/catalogo"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { useRole } from "@/lib/hooks/useRole"
import { describeSupabaseError } from "@/lib/supabase/errors"

export type EstadoObjetivosPuesto = "propios" | "heredados" | "sin_objetivos"

export interface FilaPuestoObjetivos {
  puesto: PuestoObjetivoMeta
  tipo: string
  cantidad: number
  estado: EstadoObjetivosPuesto
  anioFuente: number | null
}

/**
 * Estado del catálogo de objetivos SMART en /objetivos, leído desde Supabase (`position_objectives`).
 * Mantiene el año activo, la lista de puestos con su estado de objetivos y el puesto abierto en detalle.
 */
export function useObjectivesCatalog() {
  const { canEdit } = useRole()
  const { catalogo: catalogoOrg } = useCatalogoOrganizacional()
  const anioActual = new Date().getFullYear()

  const [catalogo, setCatalogo] = useState<CatalogoObjetivos>(() => catalogoObjetivosEnCache() ?? CATALOGO_OBJETIVOS_VACIO)
  const [loading, setLoading] = useState(() => !catalogoObjetivosEnCache())
  const [error, setError] = useState<string | null>(null)
  const [anio, setAnio] = useState<number>(anioActual)
  const [aniosExtra, setAniosExtra] = useState<number[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const montado = useRef(true)

  const leer = useCallback(async (forzar = false) => {
    try {
      const data = await cargarCatalogoObjetivos(forzar)
      if (!montado.current) return
      setCatalogo(data)
      setError(null)
    } catch (cause) {
      if (montado.current) {
        setError(describeSupabaseError(cause, "No se pudieron cargar los objetivos"))
      }
    } finally {
      if (montado.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    montado.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer solo actualiza estado despues del await.
    void leer(false)
    const onCambio = () => { void leer(true) }
    window.addEventListener(CATALOGO_OBJETIVOS_EVENT, onCambio)
    return () => {
      montado.current = false
      window.removeEventListener(CATALOGO_OBJETIVOS_EVENT, onCambio)
    }
  }, [leer])

  const aniosDisponibles = useMemo(() => {
    const set = new Set<number>([...catalogo.anios, anioActual, anioActual + 1, anio, ...aniosExtra])
    return Array.from(set).sort((a, b) => a - b)
  }, [catalogo.anios, anioActual, anio, aniosExtra])

  const registrarAnio = useCallback((nuevoAnio: number) => {
    setAniosExtra(prev => (prev.includes(nuevoAnio) ? prev : [...prev, nuevoAnio]))
    setAnio(nuevoAnio)
  }, [])

  const departamentos = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const p of catalogo.puestos) {
      if (!mapa.has(p.department_id)) mapa.set(p.department_id, p.department_name)
    }
    return Array.from(mapa.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [catalogo.puestos])

  const filas = useMemo<FilaPuestoObjetivos[]>(() => {
    return catalogo.puestos.map(puesto => {
      const res = resolverObjetivosDePuestoId(catalogo, puesto.id, anio)
      const tipo = puesto.tipo_desempeno ?? getTipoDesempenoByPuesto(puesto.name, catalogoOrg)
      const estado: EstadoObjetivosPuesto = res.filas.length === 0
        ? "sin_objetivos"
        : res.heredado
          ? "heredados"
          : "propios"
      return {
        puesto,
        tipo,
        cantidad: res.filas.length,
        estado,
        anioFuente: res.anioFuente,
      }
    })
  }, [catalogo, anio, catalogoOrg])

  const selectedPuesto = useMemo(
    () => (selectedId ? catalogo.puestos.find(p => p.id === selectedId) ?? null : null),
    [catalogo.puestos, selectedId],
  )

  const resolucion = useMemo(
    () => resolverObjetivosDePuestoId(catalogo, selectedPuesto?.id ?? null, anio),
    [catalogo, selectedPuesto, anio],
  )

  const selectedTipo = useMemo(
    () => (selectedPuesto ? (selectedPuesto.tipo_desempeno ?? getTipoDesempenoByPuesto(selectedPuesto.name, catalogoOrg)) : null),
    [selectedPuesto, catalogoOrg],
  )

  const hermanos = useMemo(
    () => (selectedPuesto ? puestosHermanos(catalogo.puestos, selectedPuesto) : []),
    [catalogo.puestos, selectedPuesto],
  )

  const conteoPorAnio = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const porAnio of Object.values(catalogo.porPuestoId)) {
      for (const [anioKey, lista] of Object.entries(porAnio)) {
        if (lista.length > 0) {
          const y = Number(anioKey)
          counts[y] = (counts[y] ?? 0) + 1
        }
      }
    }
    return counts
  }, [catalogo.porPuestoId])

  return {
    canEdit,
    catalogo,
    loading,
    error,
    recargar: () => {
      setLoading(true)
      void leer(true)
    },
    anio,
    setAnio,
    aniosDisponibles,
    registrarAnio,
    conteoPorAnio,
    departamentos,
    filas,
    selectedId,
    setSelectedId,
    selectedPuesto,
    selectedTipo,
    resolucion,
    hermanos,
  }
}

export type ObjectivesCatalogContext = ReturnType<typeof useObjectivesCatalog>
