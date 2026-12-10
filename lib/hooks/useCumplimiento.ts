"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { cargarCursosTomados, type CursoTomado } from "@/lib/capacitacion/cursos-tomados"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { APROBADO_MIN } from "@/lib/capacitacion/utils"
import { cargarMetas } from "@/lib/reclutamiento/parametros"

export interface DeptCumplimiento {
  departamento: string
  asignados: number
  aprobados: number
  reprobados: number
  pendientes: number
  pct: number
}

interface PositionRow { id: string; name: string; department_id: string }
interface PositionCourseRow { position_id: string; course_id: string }
interface EmployeeRow { id: string; nombre: string; puesto: string | null; departamento: string | null; fecha_ingreso: string | null }
interface EmployeeCourseRow { employee_id: string; course_id: string | null; calificacion: number | null }
export interface DepartmentRow { id: string; name: string }

export interface ComplianceSourceData {
  departments: DepartmentRow[]
  positions: PositionRow[]
  positionCourses: PositionCourseRow[]
  employees: EmployeeRow[]
  employeeCourses: EmployeeCourseRow[]
}

/** Cumplimiento desglosado por puesto dentro de un departamento concreto (usa los datos ya cargados). */
export function cumplimientoPorPuesto(sourceData: ComplianceSourceData | null, departamento: string): DeptCumplimiento[] {
  if (!sourceData) return []
  const target = departamento.toLowerCase().trim()
  const { departments, positions, positionCourses, employees, employeeCourses } = sourceData

  const deptId = departments.find(d => d.name.toLowerCase().trim() === target)?.id
  if (!deptId) return []

  const posByName = new Map<string, PositionRow>()
  for (const p of positions) {
    if (p.department_id === deptId) posByName.set(p.name.toLowerCase().trim(), p)
  }

  const posCourseMap = new Map<string, Set<string>>()
  for (const pc of positionCourses) {
    if (!posCourseMap.has(pc.position_id)) posCourseMap.set(pc.position_id, new Set())
    posCourseMap.get(pc.position_id)!.add(pc.course_id)
  }

  const empCourseMap = new Map<string, Map<string, number | null>>()
  for (const ec of employeeCourses) {
    if (!ec.course_id) continue
    if (!empCourseMap.has(ec.employee_id)) empCourseMap.set(ec.employee_id, new Map())
    empCourseMap.get(ec.employee_id)!.set(ec.course_id, ec.calificacion)
  }

  const posAccum = new Map<string, { label: string; asignados: number; aprobados: number; reprobados: number; pendientes: number }>()
  for (const emp of employees) {
    if (!emp.puesto || !emp.departamento) continue
    if (emp.departamento.toLowerCase().trim() !== target) continue
    const pos = posByName.get(emp.puesto.toLowerCase().trim())
    if (!pos) continue
    const required = posCourseMap.get(pos.id)
    if (!required || required.size === 0) continue

    const taken = empCourseMap.get(emp.id) ?? new Map()
    if (!posAccum.has(pos.id)) {
      posAccum.set(pos.id, { label: pos.name.trim(), asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 })
    }
    const acc = posAccum.get(pos.id)!
    for (const courseId of required) {
      acc.asignados++
      const cal = taken.get(courseId)
      if (cal === undefined) acc.pendientes++
      else if (cal !== null && cal >= APROBADO_MIN) acc.aprobados++
      else acc.reprobados++
    }
  }

  return Array.from(posAccum.values())
    .map(v => ({
      departamento: v.label,
      asignados: v.asignados,
      aprobados: v.aprobados,
      reprobados: v.reprobados,
      pendientes: v.pendientes,
      pct: v.asignados > 0 ? Math.round((v.aprobados / v.asignados) * 100) : 0,
    }))
    .filter(d => d.asignados > 0)
    .sort((a, b) => b.pct - a.pct)
}


export function colorPct(pct: number, meta: number, alerta: number): string {
  if (pct >= meta) return "hsl(var(--success))"
  if (pct >= alerta) return "hsl(var(--warning))"
  return "hsl(var(--destructive))"
}

export function textColorPct(pct: number, meta: number, alerta: number): string {
  if (pct >= meta) return "text-success"
  if (pct >= alerta) return "text-warning-deep"
  return "text-destructive"
}

export const COLORS_CUMPLIMIENTO = {
  aprobado: "hsl(var(--success))",
  reprobado: "hsl(var(--destructive))",
  pendiente: "hsl(var(--warning))",
}

export function useCumplimiento() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [departments, setDepartments] = useState<DepartmentRow[]>([])
  const [totalAsignados, setTotalAsignados] = useState(0)
  const [totalAprobados, setTotalAprobados] = useState(0)
  const [totalEmpleados, setTotalEmpleados] = useState(0)
  const [totalEmpleadosConPuesto, setTotalEmpleadosConPuesto] = useState(0)
  const [deptData, setDeptData] = useState<DeptCumplimiento[]>([])
  const [sourceData, setSourceData] = useState<ComplianceSourceData | null>(null)
  const [meta, setMeta] = useState(0)
  const [alerta, setAlerta] = useState(0)
  const requestIdRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => { mountedRef.current = false }
  }, [])

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() => {
    const currentRequest = ++requestIdRef.current
    return Promise.all([
      fetchAllRows<DepartmentRow>("departments", "id, name"),
      fetchAllRows<PositionRow>("positions", "id, name, department_id"),
      fetchAllRows<PositionCourseRow>("position_courses", "position_id, course_id"),
      fetchAllRows<EmployeeRow>("employees", "id, nombre, puesto, departamento, fecha_ingreso"),
      // Descarga compartida con Cursos impartidos y Horas; aquí solo los de la plantilla actual.
      cargarCursosTomados().then(filas => filas.filter((fila): fila is CursoTomado & EmployeeCourseRow => Boolean(fila.employee_id))),
      cargarMetas(),
    ])
      .then(([depts, positions, posCourses, employees, empCourses, metas]) => {
        if (!mountedRef.current || currentRequest !== requestIdRef.current) return
        setMeta(metas.meta_capacitacion)
        setAlerta(metas.alerta_capacitacion)
        setDepartments(depts.sort((a, b) => a.name.localeCompare(b.name)))

        const deptNameToId = new Map<string, string>()
        for (const d of depts) deptNameToId.set(d.name.toLowerCase().trim(), d.id)

        const posKey = (name: string, deptId: string) => `${name.toLowerCase().trim()}|${deptId}`
        const posMap = new Map<string, string>()
        for (const p of positions) posMap.set(posKey(p.name, p.department_id), p.id)

        const posCourseMap = new Map<string, Set<string>>()
        for (const pc of posCourses) {
          if (!posCourseMap.has(pc.position_id)) posCourseMap.set(pc.position_id, new Set())
          posCourseMap.get(pc.position_id)!.add(pc.course_id)
        }

        const empCourseMap = new Map<string, Map<string, number | null>>()
        for (const ec of empCourses) {
          if (!ec.course_id) continue
          if (!empCourseMap.has(ec.employee_id)) empCourseMap.set(ec.employee_id, new Map())
          empCourseMap.get(ec.employee_id)!.set(ec.course_id, ec.calificacion)
        }

        const deptAccum = new Map<string, { asignados: number; aprobados: number; reprobados: number; pendientes: number }>()

        let gAsignados = 0, gAprobados = 0, gConPuesto = 0

        for (const emp of employees) {
          if (!emp.puesto || !emp.departamento) continue
          const deptId = deptNameToId.get(emp.departamento.toLowerCase().trim())
          if (!deptId) continue
          const posId = posMap.get(posKey(emp.puesto, deptId))
          if (!posId) continue
          const requiredCourses = posCourseMap.get(posId)
          if (!requiredCourses || requiredCourses.size === 0) continue

          gConPuesto++
          const taken = empCourseMap.get(emp.id) ?? new Map()
          const deptName = emp.departamento.trim()

          if (!deptAccum.has(deptName))
            deptAccum.set(deptName, { asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 })
          const acc = deptAccum.get(deptName)!

          for (const courseId of requiredCourses) {
            gAsignados++; acc.asignados++
            const cal = taken.get(courseId)
            if (cal === undefined) { acc.pendientes++ }
            else if (cal !== null && cal >= APROBADO_MIN) { gAprobados++; acc.aprobados++ }
            else { acc.reprobados++ }
          }
        }

        setTotalEmpleados(employees.length)
        setTotalEmpleadosConPuesto(gConPuesto)
        setTotalAsignados(gAsignados)
        setTotalAprobados(gAprobados)
        setSourceData({
          departments: depts,
          positions,
          positionCourses: posCourses,
          employees,
          employeeCourses: empCourses,
        })

        const deptArr: DeptCumplimiento[] = Array.from(deptAccum.entries())
          .map(([departamento, v]) => ({
            departamento, ...v,
            pct: v.asignados > 0 ? Math.round((v.aprobados / v.asignados) * 100) : 0,
          }))
          .filter((d) => d.asignados > 0)
          .sort((a, b) => b.pct - a.pct)

        setDeptData(deptArr)
      })
      .catch((err: unknown) => {
        if (!mountedRef.current || currentRequest !== requestIdRef.current) return
        console.error("Cumplimiento error:", err instanceof Error ? err.message : JSON.stringify(err))
        setError(describeSupabaseError(err, "No se pudo cargar el cumplimiento"))
      })
      .finally(() => {
        if (mountedRef.current && currentRequest === requestIdRef.current) {
          setLoading(false)
        }
      })
  }, [])

  const cargar = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  useEffect(() => { void leer() }, [leer])

  return {
    loading, error, departments, deptData,
    totalAsignados, totalAprobados,
    totalEmpleados, totalEmpleadosConPuesto,
    sourceData, meta, alerta, cargar,
  }
}
