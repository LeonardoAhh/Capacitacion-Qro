"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { notify } from "@/lib/notify"
import {
  calcularCumplimiento,
  COLUMNAS_EMPLEADO_CUMPLIMIENTO,
  COLUMNAS_ENTREGA_CUMPLIMIENTO,
  COLUMNAS_EVALUACION_CUMPLIMIENTO,
  COLUMNAS_NUEVO_INGRESO_CUMPLIMIENTO,
  evaluacionesDelPeriodo,
  patronAnioPeriodo,
  RESUMEN_CUMPLIMIENTO_VACIO as EMPTY_RESUMEN,
  type DeptCumplimiento,
  type EmpleadoCumplimientoRow,
  type EntregaCumplimientoRow,
  type EvaluacionCumplimientoRow,
  type NuevoIngresoCumplimientoRow,
  type ResumenCumplimiento,
} from "@/lib/desempeno/cumplimiento"
import { esElegibleParaPeriodo } from "@/lib/desempeno/elegibilidad"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { cargarRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos"

export type { DeptCumplimiento, EmpleadoCumplimiento, EstatusEntrega, ResumenCumplimiento } from "@/lib/desempeno/cumplimiento"

/** Evaluaciones del periodo, en páginas para no topar con el límite de Supabase. */
async function cargarEvaluacionesDelPeriodo(periodo: string): Promise<EvaluacionCumplimientoRow[]> {
  const patron = patronAnioPeriodo(periodo)
  if (!patron) return []
  const rows: EvaluacionCumplimientoRow[] = []
  const pageSize = 1000
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("evaluaciones_desempeno")
      .select(COLUMNAS_EVALUACION_CUMPLIMIENTO)
      .ilike("periodo", patron)
      .order("id")
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    rows.push(...((data ?? []) as EvaluacionCumplimientoRow[]))
    if ((data?.length ?? 0) < pageSize) break
  }
  return evaluacionesDelPeriodo(rows, periodo)
}

// ─── Hook ───────────────────────────────────────────────────────────────────

export function useCumplimientoDesempeno(periodo: string) {
  const activePeriod = useRef(periodo)
  // Se actualiza al confirmar el render, antes de los efectos que lo leen.
  useLayoutEffect(() => { activePeriod.current = periodo })
  const requestId = useRef(0)
  const [loading, setLoading] = useState(true)
  const [loadedPeriod, setLoadedPeriod] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deptGroups, setDeptGroups] = useState<DeptCumplimiento[]>([])
  const [resumen, setResumen] = useState<ResumenCumplimiento>(EMPTY_RESUMEN)

  const cargar = useCallback(async ({ background = false }: { background?: boolean } = {}) => {
    if (!periodo) return
    // Sin setState antes del await: `loading` y `error` se leen contra el periodo cargado,
    // así que un periodo nuevo ya se ve cargando sin marcarlo aquí.
    const currentRequest = ++requestId.current
    try {
      const [empRes, nuevoRes, evaluaciones, entregaRes, recepcion] = await Promise.all([
        supabase.from("employees").select(COLUMNAS_EMPLEADO_CUMPLIMIENTO),
        supabase.from("nuevo_ingreso").select(COLUMNAS_NUEVO_INGRESO_CUMPLIMIENTO),
        cargarEvaluacionesDelPeriodo(periodo),
        supabase.from("desempeno_entregas").select(COLUMNAS_ENTREGA_CUMPLIMIENTO).eq("periodo", periodo),
        cargarRecepcionFisicos(),
      ])

      if (empRes.error) throw new Error("Error cargando empleados: " + empRes.error.message)
      if (nuevoRes.error) throw new Error("Error cargando nuevos ingresos: " + nuevoRes.error.message)
      if (entregaRes.error) throw new Error("Error cargando entregas: " + entregaRes.error.message)

      const { grupos: groups, resumen: resumenPeriodo } = calcularCumplimiento({
        periodo,
        recepcion,
        empleados: (empRes.data ?? []) as EmpleadoCumplimientoRow[],
        nuevosIngresos: (nuevoRes.data ?? []) as NuevoIngresoCumplimientoRow[],
        evaluaciones,
        entregas: (entregaRes.data ?? []) as EntregaCumplimientoRow[],
      })

      if (currentRequest !== requestId.current || activePeriod.current !== periodo) return
      setDeptGroups(groups)
      setResumen(resumenPeriodo)
      setError(null)
      setLoadedPeriod(periodo)
    } catch (e) {
      if (currentRequest !== requestId.current || activePeriod.current !== periodo) return
      const msg = describeSupabaseError(e, "No se pudo cargar el cumplimiento")
      setError(msg)
      if (!background) {
        setDeptGroups([])
        setResumen(EMPTY_RESUMEN)
        setLoadedPeriod(periodo)
      }
      notify.error(msg)
    } finally {
      if (!background && currentRequest === requestId.current && activePeriod.current === periodo) setLoading(false)
    }
  }, [periodo])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
    void cargar()
  }, [cargar])

  const marcarEntrega = useCallback(
    async (
      numero: string,
      entregada: boolean,
      opts?: { fechaEntrega?: string | null; notas?: string | null; fechaIngreso?: string | null },
    ) => {
      if (!periodo) return

      // Defensa client-side: rechazar marcado de empleados no elegibles.
      // (RLS en DB es la defensa final, pero esto evita el round-trip.)
      const elegibilidad = esElegibleParaPeriodo(opts?.fechaIngreso ?? null, periodo)
      if (elegibilidad.reglaAplica && !elegibilidad.elegible) {
        notify.error("No es elegible este semestre", { description: elegibilidad.motivo })
        return
      }

      setSaving(true)
      try {
        const payload = {
          numero_empleado: numero,
          periodo,
          entregada,
          fecha_entrega: opts?.fechaEntrega ?? (entregada ? new Date().toISOString().slice(0, 10) : null),
          notas: opts?.notas ?? null,
        }

        const { error: upErr } = await supabase
          .from("desempeno_entregas")
          .upsert(payload, { onConflict: "numero_empleado,periodo" })

        if (upErr) throw upErr

        notify.success(entregada ? "Marcada como entregada" : "Marca de entrega quitada")
        await cargar({ background: true })
      } catch (e) {
        const msg = describeSupabaseError(e, "No se pudo marcar la entrega")
        notify.error(msg)
      } finally {
        setSaving(false)
      }
    },
    [periodo, cargar],
  )

  const marcarFisico = useCallback(
    async (numero: string, fisico: boolean) => {
      if (!periodo) return
      setSaving(true)
      try {
        const { error: upErr } = await supabase
          .from("desempeno_entregas")
          .upsert(
            { numero_empleado: numero, periodo, fisico_entregado: fisico },
            { onConflict: "numero_empleado,periodo" },
          )
        if (upErr) throw upErr
        notify.success(fisico ? "Físico marcado como entregado" : "Marca de físico quitada")
        await cargar({ background: true })
      } catch (e) {
        const msg = describeSupabaseError(e, "No se pudo marcar el físico")
        notify.error(msg)
      } finally {
        setSaving(false)
      }
    },
    [periodo, cargar],
  )

  return {
    loading: loading || loadedPeriod !== periodo,
    saving,
    error: loadedPeriod === periodo ? error : null,
    deptGroups: loadedPeriod === periodo ? deptGroups : [],
    resumen: loadedPeriod === periodo ? resumen : EMPTY_RESUMEN,
    cargar,
    marcarEntrega,
    marcarFisico,
  }
}
