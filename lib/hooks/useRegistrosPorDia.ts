"use client"

import { useCallback, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { type RegistroPorDia, type RegistroPorDiaConfig, type ValoresDia } from "@/lib/plantilla/registros-por-dia"
import { guardarRegistroDia } from "@/lib/plantilla/guardar-registro-dia"

/** Lectura y captura individual de registros por día. */
export function useRegistrosPorDia(config: RegistroPorDiaConfig) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchByEmpleado = useCallback(async (numeroEmpleado: string) => {
    try {
      const { data, error: dbError } = await supabase
        .from(config.tabla)
        .select(["numero_empleado, mes, dia, cantidad", config.conMinutos && "minutos", config.tipos && "tipos"].filter(Boolean).join(", "))
        .eq("numero_empleado", numeroEmpleado)
        .order("mes", { ascending: false })
        .order("dia", { ascending: true })
      if (dbError) throw dbError
      return (data ?? []) as unknown as RegistroPorDia[]
    } catch (caught) {
      setError(describeSupabaseError(caught, `No se pudieron cargar los ${config.plural}`))
      return []
    } finally {
      setLoading(false)
    }
  }, [config])

  const reloadByEmpleado = useCallback(async (numeroEmpleado: string) => {
    setLoading(true)
    setError(null)
    return fetchByEmpleado(numeroEmpleado)
  }, [fetchByEmpleado])

  const saveForEmpleadoDia = useCallback(async (
    numeroEmpleado: string,
    fecha: string,
    valores: ValoresDia,
    anterior: ValoresDia | null,
  ) => {
    setSaving(true)
    try {
      return await guardarRegistroDia(config, numeroEmpleado, fecha, valores, anterior)
    } finally {
      setSaving(false)
    }
  }, [config])

  return { loading, saving, error, fetchByEmpleado, reloadByEmpleado, saveForEmpleadoDia }
}
