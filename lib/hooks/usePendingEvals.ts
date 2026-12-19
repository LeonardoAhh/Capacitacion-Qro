"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { daysFromToday, type TipoContrato } from "@/lib/hooks/useNuevoIngreso"
import { notify } from "@/lib/notify"
import { normalizeDepartamento } from "@/lib/catalogo"
import type { HitoNuevoIngreso } from "@/lib/desempeno/hitos-nuevo-ingreso"
import { pendingEvalStatus, type PendingEvalStatus } from "@/lib/desempeno/pending-status"

export { pendingEvalStatus }
export type { PendingEvalStatus }

export type EvalPeriodo = "1er Mes" | "2° Mes" | "3er Mes"

export interface PendingEvalEntry {
  periodo: EvalPeriodo
  numeroEvaluacion: HitoNuevoIngreso
  fecha: string
  diasDiff: number
}

/** One record per employee, with all pending evals grouped */
export interface EmployeePending {
  dbId: string
  numero: string | null
  nombre: string
  departamento: string | null
  area: string | null
  turno: string | null
  fecha_ingreso: string | null
  termino_contrato: string | null
  tipo_contrato: TipoContrato
  rg_rec_048: "Pendiente" | "Entregado"
  fecha_vencimiento_rg: string | null
  rg_dias_diff: number | null
  evals: PendingEvalEntry[]
  /** true if any evaluation is outside its allowed application window. */
  hasVencida: boolean
  /** Sus 3 evaluaciones calificadas y el RG-REC-048 entregado: falta pasarlo a indeterminado. */
  listoIndeterminado: boolean
}

export interface DeptGroup {
  departamento: string
  items: EmployeePending[]
}

export function usePendingEvals(
  filterDepartamentos?: string[] | null,
  enabled = true,
  options?: { silent?: boolean; conListos?: boolean },
) {
  const silent = options?.silent ?? false
  // Solo /pendientes los quiere: avisos, búsqueda y mensajes para compartir siguen viendo solo lo pendiente.
  const conListos = options?.conListos ?? false
  const [loading, setLoading] = useState(enabled)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deptGroups, setDeptGroups] = useState<DeptGroup[]>([])
  const [totalEmployees, setTotalEmployees] = useState(0)
  const [totalVencidas, setTotalVencidas] = useState(0)
  const [totalProximas, setTotalProximas] = useState(0)
  const requestId = useRef(0)

  const departmentKey = JSON.stringify(filterDepartamentos?.length
    ? filterDepartamentos.map(normalizeDepartamento).sort()
    : null)

  const load = useCallback(async (showSkeleton: boolean) => {
    const currentRequest = ++requestId.current
    if (showSkeleton) {
      setLoading(true)
      setRefreshing(false)
    }
    else setRefreshing(true)
    try {
      const COLS = [
        "id",
        "numero",
        "nombre",
        "departamento",
        "area",
        "turno",
        "fecha_ingreso",
        "termino_contrato",
        "tipo_contrato",
        "rg_rec_048",
        "fecha_vencimiento_rg",
        "eval_1_fecha",
        "eval_1_calificacion",
        "eval_2_fecha",
        "eval_2_calificacion",
        "eval_3_fecha",
        "eval_3_calificacion",
      ].join(", ")

      const { data, error } = await supabase
        .from("nuevo_ingreso")
        .select(COLS)
        .order("nombre")

      if (error) throw new Error(error.message)

      const registros = (data ?? []) as unknown as Array<{
        id: string
        numero: string | null
        nombre: string
        departamento: string | null
        area: string | null
        turno: string | null
        fecha_ingreso: string | null
        termino_contrato: string | null
        tipo_contrato: string | null
        rg_rec_048: "Pendiente" | "Entregado"
        fecha_vencimiento_rg: string | null
        eval_1_fecha: string | null
        eval_1_calificacion: number | null
        eval_2_fecha: string | null
        eval_2_calificacion: number | null
        eval_3_fecha: string | null
        eval_3_calificacion: number | null
      }>

      // Filtro opcional para vistas administrativas; RLS delimita a evaluadores.
      const deptFiltro = JSON.parse(departmentKey) as string[] | null
      const registrosScope = deptFiltro
        ? registros.filter((r) => deptFiltro.includes(normalizeDepartamento(r.departamento)))
        : registros

      // Build one EmployeePending per employee (only if they have pending evals)
      const employeeMap = new Map<string, EmployeePending>()
      let vencidasCount = 0
      let proximasCount = 0

      for (const r of registrosScope) {
        // Empleados con contrato indeterminado ya no requieren evaluaciones de nuevo ingreso
        if (r.tipo_contrato === "Indeterminado") continue

        const evalDefs: [string | null, number | null, EvalPeriodo, HitoNuevoIngreso][] = [
          [r.eval_1_fecha, r.eval_1_calificacion, "1er Mes", 1],
          [r.eval_2_fecha, r.eval_2_calificacion, "2° Mes", 2],
          [r.eval_3_fecha, r.eval_3_calificacion, "3er Mes", 3],
        ]

        const pendingEvals: PendingEvalEntry[] = []
        for (const [fecha, cal, periodo, numeroEvaluacion] of evalDefs) {
          if (!fecha || cal != null) continue
          const diff = daysFromToday(fecha)
          if (diff === null) continue
          pendingEvals.push({ periodo, numeroEvaluacion, fecha, diasDiff: diff })
          
          const status = pendingEvalStatus(diff, numeroEvaluacion)
          if (status === "vencidas") vencidasCount++
          else if (status === "proximas") proximasCount++
        }

        const rgDiff = r.fecha_vencimiento_rg ? daysFromToday(r.fecha_vencimiento_rg) : null
        const isRgPending = r.rg_rec_048 === "Pendiente"

        const listo = !isRgPending && evalDefs.every(([, cal]) => cal != null)
        if (pendingEvals.length === 0 && !isRgPending && !(conListos && listo)) continue

        employeeMap.set(r.id, {
          dbId: r.id,
          numero: r.numero,
          nombre: r.nombre,
          departamento: r.departamento,
          area: r.area,
          turno: r.turno,
          fecha_ingreso: r.fecha_ingreso,
          termino_contrato: r.termino_contrato,
          // Los indeterminados ya se saltaron arriba: aquí todos siguen a prueba.
          tipo_contrato: "A prueba",
          rg_rec_048: r.rg_rec_048,
          fecha_vencimiento_rg: r.fecha_vencimiento_rg,
          rg_dias_diff: rgDiff,
          evals: pendingEvals.sort((a, b) =>
            b.numeroEvaluacion - a.numeroEvaluacion || a.diasDiff - b.diasDiff
          ),
          hasVencida: pendingEvals.some((e) => pendingEvalStatus(e.diasDiff, e.numeroEvaluacion) === "vencidas"),
          listoIndeterminado: listo,
        })
      }

      // Group by departamento
      const deptMap = new Map<string, EmployeePending[]>()
      for (const emp of employeeMap.values()) {
        const key = emp.departamento ?? "Sin departamento"
        if (!deptMap.has(key)) deptMap.set(key, [])
        deptMap.get(key)!.push(emp)
      }

      const groups: DeptGroup[] = Array.from(deptMap.entries())
        .map(([departamento, items]) => ({
          departamento,
          // Vencidas first, then by name
          items: items.sort((a, b) => {
            if (a.hasVencida !== b.hasVencida) return a.hasVencida ? -1 : 1
            return a.nombre.localeCompare(b.nombre, "es")
          }),
        }))
        .sort((a, b) => a.departamento.localeCompare(b.departamento, "es"))

      if (currentRequest !== requestId.current) return
      setError(null)
      setDeptGroups(groups)
      setTotalEmployees(employeeMap.size)
      setTotalVencidas(vencidasCount)
      setTotalProximas(proximasCount)
    } catch (err) {
      if (currentRequest !== requestId.current) return
      console.error("usePendingEvals:", err)
      const message = describeSupabaseError(err, "No se pudieron cargar las evaluaciones pendientes")
      setError(message)
      if (!silent) notify.error(message)
    } finally {
      if (currentRequest === requestId.current) {
        if (showSkeleton) setLoading(false)
        else setRefreshing(false)
      }
    }
  }, [departmentKey, silent, conListos])

  const cargar = useCallback(() => load(false), [load])

  // Al deshabilitarse, el estado se limpia durante el render; el efecto solo descarta la respuesta en curso.
  const [estabaHabilitado, setEstabaHabilitado] = useState(enabled)
  if (estabaHabilitado !== enabled) {
    setEstabaHabilitado(enabled)
    if (!enabled) {
      setLoading(false)
      setRefreshing(false)
      setError(null)
      setDeptGroups([])
      setTotalEmployees(0)
      setTotalVencidas(0)
      setTotalProximas(0)
    }
  }

  useEffect(() => {
    if (!enabled) {
      requestId.current += 1
      return
    }
    let cancelled = false
    queueMicrotask(() => { if (!cancelled) void load(true) })
    return () => { cancelled = true }
  }, [enabled, load])

  return { loading, refreshing, error, deptGroups, totalEmployees, totalVencidas, totalProximas, cargar }
}
