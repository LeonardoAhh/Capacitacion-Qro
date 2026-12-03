"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { ALL_DEPARTMENTS } from "@/lib/constants/filters"

/** Un mes con los cursos de cada año (clave "2026") y su tendencia ("2026_trend"). */
export type MonthlyPoint = { month: string } & Record<string, number | string>

interface Department { id: string; name: string }

const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
/** Los tres últimos años, terminando en el actual: en enero entra el año nuevo solo. */
const ANIO_ACTUAL = new Date().getFullYear()
export const YEARS: readonly string[] = [ANIO_ACTUAL - 2, ANIO_ACTUAL - 1, ANIO_ACTUAL].map(String)
const CHART_START_DATE = `${YEARS[0]}-01-01`
const CHART_END_DATE = `${Number(YEARS[YEARS.length - 1]) + 1}-01-01`

/** Del más antiguo al actual; el actual lleva el tono principal de la paleta de gráficas. */
const COLORES_POR_ANTIGUEDAD = ["hsl(var(--chart-3))", "hsl(var(--chart-2))", "hsl(var(--chart-1))"]
export const COLORS_CHART: Record<string, string> = Object.fromEntries(YEARS.map((year, index) => [year, COLORES_POR_ANTIGUEDAD[index]]))

function linearTrend(values: number[]): number[] {
  const n = values.length
  const xs = values.map((_, i) => i)
  const sumX = xs.reduce((a, b) => a + b, 0)
  const sumY = values.reduce((a, b) => a + b, 0)
  const sumXY = xs.reduce((s, x, i) => s + x * values[i], 0)
  const sumX2 = xs.reduce((s, x) => s + x * x, 0)
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)
  const intercept = (sumY - slope * sumX) / n
  return xs.map(x => Math.max(0, Math.round((slope * x + intercept) * 10) / 10))
}

/** Cada curso guarda el departamento del empleado: cuenta aunque el empleado ya se haya borrado. */
interface CourseRow { course_id: string | null; raw_course_name: string; fecha_aplicacion: string | null; departamento_empleado: string | null }

const normalizeDept = (value: string | null | undefined) => (value ?? "").trim().toLocaleLowerCase("es-MX")

/** Cursos únicos por mes y año, con su tendencia lineal. */
function buildChart(rows: CourseRow[]): { points: MonthlyPoint[]; totals: { year: string; total: number }[] } {
  const grid: Record<string, Record<number, Set<string>>> = {}
  for (const y of YEARS) {
    grid[y] = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i, new Set<string>()]))
  }

  for (const r of rows) {
    if (!r.fecha_aplicacion) continue
    const parts = r.fecha_aplicacion.split("-")
    if (parts.length !== 3) continue
    const year = parts[0]
    const month = parseInt(parts[1], 10) - 1
    if (!grid[year] || month < 0 || month > 11) continue
    grid[year][month].add(r.course_id ?? r.raw_course_name.trim().toUpperCase())
  }

  const rawValues: Record<string, number[]> = {}
  for (const y of YEARS) rawValues[y] = MONTHS.map((_, i) => grid[y][i].size)

  const trends: Record<string, number[]> = {}
  for (const y of YEARS) trends[y] = linearTrend(rawValues[y])

  return {
    points: MONTHS.map((label, i): MonthlyPoint => ({
      month: label,
      ...Object.fromEntries(YEARS.flatMap(y => [[y, rawValues[y][i]], [`${y}_trend`, trends[y][i]]])),
    })),
    totals: YEARS.map(y => ({ year: y, total: rawValues[y].reduce((s, v) => s + v, 0) })),
  }
}

/**
 * Carga una vez los cursos del periodo (con el departamento de quien lo tomó);
 * cambiar de departamento filtra en memoria, sin volver a consultar.
 */
export function useCapacitacionChart() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [selectedDept, setSelectedDept] = useState<string>(ALL_DEPARTMENTS)
  const [rows, setRows] = useState<CourseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() => {
    const currentRequest = ++requestIdRef.current
    return Promise.all([
      supabase.from("departments").select("id, name").order("name"),
      fetchAllRows<CourseRow>((from, to) =>
        supabase
          .from("employee_courses")
          .select("course_id, raw_course_name, fecha_aplicacion, departamento_empleado")
          .not("fecha_aplicacion", "is", null)
          .gte("fecha_aplicacion", CHART_START_DATE)
          .lt("fecha_aplicacion", CHART_END_DATE)
          .range(from, to),
      ),
    ])
      .then(([deptResult, courseRows]) => {
        if (deptResult.error) throw deptResult.error
        if (currentRequest !== requestIdRef.current) return
        setDepartments(deptResult.data ?? [])
        setRows(courseRows)
      })
      .catch((err: unknown) => {
        if (currentRequest !== requestIdRef.current) return
        console.error("Chart error:", err instanceof Error ? err.message : JSON.stringify(err))
        setError(describeSupabaseError(err, "No se pudieron cargar los cursos impartidos"))
      })
      .finally(() => {
        if (currentRequest === requestIdRef.current) setLoading(false)
      })
  }, [])

  const loadData = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  useEffect(() => {
    void leer()
    // Al desmontar, la respuesta en curso se descarta (el contador vive en el ref, no en un nodo).
    const requestId = requestIdRef
    return () => { requestId.current++ }
  }, [leer])

  const { points: chartData, totals: yearTotals } = useMemo(() => {
    if (selectedDept === ALL_DEPARTMENTS) return buildChart(rows)
    const deptName = normalizeDept(departments.find(d => d.id === selectedDept)?.name)
    return buildChart(rows.filter(r => normalizeDept(r.departamento_empleado) === deptName))
  }, [rows, departments, selectedDept])

  return {
    loading, error, departments, selectedDept, setSelectedDept,
    chartData, yearTotals,
    refresh: () => void loadData(),
  }
}
