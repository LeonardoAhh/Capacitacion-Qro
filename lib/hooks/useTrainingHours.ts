"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { supabase } from "@/lib/supabase/client"
import { cargarCursosTomados } from "@/lib/capacitacion/cursos-tomados"
import { describeSupabaseError } from "@/lib/supabase/errors"

export interface TrainingHoursMonthStat {
  month: number
  hours: number
  uniqueEmployees: number
  uniqueCourses: number
  inductionCourses: number
}

export interface TrainingHoursYearStat {
  year: string
  totalHours: number
  uniqueEmployees: number
  avgHoursPerEmployee: number
  courseTakings: number
  coursesWithDuration: number
  months: TrainingHoursMonthStat[]
}

export interface TrainingHoursStats {
  loading: boolean
  error: string | null
  years: TrainingHoursYearStat[]
  totalCoursesInCatalog: number
  coursesWithDurationCount: number
  refresh: () => void
}


export function useTrainingHours(): TrainingHoursStats {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [years, setYears] = useState<TrainingHoursYearStat[]>([])
  const [totalCoursesInCatalog, setTotalCoursesInCatalog] = useState(0)
  const [coursesWithDurationCount, setCoursesWithDurationCount] = useState(0)
  const requestIdRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // Solo cambia el estado después del primer await; `load` marca antes la carga.
  const leer = useCallback(async () => {
    const currentRequest = ++requestIdRef.current
    try {
      const currentYear = new Date().getFullYear()
      const { data: coursesData, error: coursesError } = await supabase
        .from("courses")
        .select("id, duration_hours, tipo")
      if (coursesError) throw coursesError

      const allCourses = coursesData ?? []
      const durationMap = new Map<string, number>()
      const courseTypeMap = new Map<string, string>()
      for (const c of allCourses) {
        if (c.duration_hours != null && Number(c.duration_hours) > 0) {
          durationMap.set(c.id as string, Number(c.duration_hours))
          if (c.tipo) courseTypeMap.set(c.id as string, c.tipo as string)
        }
      }
      if (!mountedRef.current || currentRequest !== requestIdRef.current) return
      setTotalCoursesInCatalog(allCourses.length)
      setCoursesWithDurationCount(durationMap.size)

      if (durationMap.size === 0) {
        setYears([])
        return
      }

      // Descarga compartida con Cumplimiento y Cursos impartidos: aquí, cursos con duración de los
      // últimos 3 años. Un empleado borrado ya no tiene employee_id: se identifica por el número.
      const desde = `${currentYear - 2}-01-01`
      const hasta = `${currentYear + 1}-01-01`
      const allRows = (await cargarCursosTomados())
        .filter(r => r.course_id && durationMap.has(r.course_id) && r.fecha_aplicacion && r.fecha_aplicacion >= desde && r.fecha_aplicacion < hasta)
        .map(r => ({ employee_id: r.employee_id ?? `numero:${r.numero_empleado ?? ""}`, course_id: r.course_id as string, fecha_aplicacion: r.fecha_aplicacion as string }))

      const grouped = new Map<string, {
        totalHours: number
        emps: Set<string>
        takings: number
        courses: Set<string>
        monthCourses: Map<number, Set<string>>
        monthHours: Map<number, number>
        monthEmps: Map<number, Set<string>>
      }>()
      for (const r of allRows) {
        const year = r.fecha_aplicacion.slice(0, 4)
        if (!/^\d{4}$/.test(year)) continue
        const month = parseInt(r.fecha_aplicacion.slice(5, 7), 10)
        const hours = durationMap.get(r.course_id) ?? 0
        if (!grouped.has(year)) {
          grouped.set(year, {
            totalHours: 0,
            emps: new Set(),
            takings: 0,
            courses: new Set(),
            monthCourses: new Map(),
            monthHours: new Map(),
            monthEmps: new Map(),
          })
        }
        const g = grouped.get(year)!
        g.totalHours += hours
        g.emps.add(r.employee_id)
        g.courses.add(r.course_id)
        g.takings += 1

        if (!g.monthCourses.has(month)) {
          g.monthCourses.set(month, new Set())
        }
        g.monthCourses.get(month)!.add(r.course_id)
        g.monthHours.set(month, (g.monthHours.get(month) ?? 0) + hours)
        if (!g.monthEmps.has(month)) {
          g.monthEmps.set(month, new Set())
        }
        g.monthEmps.get(month)!.add(r.employee_id)
      }

      const allowedYears = [String(currentYear - 2), String(currentYear - 1), String(currentYear)]

      const stats: TrainingHoursYearStat[] = Array.from(grouped.entries())
        .filter(([year]) => allowedYears.includes(year))
        .map(([year, g]) => {
          const months: TrainingHoursMonthStat[] = []
          for (let m = 1; m <= 12; m++) {
            const monthCourseSet = g.monthCourses.get(m)
            let indCount = 0
            if (monthCourseSet) {
              for (const cid of monthCourseSet) {
                const t = courseTypeMap.get(cid)
                if (t && t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("induccion")) {
                  indCount++
                }
              }
            }
            months.push({
              month: m,
              hours: Math.round((g.monthHours.get(m) ?? 0) * 100) / 100,
              uniqueEmployees: g.monthEmps.get(m)?.size ?? 0,
              uniqueCourses: monthCourseSet?.size ?? 0,
              inductionCourses: indCount,
            })
          }

          return {
            year,
            totalHours: Math.round(g.totalHours * 100) / 100,
            uniqueEmployees: g.emps.size,
            avgHoursPerEmployee: g.emps.size > 0 ? Math.round((g.totalHours / g.emps.size) * 100) / 100 : 0,
            courseTakings: g.takings,
            coursesWithDuration: g.courses.size,
            months,
          }
        })
        .sort((a, b) => a.year.localeCompare(b.year))

      if (!mountedRef.current || currentRequest !== requestIdRef.current) return
      setYears(stats)
    } catch (err) {
      if (!mountedRef.current || currentRequest !== requestIdRef.current) return
      console.error("training hours error:", err instanceof Error ? err.message : JSON.stringify(err))
      setError(describeSupabaseError(err, "No se pudieron cargar las horas de capacitación"))
    } finally {
      if (mountedRef.current && currentRequest === requestIdRef.current) {
        setLoading(false)
      }
    }
  }, [])

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- leer solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void leer() }, [leer])

  return {
    loading,
    error,
    years,
    totalCoursesInCatalog,
    coursesWithDurationCount,
    refresh: load,
  }
}
