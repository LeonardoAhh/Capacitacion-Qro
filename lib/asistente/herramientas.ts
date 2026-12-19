import "server-only"

import { canAccessRoute, ROLE_POLICIES, type AppRole } from "@/lib/constants/roles"
import { inicioSemana, semanaIso, sumarDias } from "@/lib/fechas"
import {
  INCUMPLIMIENTOS_CONFIG, isValidDate, MAX_CANTIDAD, OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG, TIPOS_OMISION_MARCAJE,
  type RegistroPorDiaConfig,
} from "@/lib/plantilla/registros-por-dia"
import { clavePuesto } from "@/lib/catalogos/organizacion"
import { getNextBirthday, getTodayInTimeZone } from "@/lib/cumpleanos"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import { CUMPLIMIENTO_PATH, DNC_PATH, EXAMENES_PATH, HR_BIRTHDAYS_PATH, HR_DASHBOARD_PATH, HR_EMPLOYEES_PATH, PLAN_ANUAL_PATH, PLANTILLA_PATH, PROMOCIONES_PATH, SAFETY_REPORTS_PATH, TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"
import type { TipoExportacionAsistente, TipoIncidenciaAsistente } from "./conocimiento"
import { recuperarGuiaRelevante } from "./guia-indexada"
import { leerMetas } from "@/lib/metas"
import { UMBRAL_CALIFICACION_APROBATORIA } from "@/lib/types/desempeno"

/** Tablero de una tarjeta como lo ve el usuario. */
const nombreTablero = (tablero: string | null) => tablero === "reclutamiento" ? "Reclutamiento › Kanban" : "Kanban"
import {
  agregarAccion,
  APROBADO_MIN,
  diasEntre,
  fechaHoyIso,
  leerTodas,
  normalizar,
  rutaPermitida,
  sumarDiasIso,
  type GeminiFunctionDeclaration,
  type ToolContext,
  type ToolDefinition,
} from "./consultas/base"
import { cumplimientoEvaluaciones } from "./consultas/cumplimiento-evaluaciones"
import { buscarCursos, cursosParecidos } from "./consultas/cursos"
import { mapaDeTomados } from "./consultas/capacitacion-base"
import { herramientasMetricasCapacitacion } from "./consultas/metricas-capacitacion"
import { herramientasPlaneacionCapacitacion } from "./consultas/planeacion-capacitacion"
import { herramientasAnalisisAvanzado } from "./consultas/analisis-avanzado"
import { explicarPersona } from "./consultas/explicar-persona"
import { herramientasDelTema, HERRAMIENTAS_CON_TEMA } from "./temas-herramientas"
import { revisarDatos } from "./consultas/revisar-datos"
import { herramientasLockersUniformes } from "./consultas/lockers-uniformes"
import { herramientasReclutamiento } from "./consultas/reclutamiento"
import { herramientasOperacionDiaria } from "./consultas/operacion-diaria"

export type { GeminiFunctionDeclaration, GeminiSchemaProperty, ToolContext } from "./consultas/base"


const PLAZO_DIAS: Record<string, number> = { "correccion inmediata": 0, "1 semana": 7, "15 dias": 15 }

/** Fecha límite de un hallazgo: fecha detectada más los días de su plazo. */
const fechaLimiteHallazgo = (fecha: string | null, plazo: string | null): string | null => {
  if (!fecha || !plazo) return null
  const dias = PLAZO_DIAS[normalizar(plazo)]
  return dias === undefined ? null : sumarDiasIso(fecha, dias)
}

/** Calcula el lunes ISO (YYYY-MM-DD) para una semana y año ISO dados (o la semana actual si se omiten). */
function lunesSemanaIso(semana?: number, anio?: number): { lunes: string; semana: number; anio: number } {
  const hoyIso = fechaHoyIso()
  const [yH, mH, dH] = hoyIso.split("-").map(Number)
  const hoyDate = new Date(Date.UTC(yH, mH - 1, dH))
  const dayNum = hoyDate.getUTCDay() || 7
  const juevesActual = new Date(hoyDate.getTime())
  juevesActual.setUTCDate(juevesActual.getUTCDate() + 4 - dayNum)
  const anioActual = juevesActual.getUTCFullYear()
  const inicioAnio = new Date(Date.UTC(anioActual, 0, 1))
  const semanaActual = Math.ceil(((juevesActual.getTime() - inicioAnio.getTime()) / 86400000 + 1) / 7)

  const targetAnio = anio ?? anioActual
  const targetSemana = semana ?? semanaActual
  const jan4 = new Date(Date.UTC(targetAnio, 0, 4))
  const jan4Day = jan4.getUTCDay() || 7
  const lunes1 = new Date(Date.UTC(targetAnio, 0, 4 - (jan4Day - 1)))
  lunes1.setUTCDate(lunes1.getUTCDate() + (targetSemana - 1) * 7)
  return {
    lunes: lunes1.toISOString().slice(0, 10),
    semana: targetSemana,
    anio: targetAnio,
  }
}

const TOOL_REGISTRY: readonly ToolDefinition[] = [
  {
    declaration: {
      name: "resumen_plantilla",
      description:
        "Consulta conteos en vivo de empleados activos, puestos y departamentos. Opcionalmente filtra por un departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: {
            type: "STRING",
            description: "Nombre opcional del departamento a consultar (ej. Almacén, Producción, Calidad).",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""
      const [employees, positions] = await Promise.all([
        leerTodas<{ departamento: string | null; puesto: string | null }>(supabase, "employees", "departamento, puesto"),
        leerTodas<{ id: string; name: string; activo: boolean }>(supabase, "positions", "id, name, activo"),
      ])

      const puestosActivos = positions.filter(p => p.activo !== false).length

      if (depFiltro) {
        const target = normalizar(depFiltro)
        const delDepto = employees.filter(e => e.departamento && normalizar(e.departamento).includes(target))
        const porPuesto = new Map<string, number>()
        for (const emp of delDepto) {
          const key = emp.puesto?.trim() || "Sin puesto"
          porPuesto.set(key, (porPuesto.get(key) ?? 0) + 1)
        }
        return {
          departamento_buscado: depFiltro,
          empleados_activos: delDepto.length,
          puestos: Array.from(porPuesto.entries())
            .map(([puesto, cantidad]) => ({ puesto, cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad)
            .slice(0, 25),
        }
      }

      const porDepto = new Map<string, number>()
      for (const emp of employees) {
        const key = emp.departamento?.trim() || "Sin departamento"
        porDepto.set(key, (porDepto.get(key) ?? 0) + 1)
      }
      return {
        total_empleados_activos: employees.length,
        total_puestos_activos: puestosActivos,
        por_departamento: Array.from(porDepto.entries())
          .map(([departamento, empleados]) => ({ departamento, empleados }))
          .sort((a, b) => b.empleados - a.empleados),
      }
    },
  },
  {
    declaration: {
      name: "resumen_capacitacion",
      description:
        "Calcula en vivo el cumplimiento de cursos requeridos (aprobados, reprobados, pendientes y porcentaje vs meta). Puede filtrarse por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: {
            type: "STRING",
            description: "Departamento opcional para ver su cumplimiento y desglose por puesto.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_DASHBOARD_PATH) || canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const { meta_capacitacion: metaCapacitacion } = await leerMetas(supabase)
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""
      const [depts, positions, posCourses, employees, empCourses] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ id: string; puesto: string | null; departamento: string | null }>(supabase, "employees", "id, puesto, departamento"),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(supabase, "employee_courses", "employee_id, course_id, calificacion"),
      ])

      const deptIdByKey = new Map<string, { id: string; name: string }>()
      for (const d of depts) deptIdByKey.set(normalizar(d.name), d)

      const posMap = new Map<string, { id: string; name: string }>()
      for (const p of positions) posMap.set(`${normalizar(p.name)}|${p.department_id}`, p)

      const reqByPos = new Map<string, Set<string>>()
      for (const pc of posCourses) {
        const set = reqByPos.get(pc.position_id) ?? new Set<string>()
        set.add(pc.course_id)
        reqByPos.set(pc.position_id, set)
      }

      // La mejor calificación de cada persona en cada curso, igual en todas las consultas.
      const takenByEmp = mapaDeTomados(empCourses)

      const targetDept = depFiltro
        ? Array.from(deptIdByKey.values()).find(d => normalizar(d.name).includes(normalizar(depFiltro)))
        : null

      if (depFiltro && !targetDept) {
        return { error: `No se encontró un departamento que coincida con "${depFiltro}".` }
      }

      type Acc = { label: string; asignados: number; aprobados: number; reprobados: number; pendientes: number }
      const buckets = new Map<string, Acc>()
      let asignados = 0
      let aprobados = 0
      let reprobados = 0
      let pendientes = 0

      for (const emp of employees) {
        if (!emp.puesto || !emp.departamento) continue
        const dept = deptIdByKey.get(normalizar(emp.departamento))
        if (!dept) continue
        if (targetDept && dept.id !== targetDept.id) continue

        const pos = posMap.get(`${normalizar(emp.puesto)}|${dept.id}`)
        if (!pos) continue
        const required = reqByPos.get(pos.id)
        if (!required || required.size === 0) continue

        const bucketKey = targetDept ? pos.id : dept.id
        const bucketLabel = targetDept ? pos.name : dept.name
        const acc = buckets.get(bucketKey) ?? { label: bucketLabel, asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 }
        buckets.set(bucketKey, acc)

        const taken = takenByEmp.get(emp.id)
        for (const courseId of required) {
          asignados += 1
          acc.asignados += 1
          const cal = taken?.get(courseId)
          if (cal === undefined) {
            pendientes += 1
            acc.pendientes += 1
          } else if (cal !== null && cal >= APROBADO_MIN) {
            aprobados += 1
            acc.aprobados += 1
          } else {
            reprobados += 1
            acc.reprobados += 1
          }
        }
      }

      const pct = asignados > 0 ? Math.round((aprobados / asignados) * 100) : 0
      const detalle = Array.from(buckets.values())
        .map(b => ({
          nombre: b.label,
          porcentaje: b.asignados > 0 ? Math.round((b.aprobados / b.asignados) * 100) : 0,
          aprobados: b.aprobados,
          reprobados: b.reprobados,
          pendientes: b.pendientes,
          asignados: b.asignados,
        }))
        .sort((a, b) => b.pendientes - a.pendientes)

      return {
        alcance: targetDept ? targetDept.name : "Global",
        meta_porcentaje: metaCapacitacion,
        porcentaje: pct,
        asignados,
        aprobados,
        reprobados,
        pendientes,
        desglose: targetDept ? detalle.slice(0, 15) : detalle,
      }
    },
  },
  {
    declaration: {
      name: "consultar_curso",
      description:
        "Consulta un curso específico por nombre (o el ranking de cursos con más pendientes si no se indica nombre): cuántos empleados activos lo requieren, cuántos lo aprobaron, reprobaron o faltan de tomarlo, desglose por departamento y lista de pendientes.",
      parameters: {
        type: "OBJECT",
        properties: {
          curso: {
            type: "STRING",
            description: "Nombre completo o parcial del curso (ej. Inducción a la empresa, 5S, LOTO). Si se omite, lista los cursos con más personal pendiente.",
          },
          departamento: {
            type: "STRING",
            description: "Departamento opcional para acotar los resultados y la lista de pendientes.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, HR_DASHBOARD_PATH),
    execute: async (args, { supabase }) => {
      const cursoFiltro = typeof args.curso === "string" ? args.curso.trim() : ""
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""

      // Con un curso, primero se ubica en el catálogo y solo se leen sus registros: los de todos
      // los cursos son la tabla más grande y no hacen falta.
      const courses = await leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name")
      const buscados = cursoFiltro ? buscarCursos(courses, cursoFiltro) : []
      if (cursoFiltro && buscados.length === 0) {
        return {
          error: `No se encontró un curso que coincida con "${cursoFiltro}".`,
          cursos_parecidos: cursosParecidos(courses, cursoFiltro).map(c => c.name),
        }
      }
      const idsBuscados = buscados.slice(0, 5).map(c => c.id)
      const [depts, positions, posCourses, employees, empCourses] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ id: string; numero: string | null; nombre: string; puesto: string | null; departamento: string | null }>(
          supabase,
          "employees",
          "id, numero, nombre, puesto, departamento",
        ),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(
          supabase,
          "employee_courses",
          "employee_id, course_id, calificacion",
          idsBuscados.length
            ? t => t.select("employee_id, course_id, calificacion").in("course_id", idsBuscados)
            : undefined,
        ),
      ])

      const deptByKey = new Map(depts.map(d => [normalizar(d.name), d]))
      const posByKey = new Map(positions.map(p => [`${normalizar(p.name)}|${p.department_id}`, p]))
      const reqByPos = new Map<string, Set<string>>()
      for (const pc of posCourses) {
        const set = reqByPos.get(pc.position_id) ?? new Set<string>()
        set.add(pc.course_id)
        reqByPos.set(pc.position_id, set)
      }

      // La mejor calificación de cada persona en cada curso, igual en todas las consultas.
      const takenByEmp = mapaDeTomados(empCourses)

      const targetDept = depFiltro
        ? depts.find(d => normalizar(d.name).includes(normalizar(depFiltro)))
        : null
      if (depFiltro && !targetDept) {
        return { error: `No se encontró un departamento que coincida con "${depFiltro}".` }
      }

      const resolverEmpleados = () => {
        const result: Array<{ emp: (typeof employees)[number]; deptName: string; required: Set<string> }> = []
        for (const emp of employees) {
          if (!emp.puesto || !emp.departamento) continue
          const dept = deptByKey.get(normalizar(emp.departamento))
          if (!dept) continue
          if (targetDept && dept.id !== targetDept.id) continue
          const pos = posByKey.get(`${normalizar(emp.puesto)}|${dept.id}`)
          if (!pos) continue
          const required = reqByPos.get(pos.id)
          if (!required || required.size === 0) continue
          result.push({ emp, deptName: dept.name, required })
        }
        return result
      }

      const activosConReqs = resolverEmpleados()

      if (!cursoFiltro) {
        const stats = new Map<string, { nombre: string; asignados: number; aprobados: number; reprobados: number; pendientes: number }>()
        const courseById = new Map(courses.map(c => [c.id, c.name]))
        for (const { emp, required } of activosConReqs) {
          const taken = takenByEmp.get(emp.id)
          for (const cid of required) {
            const acc = stats.get(cid) ?? { nombre: courseById.get(cid) ?? "Curso", asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 }
            acc.asignados += 1
            const cal = taken?.get(cid)
            if (cal === undefined) acc.pendientes += 1
            else if (cal !== null && cal >= APROBADO_MIN) acc.aprobados += 1
            else acc.reprobados += 1
            stats.set(cid, acc)
          }
        }
        const ranking = Array.from(stats.values())
          .map(s => ({
            ...s,
            faltan_aprobar: s.pendientes + s.reprobados,
            porcentaje: s.asignados > 0 ? Math.round((s.aprobados / s.asignados) * 100) : 0,
          }))
          .sort((a, b) => b.faltan_aprobar - a.faltan_aprobar)
          .slice(0, 15)

        return {
          alcance: targetDept ? targetDept.name : "Global",
          total_cursos_catalogo: courses.length,
          cursos_con_mas_pendientes: ranking,
        }
      }

      const matches = buscados.slice(0, 5)

      const analizarCurso = (course: { id: string; name: string }, incluirLista: boolean) => {
        let asignados = 0
        let aprobados = 0
        let reprobados = 0
        let pendientes = 0
        const porDepto = new Map<string, { asignados: number; aprobados: number; reprobados: number; pendientes: number }>()
        const listaPendientes: Array<{ numero: string | null; nombre: string; departamento: string; puesto: string | null; estado: "pendiente" | "reprobado" }> = []

        for (const { emp, deptName, required } of activosConReqs) {
          if (!required.has(course.id)) continue
          asignados += 1
          const dAcc = porDepto.get(deptName) ?? { asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 }
          dAcc.asignados += 1
          const cal = takenByEmp.get(emp.id)?.get(course.id)
          if (cal === undefined) {
            pendientes += 1
            dAcc.pendientes += 1
            if (incluirLista && listaPendientes.length < 25) {
              listaPendientes.push({ numero: emp.numero, nombre: emp.nombre, departamento: deptName, puesto: emp.puesto, estado: "pendiente" })
            }
          } else if (cal !== null && cal >= APROBADO_MIN) {
            aprobados += 1
            dAcc.aprobados += 1
          } else {
            reprobados += 1
            dAcc.reprobados += 1
            if (incluirLista && listaPendientes.length < 25) {
              listaPendientes.push({ numero: emp.numero, nombre: emp.nombre, departamento: deptName, puesto: emp.puesto, estado: "reprobado" })
            }
          }
          porDepto.set(deptName, dAcc)
        }

        return {
          curso: course.name,
          alcance: targetDept ? targetDept.name : "Global",
          total_asignados: asignados,
          aprobados,
          pendientes_sin_tomar: pendientes,
          reprobados,
          faltan_aprobar: pendientes + reprobados,
          porcentaje_cumplimiento: asignados > 0 ? Math.round((aprobados / asignados) * 100) : 0,
          por_departamento: Array.from(porDepto.entries())
            .map(([departamento, acc]) => ({
              departamento,
              asignados: acc.asignados,
              aprobados: acc.aprobados,
              pendientes: acc.pendientes,
              reprobados: acc.reprobados,
            }))
            .sort((a, b) => (b.pendientes + b.reprobados) - (a.pendientes + a.reprobados)),
          ...(incluirLista ? { muestra_pendientes: listaPendientes } : {}),
        }
      }

      if (matches.length === 1) {
        return analizarCurso(matches[0], true)
      }
      return {
        coincidencias: buscados.length,
        resultados: matches.map(c => analizarCurso(c, false)),
      }
    },
  },
  {
    declaration: {
      name: "consultar_puesto",
      description:
        "Consulta un puesto activo por nombre (y departamento opcional): empleados activos en ese puesto, lista completa de cursos requeridos y cantidad de objetivos SMART configurados.",
      parameters: {
        type: "OBJECT",
        properties: {
          puesto: {
            type: "STRING",
            description: "Nombre del puesto (ej. Operador A, Almacenista B, Auxiliar de Calidad).",
          },
          departamento: {
            type: "STRING",
            description: "Departamento opcional si el nombre existe en varios departamentos.",
          },
        },
        required: ["puesto"],
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const puestoFiltro = typeof args.puesto === "string" ? args.puesto.trim() : ""
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""
      if (!puestoFiltro) return { error: "Indica el nombre del puesto a consultar." }

      const [positions, depts, posCourses, courses, employees] = await Promise.all([
        leerTodas<{ id: string; name: string; department_id: string; activo: boolean }>(supabase, "positions", "id, name, department_id, activo"),
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
        leerTodas<{ puesto: string | null; departamento: string | null }>(supabase, "employees", "puesto, departamento"),
      ])

      const deptName = new Map(depts.map(d => [d.id, d.name]))
      const courseName = new Map(courses.map(c => [c.id, c.name]))
      const claveBuscada = clavePuesto(puestoFiltro)

      const matches = positions
        .filter(p => p.activo !== false)
        .filter(p => clavePuesto(p.name) === claveBuscada || normalizar(p.name).includes(normalizar(puestoFiltro)))
        .filter(p => !depFiltro || normalizar(deptName.get(p.department_id) ?? "").includes(normalizar(depFiltro)))
        .slice(0, 6)

      if (matches.length === 0) {
        return { error: `No se encontró un puesto activo que coincida con "${puestoFiltro}".` }
      }

      return {
        resultados: matches.map(p => {
          const dName = deptName.get(p.department_id) ?? ""
          const cursosReq = posCourses
            .filter(pc => pc.position_id === p.id)
            .map(pc => courseName.get(pc.course_id) ?? "Curso")
            .sort((a, b) => a.localeCompare(b, "es"))
          const empleados = employees.filter(
            e =>
              e.puesto &&
              e.departamento &&
              normalizar(e.puesto) === normalizar(p.name) &&
              normalizar(e.departamento) === normalizar(dName),
          ).length
          return {
            puesto: p.name,
            departamento: dName,
            empleados_activos: empleados,
            total_cursos_requeridos: cursosReq.length,
            cursos_requeridos: cursosReq,
          }
        }),
      }
    },
  },
  {
    declaration: {
      name: "consultar_objetivos",
      description:
        "Consulta los objetivos SMART de un puesto para un año dado (incluye herencia automática del año previo) o un resumen de cobertura de puestos por año (ej. 2026 o 2027).",
      parameters: {
        type: "OBJECT",
        properties: {
          puesto: {
            type: "STRING",
            description: "Nombre opcional del puesto a consultar (ej. Almacenista A, Jefe de Calidad).",
          },
          anio: {
            type: "NUMBER",
            description: "Año de objetivos a consultar (por defecto el año actual, ej. 2026 o 2027).",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, DESEMPENO.routes.objectives),
    execute: async (args, { supabase }) => {
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio)
        ? args.anio
        : new Date().getFullYear()
      const puestoFiltro = typeof args.puesto === "string" ? args.puesto.trim() : ""

      const [positions, departments, objectives] = await Promise.all([
        leerTodas<{ id: string; name: string; department_id: string; activo: boolean }>(supabase, "positions", "id, name, department_id, activo"),
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ position_id: string; anio: number; numero: number; descripcion: string; resultado: string }>(
          supabase,
          "position_objectives",
          "position_id, anio, numero, descripcion, resultado",
        ),
      ])

      const deptName = new Map(departments.map(d => [d.id, d.name]))
      const activos = positions.filter(p => p.activo !== false)
      const byPosYear = new Map<string, Map<number, typeof objectives>>()

      for (const obj of objectives) {
        const byYear = byPosYear.get(obj.position_id) ?? new Map<number, typeof objectives>()
        const list = byYear.get(obj.anio) ?? []
        list.push(obj)
        byYear.set(obj.anio, list)
        byPosYear.set(obj.position_id, byYear)
      }

      const resolver = (positionId: string) => {
        const byYear = byPosYear.get(positionId)
        if (!byYear) return { estado: "sin_objetivos" as const, anioFuente: null as number | null, lista: [] as typeof objectives }
        const propios = byYear.get(anio)
        if (propios && propios.length > 0) {
          return {
            estado: "propios" as const,
            anioFuente: anio,
            lista: [...propios].sort((a, b) => a.numero - b.numero),
          }
        }
        const previos = Array.from(byYear.keys()).filter(y => y < anio && (byYear.get(y)?.length ?? 0) > 0).sort((a, b) => b - a)
        if (previos.length > 0) {
          return {
            estado: "heredados" as const,
            anioFuente: previos[0],
            lista: [...(byYear.get(previos[0]) ?? [])].sort((a, b) => a.numero - b.numero),
          }
        }
        return { estado: "sin_objetivos" as const, anioFuente: null as number | null, lista: [] as typeof objectives }
      }

      if (puestoFiltro) {
        const claveBuscada = clavePuesto(puestoFiltro)
        const matches = activos
          .filter(p => clavePuesto(p.name) === claveBuscada || normalizar(p.name).includes(normalizar(puestoFiltro)))
          .slice(0, 5)
        if (matches.length === 0) {
          return { anio, error: `No se encontró un puesto activo que coincida con "${puestoFiltro}".` }
        }
        return {
          anio,
          resultados: matches.map(p => {
            const res = resolver(p.id)
            return {
              puesto: p.name,
              departamento: deptName.get(p.department_id) ?? "",
              estado: res.estado,
              anio_fuente: res.anioFuente,
              objetivos: res.lista.map(o => ({ numero: o.numero, descripcion: o.descripcion, meta: o.resultado })),
            }
          }),
        }
      }

      let propios = 0
      let heredados = 0
      let sinObjetivos = 0
      const sinPropiosEjemplos: string[] = []
      for (const p of activos) {
        const res = resolver(p.id)
        if (res.estado === "propios") propios += 1
        else if (res.estado === "heredados") {
          heredados += 1
          if (sinPropiosEjemplos.length < 12) sinPropiosEjemplos.push(p.name)
        } else {
          sinObjetivos += 1
          if (sinPropiosEjemplos.length < 12) sinPropiosEjemplos.push(p.name)
        }
      }

      return {
        anio,
        total_puestos_activos: activos.length,
        con_objetivos_propios: propios,
        heredando_de_anio_anterior: heredados,
        sin_objetivos: sinObjetivos,
        ejemplos_pendientes: sinPropiosEjemplos,
      }
    },
  },
  {
    declaration: {
      name: "resumen_evaluaciones",
      description:
        "Consulta conteos agregados de evaluaciones de desempeño registradas por periodo para un año (respetando los permisos del rol).",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: {
            type: "NUMBER",
            description: "Año opcional a consultar (por defecto el año actual).",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, DESEMPENO.routes.home),
    execute: async (args, { supabase }) => {
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio)
        ? args.anio
        : new Date().getFullYear()

      const [evals, entregas, employees] = await Promise.all([
        leerTodas<{ numero_empleado: string | null; periodo: string | null; calificacion_final: number | null }>(
          supabase,
          "evaluaciones_desempeno",
          "numero_empleado, periodo, calificacion_final",
          table => table.select("numero_empleado, periodo, calificacion_final").ilike("periodo", `%${anio}%`),
        ),
        leerTodas<{ periodo: string | null; entregada: boolean | null; fisico_entregado: boolean | null }>(
          supabase,
          "desempeno_entregas",
          "periodo, entregada, fisico_entregado",
          table => table.select("periodo, entregada, fisico_entregado").ilike("periodo", `%${anio}%`),
        ),
        leerTodas<{ numero: string | null; departamento: string | null }>(supabase, "employees", "numero, departamento"),
      ])

      const deptoPorNumero = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e.departamento] as const] : [])))
      const porPeriodo = new Map<string, { total: number; suma: number; conCalif: number }>()
      const porDepto = new Map<string, number>()
      for (const ev of evals) {
        const key = ev.periodo?.trim() || "Sin periodo"
        const acc = porPeriodo.get(key) ?? { total: 0, suma: 0, conCalif: 0 }
        acc.total += 1
        if (typeof ev.calificacion_final === "number" && Number.isFinite(ev.calificacion_final)) {
          acc.suma += ev.calificacion_final
          acc.conCalif += 1
        }
        porPeriodo.set(key, acc)
        const dep = (ev.numero_empleado ? deptoPorNumero.get(ev.numero_empleado) : null)?.trim() || "Sin departamento"
        porDepto.set(dep, (porDepto.get(dep) ?? 0) + 1)
      }

      const fisicosRecibidos = entregas.filter(e => e.fisico_entregado).length
      const entregasManuales = entregas.filter(e => e.entregada).length

      return {
        anio,
        total_evaluaciones: evals.length,
        entregas_fisico_recibido: fisicosRecibidos,
        entregas_manuales: entregasManuales,
        por_periodo: Array.from(porPeriodo.entries()).map(([periodo, acc]) => ({
          periodo,
          evaluaciones: acc.total,
          promedio: acc.conCalif > 0 ? Number((acc.suma / acc.conCalif).toFixed(1)) : null,
        })),
        por_departamento: Array.from(porDepto.entries())
          .map(([departamento, evaluaciones]) => ({ departamento, evaluaciones }))
          .sort((a, b) => b.evaluaciones - a.evaluaciones),
      }
    },
  },
  cumplimientoEvaluaciones,
  explicarPersona,
  revisarDatos,
  {
    declaration: {
      name: "resumen_seguridad",
      description:
        "Consulta el resumen en vivo de hallazgos de Seguridad e Higiene (Safe Walk) por estatus, vencidos y departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: {
            type: "STRING",
            description: "Departamento o área opcional para filtrar hallazgos.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""
      const rows = await leerTodas<{
        title: string | null
        departments: string[] | null
        responsibles: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
      }>(supabase, "safety_findings", "title, departments, responsibles, status, deadline, finding_date")

      const hoyIso = fechaHoyIso()
      const filtrados = depFiltro
        ? rows.filter(r => (r.departments ?? []).some(d => normalizar(d).includes(normalizar(depFiltro))))
        : rows

      const porEstatus = new Map<string, number>()
      const porDepto = new Map<string, number>()
      const vencidos: Array<{ titulo: string | null; departamentos: string[]; responsables: string[]; fecha_limite: string; dias_de_retraso: number }> = []

      for (const item of filtrados) {
        const status = item.status?.trim() || "Sin estatus"
        porEstatus.set(status, (porEstatus.get(status) ?? 0) + 1)
        for (const dep of item.departments ?? []) {
          porDepto.set(dep, (porDepto.get(dep) ?? 0) + 1)
        }
        const limite = fechaLimiteHallazgo(item.finding_date, item.deadline)
        if (normalizar(status) !== "cerrado" && limite && limite < hoyIso) {
          vencidos.push({
            titulo: item.title,
            departamentos: item.departments ?? [],
            responsables: item.responsibles ?? [],
            fecha_limite: limite,
            dias_de_retraso: diasEntre(limite, hoyIso),
          })
        }
      }

      vencidos.sort((a, b) => b.dias_de_retraso - a.dias_de_retraso)
      return {
        alcance: depFiltro || "Todos los departamentos",
        total_hallazgos: filtrados.length,
        abiertos_vencidos: vencidos.length,
        vencidos_mas_atrasados: vencidos.slice(0, 10),
        por_estatus: Object.fromEntries(porEstatus),
        top_departamentos: Array.from(porDepto.entries())
          .map(([departamento, cantidad]) => ({ departamento, cantidad }))
          .sort((a, b) => b.cantidad - a.cantidad)
          .slice(0, 10),
      }
    },
  },
  {
    declaration: {
      name: "consultar_hallazgos",
      description:
        "Lista hallazgos de Seguridad e Higiene (Safe Walk) con detalle: título, departamentos, responsables, estatus, plazo, fecha límite y si están vencidos. Filtra por estatus, departamento, responsable, texto o semana/mes de detección.",
      parameters: {
        type: "OBJECT",
        properties: {
          estatus: { type: "STRING", description: "Abierto, En seguimiento o Cerrado (opcional)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
          responsable: { type: "STRING", description: "Nombre parcial del responsable opcional." },
          texto: { type: "STRING", description: "Texto a buscar en título o descripción (opcional)." },
          mes: { type: "STRING", description: "Mes de detección YYYY-MM (opcional)." },
          solo_vencidos: { type: "BOOLEAN", description: "Si es true, solo hallazgos sin cerrar con plazo vencido." },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, { supabase }) => {
      const estatus = typeof args.estatus === "string" ? normalizar(args.estatus) : ""
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const resp = typeof args.responsable === "string" ? normalizar(args.responsable) : ""
      const texto = typeof args.texto === "string" ? normalizar(args.texto) : ""
      const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes.trim()) ? args.mes.trim() : ""
      const soloVencidos = args.solo_vencidos === true

      const rows = await leerTodas<{
        title: string | null
        description: string | null
        departments: string[] | null
        responsibles: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
      }>(supabase, "safety_findings", "title, description, departments, responsibles, status, deadline, finding_date")

      const hoyIso = fechaHoyIso()
      const lista = rows
        .map(r => {
          const limite = fechaLimiteHallazgo(r.finding_date, r.deadline)
          const cerrado = normalizar(r.status ?? "") === "cerrado"
          return {
            titulo: r.title,
            descripcion: (r.description ?? "").slice(0, 160),
            departamentos: r.departments ?? [],
            responsables: r.responsibles ?? [],
            estatus: r.status,
            plazo: r.deadline,
            detectado_el: r.finding_date,
            fecha_limite: limite,
            vencido: !cerrado && Boolean(limite && limite < hoyIso),
          }
        })
        .filter(h => !estatus || normalizar(h.estatus ?? "") === estatus)
        .filter(h => !dep || h.departamentos.some(d => normalizar(d).includes(dep)))
        .filter(h => !resp || h.responsables.some(r => normalizar(r).includes(resp)))
        .filter(h => !texto || normalizar(`${h.titulo ?? ""} ${h.descripcion}`).includes(texto))
        .filter(h => !mes || (h.detectado_el ?? "").startsWith(mes))
        .filter(h => !soloVencidos || h.vencido)
        .sort((a, b) => (b.detectado_el ?? "").localeCompare(a.detectado_el ?? ""))

      return { total_coincidencias: lista.length, hallazgos: lista.slice(0, 20) }
    },
  },
  {
    declaration: {
      name: "resumen_kanban",
      description:
        "Consulta las tarjetas activas del tablero Kanban (por estado) y las asignadas al usuario actual próximas a vencer.",
      parameters: {
        type: "OBJECT",
        properties: {},
      },
    },
    allowed: role => canAccessRoute(role, TRAINING_WORKSPACE_PATH),
    execute: async (_args, { supabase, userId }) => {
      const rows = await leerTodas<{
        tablero: string | null
        titulo: string | null
        estado: string | null
        prioridad: string | null
        fecha_limite: string | null
        responsable_id: string | null
        colaboradores: string[] | null
      }>(
        supabase,
        "kanban_tarjetas",
        "tablero, titulo, estado, prioridad, fecha_limite, responsable_id, colaboradores",
        table => table
          .select("tablero, titulo, estado, prioridad, fecha_limite, responsable_id, colaboradores")
          .neq("estado", "concluido"),
      )

      const porEstado = new Map<string, number>()
      const mias: { titulo: string; tablero: string; estado: string; fecha_limite: string | null; prioridad: string | null }[] = []

      for (const row of rows) {
        const estado = row.estado?.trim() || "sin_estado"
        porEstado.set(estado, (porEstado.get(estado) ?? 0) + 1)
        const esMia = row.responsable_id === userId || (row.colaboradores ?? []).includes(userId)
        if (esMia && mias.length < 10) {
          mias.push({
            titulo: row.titulo?.trim() || "Sin título",
            tablero: nombreTablero(row.tablero),
            estado,
            fecha_limite: row.fecha_limite,
            prioridad: row.prioridad,
          })
        }
      }

      return {
        total_tarjetas_activas: rows.length,
        por_estado: Object.fromEntries(porEstado),
        asignadas_a_mi: mias,
      }
    },
  },
  {
    declaration: {
      name: "buscar_empleado",
      description:
        "Busca un empleado activo por número de 4 dígitos o nombre parcial y muestra su puesto, departamento, área, turno, tipo y fin de contrato (A prueba o Indeterminado), estatus RG-REC-048 y resumen de cursos requeridos.",
      parameters: {
        type: "OBJECT",
        properties: {
          consulta: {
            type: "STRING",
            description: "Número de empleado (ej. 4375) o parte de su nombre.",
          },
        },
        required: ["consulta"],
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const consulta = typeof args.consulta === "string" ? args.consulta.trim() : ""
      if (!consulta) return { error: "Indica un número de empleado o nombre para buscar." }

      const esNumero = /^\d{1,6}$/.test(consulta)
      const { data: encontrados, error } = await supabase
        .from("employees")
        .select("id, numero, nombre, departamento, area, puesto, turno, fecha_ingreso")
        .or(esNumero ? `numero.eq.${consulta},numero.ilike.%${consulta}%` : `nombre.ilike.%${consulta}%`)
        .limit(5)
      if (error) throw new Error(error.message)

      const lista = (encontrados ?? []) as Array<{
        id: string
        numero: string | null
        nombre: string
        departamento: string | null
        area: string | null
        puesto: string | null
        turno: string | null
        fecha_ingreso: string | null
      }>
      if (lista.length === 0) return { encontrados: 0, mensaje: `No se encontró ningún empleado activo con "${consulta}".` }

      // Si hay una sola coincidencia exacta o única, enriquece con sus cursos pendientes y contrato.
      if (lista.length === 1) {
        const emp = lista[0]
        const [depts, positions, posCourses, courses, empCourses, ingresoRes] = await Promise.all([
          leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
          leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
          leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
          leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
          leerTodas<{ course_id: string | null; calificacion: number | null }>(
            supabase,
            "employee_courses",
            "course_id, calificacion",
            t => t.select("course_id, calificacion").eq("employee_id", emp.id),
          ),
          emp.numero
            ? supabase
                .from("nuevo_ingreso")
                .select("tipo_contrato, termino_contrato, rg_rec_048, fecha_vencimiento_rg, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion")
                .eq("numero", emp.numero)
                .maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ])

        const dept = emp.departamento ? depts.find(d => normalizar(d.name) === normalizar(emp.departamento!)) : null
        const pos = dept && emp.puesto
          ? positions.find(p => p.department_id === dept.id && normalizar(p.name) === normalizar(emp.puesto!))
          : null

        const courseName = new Map(courses.map(c => [c.id, c.name]))
        const taken = new Map<string, number | null>()
        for (const ec of empCourses) {
          if (ec.course_id) taken.set(ec.course_id, ec.calificacion)
        }

        const requiredIds = pos ? posCourses.filter(pc => pc.position_id === pos.id).map(pc => pc.course_id) : []
        let aprobados = 0
        let reprobados = 0
        const pendientesNombres: string[] = []
        for (const cid of requiredIds) {
          const cal = taken.get(cid)
          if (cal === undefined) pendientesNombres.push(courseName.get(cid) ?? "Curso")
          else if (cal !== null && cal >= APROBADO_MIN) aprobados += 1
          else reprobados += 1
        }

        const ingreso = ingresoRes.data as {
          tipo_contrato: string | null
          termino_contrato: string | null
          rg_rec_048: string | null
          fecha_vencimiento_rg: string | null
          eval_1_fecha: string | null
          eval_1_calificacion: number | null
          eval_2_fecha: string | null
          eval_2_calificacion: number | null
          eval_3_fecha: string | null
          eval_3_calificacion: number | null
        } | null

        return {
          encontrados: 1,
          empleado: {
            numero: emp.numero,
            nombre: emp.nombre,
            departamento: emp.departamento,
            area: emp.area,
            puesto: emp.puesto,
            turno: emp.turno,
            fecha_ingreso: emp.fecha_ingreso,
            contrato: ingreso
              ? {
                  tipo: ingreso.tipo_contrato ?? "A prueba",
                  fin_contrato: ingreso.tipo_contrato === "Indeterminado" ? null : ingreso.termino_contrato,
                  rg_rec_048: ingreso.rg_rec_048,
                  fecha_vencimiento_rg: ingreso.fecha_vencimiento_rg,
                }
              : { tipo: "Indeterminado", fin_contrato: null },
            capacitacion: {
              cursos_requeridos: requiredIds.length,
              aprobados,
              reprobados,
              pendientes: pendientesNombres.length,
              lista_pendientes: pendientesNombres.slice(0, 15),
            },
          },
        }
      }

      return {
        encontrados: lista.length,
        coincidencias: lista.map(e => ({
          numero: e.numero,
          nombre: e.nombre,
          departamento: e.departamento,
          puesto: e.puesto,
        })),
      }
    },
  },
  {
    declaration: {
      name: "resumen_incidencias",
      description:
        "Consulta conteos agregados de incidencias (faltas, permisos, sanciones, incapacidades, vacaciones, etc.) por mes (YYYY-MM) o año, con filtro opcional por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          mes: {
            type: "STRING",
            description: "Mes opcional en formato YYYY-MM (ej. 2026-12).",
          },
          anio: {
            type: "NUMBER",
            description: "Año opcional si no se especifica mes (por defecto el año actual).",
          },
          departamento: {
            type: "STRING",
            description: "Departamento opcional para filtrar las incidencias.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes.trim()) ? args.mes.trim() : null
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""

      const [incidencias, employees] = await Promise.all([
        leerTodas<{ numero_empleado: string | null; mes: string | null; categoria: string | null; valor: number | null }>(
          supabase,
          "incidencias",
          "numero_empleado, mes, categoria, valor",
          t => mes
            ? t.select("numero_empleado, mes, categoria, valor").eq("mes", mes)
            : t.select("numero_empleado, mes, categoria, valor").like("mes", `${anio}-%`),
        ),
        depFiltro
          ? leerTodas<{ numero: string | null; departamento: string | null }>(supabase, "employees", "numero, departamento")
          : Promise.resolve([]),
      ])

      const numerosPermitidos = depFiltro
        ? new Set(
            employees
              .filter(e => e.numero && e.departamento && normalizar(e.departamento).includes(normalizar(depFiltro)))
              .map(e => e.numero!),
          )
        : null

      const porCategoria = new Map<string, number>()
      let totalValor = 0
      let registros = 0
      for (const row of incidencias) {
        if (numerosPermitidos && (!row.numero_empleado || !numerosPermitidos.has(row.numero_empleado))) continue
        const cat = row.categoria?.trim() || "Sin categoría"
        const val = typeof row.valor === "number" && Number.isFinite(row.valor) ? row.valor : 1
        porCategoria.set(cat, (porCategoria.get(cat) ?? 0) + val)
        totalValor += val
        registros += 1
      }

      return {
        periodo: mes ?? `Año ${anio}`,
        departamento: depFiltro || "Todos",
        total_registros: registros,
        suma_valores: totalValor,
        por_categoria: Array.from(porCategoria.entries())
          .map(([categoria, total]) => ({ categoria, total }))
          .sort((a, b) => b.total - a.total),
      }
    },
  },
  {
    declaration: {
      name: "proximos_cumpleanos",
      description:
        "Lista los cumpleaños del personal en los próximos N días (por defecto 14), indicando fecha, días restantes, departamento y si ya se envió felicitación.",
      parameters: {
        type: "OBJECT",
        properties: {
          dias: {
            type: "NUMBER",
            description: "Ventana de días hacia adelante (por defecto 14, máximo 60).",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_BIRTHDAYS_PATH),
    execute: async (args, { supabase }) => {
      const diasRaw = typeof args.dias === "number" && Number.isFinite(args.dias) ? Math.round(args.dias) : 14
      const dias = Math.min(Math.max(diasRaw, 0), 60)
      const ahora = new Date()

      const [employees, newHires] = await Promise.all([
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null; fecha_nacimiento: string | null; cumple_enviado_year: number | null }>(
          supabase,
          "employees",
          "numero, nombre, departamento, fecha_nacimiento, cumple_enviado_year",
          t => t.select("numero, nombre, departamento, fecha_nacimiento, cumple_enviado_year").not("fecha_nacimiento", "is", null),
        ),
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null; fecha_nacimiento: string | null; cumple_enviado_year: number | null }>(
          supabase,
          "nuevo_ingreso",
          "numero, nombre, departamento, fecha_nacimiento, cumple_enviado_year",
          t => t.select("numero, nombre, departamento, fecha_nacimiento, cumple_enviado_year").not("fecha_nacimiento", "is", null),
        ),
      ])

      const vistos = new Set<string>()
      const proximos: Array<{
        nombre: string
        departamento: string | null
        fecha_nacimiento: string
        en_dias: number
        felicitacion_enviada: boolean
      }> = []

      for (const persona of [...employees, ...newHires]) {
        if (!persona.fecha_nacimiento) continue
        const key = persona.numero ? `num:${persona.numero}` : `nom:${normalizar(persona.nombre)}:${persona.fecha_nacimiento}`
        if (vistos.has(key)) continue
        vistos.add(key)
        const next = getNextBirthday(persona.fecha_nacimiento, ahora)
        if (!next || next.diasParaCumpleanios > dias) continue
        proximos.push({
          nombre: persona.nombre,
          departamento: persona.departamento,
          fecha_nacimiento: persona.fecha_nacimiento,
          en_dias: next.diasParaCumpleanios,
          // Año del próximo cumpleaños (de su fecha AAAA-MM-DD).
          felicitacion_enviada: persona.cumple_enviado_year === Number(next.fechaCumpleanios.slice(0, 4)),
        })
      }

      proximos.sort((a, b) => a.en_dias - b.en_dias || a.nombre.localeCompare(b.nombre, "es"))
      return {
        ventana_dias: dias,
        total: proximos.length,
        cumpleaneros: proximos.slice(0, 20),
      }
    },
  },
  {
    declaration: {
      name: "seguimiento_contratos",
      description:
        "Consulta personal activo en contrato a prueba (Nuevo ingreso), sus fechas de fin de contrato (termino_contrato), contratos vencidos o próximos a vencer, evaluaciones de 30/60/80 días pendientes y estatus del RG-REC-048.",
      parameters: {
        type: "OBJECT",
        properties: {
          dias: {
            type: "NUMBER",
            description: "Ventana opcional de días hacia adelante para considerar próximos a vencer (por defecto 30, máximo 120).",
          },
          departamento: {
            type: "STRING",
            description: "Nombre opcional del departamento para filtrar.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const diasRaw = typeof args.dias === "number" && Number.isFinite(args.dias) ? Math.round(args.dias) : 30
      const dias = Math.min(Math.max(diasRaw, 1), 120)
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""

      const hoy = getTodayInTimeZone()
      const hoyUTC = Date.UTC(hoy.year, hoy.month - 1, hoy.day)
      const hoyIso = `${hoy.year}-${String(hoy.month).padStart(2, "0")}-${String(hoy.day).padStart(2, "0")}`
      const diasHasta = (iso: string) => {
        const [y, m, d] = iso.split("-").map(Number)
        return Math.round((Date.UTC(y, m - 1, d) - hoyUTC) / 86400000)
      }

      const [employees, ingresos] = await Promise.all([
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null; puesto: string | null }>(
          supabase,
          "employees",
          "numero, nombre, departamento, puesto",
        ),
        leerTodas<{
          numero: string | null
          nombre: string
          departamento: string | null
          puesto: string | null
          fecha_ingreso: string | null
          tipo_contrato: string | null
          termino_contrato: string | null
          eval_1_calificacion: number | null
          eval_2_calificacion: number | null
          eval_3_calificacion: number | null
          rg_rec_048: string | null
          fecha_vencimiento_rg: string | null
        }>(
          supabase,
          "nuevo_ingreso",
          "numero, nombre, departamento, puesto, fecha_ingreso, tipo_contrato, termino_contrato, eval_1_calificacion, eval_2_calificacion, eval_3_calificacion, rg_rec_048, fecha_vencimiento_rg",
        ),
      ])

      const activosPorNumero = new Map(
        employees.flatMap(emp => (emp.numero ? [[emp.numero, emp] as const] : [])),
      )

      const aPrueba = ingresos
        .filter(row => row.tipo_contrato !== "Indeterminado")
        .filter(row => !row.numero || activosPorNumero.has(row.numero))
        .map(row => {
          const emp = row.numero ? activosPorNumero.get(row.numero) : undefined
          const departamento = emp?.departamento ?? row.departamento
          const puesto = emp?.puesto ?? row.puesto
          const diasRestantes = row.termino_contrato ? diasHasta(row.termino_contrato) : null
          const evalsPendientes = [row.eval_1_calificacion, row.eval_2_calificacion, row.eval_3_calificacion]
            .filter(c => c == null).length
          return {
            numero: row.numero,
            nombre: emp?.nombre ?? row.nombre,
            departamento,
            puesto,
            fecha_ingreso: row.fecha_ingreso,
            fin_contrato: row.termino_contrato,
            dias_restantes: diasRestantes,
            evals_pendientes: evalsPendientes,
            rg_rec_048: row.rg_rec_048 ?? "Pendiente",
            rg_vencido: Boolean(
              row.rg_rec_048 !== "Entregado" && row.fecha_vencimiento_rg && row.fecha_vencimiento_rg < hoyIso,
            ),
          }
        })
        .filter(item => !depFiltro || (item.departamento && normalizar(item.departamento).includes(normalizar(depFiltro))))

      const ordenarPorFecha = (a: { dias_restantes: number | null; nombre: string }, b: { dias_restantes: number | null; nombre: string }) => {
        const da = a.dias_restantes ?? Number.MAX_SAFE_INTEGER
        const db = b.dias_restantes ?? Number.MAX_SAFE_INTEGER
        return da - db || a.nombre.localeCompare(b.nombre, "es")
      }

      const vencidos = aPrueba.filter(i => i.dias_restantes !== null && i.dias_restantes < 0).sort(ordenarPorFecha)
      const dentroVentana = aPrueba
        .filter(i => i.dias_restantes !== null && i.dias_restantes >= 0 && i.dias_restantes <= dias)
        .sort(ordenarPorFecha)
      const futuros = aPrueba
        .filter(i => i.dias_restantes !== null && i.dias_restantes >= 0)
        .sort(ordenarPorFecha)

      return {
        fecha_hoy: hoyIso,
        departamento: depFiltro || "Todos",
        ventana_dias: dias,
        total_en_contrato_a_prueba: aPrueba.length,
        vencidos_total: vencidos.length,
        vencidos: vencidos.slice(0, 15),
        proximos_en_ventana_total: dentroVentana.length,
        proximos_en_ventana: dentroVentana.slice(0, 15),
        siguientes_mas_cercanos: dentroVentana.length === 0 ? futuros.slice(0, 10) : [],
      }
    },
  },
  {
    declaration: {
      name: "resumen_registros",
      description:
        "Consulta actas administrativas (activas, en seguimiento o cerradas), retardos e incumplimientos de reglamento por mes (YYYY-MM) o año, con filtro opcional por departamento o número de empleado.",
      parameters: {
        type: "OBJECT",
        properties: {
          mes: {
            type: "STRING",
            description: "Mes opcional en formato YYYY-MM (ej. 2026-12).",
          },
          anio: {
            type: "NUMBER",
            description: "Año opcional si no se especifica mes (por defecto el año actual).",
          },
          departamento: {
            type: "STRING",
            description: "Departamento opcional para filtrar.",
          },
          numero_empleado: {
            type: "STRING",
            description: "Número de empleado opcional para consultar sus actas, retardos e incumplimientos.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes.trim()) ? args.mes.trim() : null
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""
      const numFiltro = typeof args.numero_empleado === "string" ? args.numero_empleado.trim() : ""

      const [actas, retardos, incumplimientos, employees] = await Promise.all([
        leerTodas<{ numero_empleado: string | null; fecha: string | null; fecha_seguimiento: string | null; estatus: string | null }>(
          supabase,
          "actas_seguimiento",
          "numero_empleado, fecha, fecha_seguimiento, estatus",
        ),
        leerTodas<{ numero_empleado: string | null; mes: string | null; cantidad: number | null }>(
          supabase,
          "retardos",
          "numero_empleado, mes, cantidad",
          t => mes
            ? t.select("numero_empleado, mes, cantidad").eq("mes", mes)
            : t.select("numero_empleado, mes, cantidad").like("mes", `${anio}-%`),
        ),
        leerTodas<{ numero_empleado: string | null; mes: string | null; cantidad: number | null }>(
          supabase,
          "incumplimientos_reglamento",
          "numero_empleado, mes, cantidad",
          t => mes
            ? t.select("numero_empleado, mes, cantidad").eq("mes", mes)
            : t.select("numero_empleado, mes, cantidad").like("mes", `${anio}-%`),
        ),
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null }>(
          supabase,
          "employees",
          "numero, nombre, departamento",
        ),
      ])

      const empByNum = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e] as const] : [])))
      const pasaFiltro = (numero: string | null) => {
        if (numFiltro && numero !== numFiltro) return false
        if (depFiltro) {
          const emp = numero ? empByNum.get(numero) : undefined
          if (!emp?.departamento || !normalizar(emp.departamento).includes(normalizar(depFiltro))) return false
        }
        return true
      }

      const actasFiltradas = actas.filter(a => pasaFiltro(a.numero_empleado))
      const actasPorEstatus = new Map<string, number>()
      const actasAbiertas: Array<{ numero: string | null; nombre: string; departamento: string | null; fecha: string | null; estatus: string | null }> = []
      for (const a of actasFiltradas) {
        const est = a.estatus?.trim() || "SIN ESTATUS"
        actasPorEstatus.set(est, (actasPorEstatus.get(est) ?? 0) + 1)
        if (est !== "CERRADO" && actasAbiertas.length < 15) {
          const emp = a.numero_empleado ? empByNum.get(a.numero_empleado) : undefined
          actasAbiertas.push({
            numero: a.numero_empleado,
            nombre: emp?.nombre ?? "Empleado",
            departamento: emp?.departamento ?? null,
            fecha: a.fecha,
            estatus: est,
          })
        }
      }

      const retardosFiltrados = retardos.filter(r => pasaFiltro(r.numero_empleado))
      const totalRetardos = retardosFiltrados.reduce((acc, r) => acc + (r.cantidad ?? 0), 0)

      const incFiltrados = incumplimientos.filter(r => pasaFiltro(r.numero_empleado))
      const totalIncumplimientos = incFiltrados.reduce((acc, r) => acc + (r.cantidad ?? 0), 0)

      return {
        periodo_retardos_incumplimientos: mes ?? `Año ${anio}`,
        alcance: numFiltro ? `Empleado ${numFiltro}` : depFiltro || "Todos",
        actas_total: actasFiltradas.length,
        actas_por_estatus: Object.fromEntries(actasPorEstatus),
        actas_abiertas_muestra: actasAbiertas,
        retardos_total: totalRetardos,
        incumplimientos_reglamento_total: totalIncumplimientos,
      }
    },
  },
  {
    declaration: {
      name: "resumen_examenes",
      description:
        "Consulta el banco de preguntas de exámenes por departamento, las reglas activas por transición (D->C, C->B, B->A) y el historial de exámenes generados.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: {
            type: "STRING",
            description: "Departamento opcional para filtrar banco, reglas e historial.",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, EXAMENES_PATH),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? args.departamento.trim() : ""

      const [preguntas, reglas, historial] = await Promise.all([
        leerTodas<{ departamento: string | null }>(supabase, "preguntas_examen", "departamento"),
        leerTodas<{ departamento: string | null; transicion: string | null; num_preguntas: number | null; activo: boolean | null }>(
          supabase,
          "reglas_examen",
          "departamento, transicion, num_preguntas, activo",
        ),
        leerTodas<{ departamento: string | null; categoria_actual: string | null; categoria_destino: string | null; created_at: string | null }>(
          supabase,
          "historial_examenes",
          "departamento, categoria_actual, categoria_destino, created_at",
        ),
      ])

      const coincide = (dep: string | null) =>
        !depFiltro || Boolean(dep && normalizar(dep).includes(normalizar(depFiltro)))

      const pregPorDepto = new Map<string, number>()
      let totalPreguntas = 0
      for (const p of preguntas) {
        if (!coincide(p.departamento)) continue
        totalPreguntas += 1
        const key = p.departamento?.trim() || "Sin departamento"
        pregPorDepto.set(key, (pregPorDepto.get(key) ?? 0) + 1)
      }

      const reglasFiltradas = reglas
        .filter(r => coincide(r.departamento))
        .map(r => ({
          departamento: r.departamento,
          transicion: r.transicion,
          num_preguntas: r.num_preguntas,
          activo: r.activo !== false,
        }))

      const histFiltrado = historial.filter(h => coincide(h.departamento))

      return {
        alcance: depFiltro || "Todos los departamentos",
        banco_total_preguntas: totalPreguntas,
        preguntas_por_departamento: Array.from(pregPorDepto.entries())
          .map(([departamento, preguntasCount]) => ({ departamento, preguntas: preguntasCount }))
          .sort((a, b) => b.preguntas - a.preguntas),
        reglas: reglasFiltradas.slice(0, 30),
        examenes_generados_total: histFiltrado.length,
      }
    },
  },
  {
    declaration: {
      name: "resumen_dnc_plan",
      description:
        "Consulta el resumen del DNC (departamentos con reporte y total de necesidades) y los cursos programados en el Plan Anual para un año.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: {
            type: "NUMBER",
            description: "Año opcional a consultar (por defecto el año actual).",
          },
        },
      },
    },
    allowed: role => canAccessRoute(role, DNC_PATH) || canAccessRoute(role, PLAN_ANUAL_PATH),
    execute: async (args, { supabase }) => {
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const [reportes, necesidades, cursosPlan] = await Promise.all([
        leerTodas<{ id: string; department_id: string }>(
          supabase,
          "dnc_reportes",
          "id, department_id",
          t => t.select("id, department_id").eq("anio", anio),
        ),
        leerTodas<{ id: string; reporte_id: string }>(
          supabase,
          "dnc_necesidades",
          "id, reporte_id, dnc_reportes!inner(anio)",
          t => t.select("id, reporte_id, dnc_reportes!inner(anio)").eq("dnc_reportes.anio", anio),
        ),
        leerTodas<{ id: string; mes: number }>(
          supabase,
          "plan_anual_cursos",
          "id, mes",
          t => t.select("id, mes").eq("anio", anio),
        ),
      ])

      const porMes = new Map<number, number>()
      for (const c of cursosPlan) porMes.set(c.mes, (porMes.get(c.mes) ?? 0) + 1)

      return {
        anio,
        dnc_departamentos_con_reporte: reportes.length,
        dnc_total_necesidades: necesidades.length,
        plan_anual_total_cursos: cursosPlan.length,
        plan_anual_por_mes: Array.from(porMes.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([mes, cursos]) => ({ mes, cursos })),
      }
    },
  },
  {
    declaration: {
      name: "historial_empleado",
      description:
        "Ficha completa de UN empleado (por número o nombre): cursos tomados con fecha y calificación, evaluaciones de desempeño (periodo, tipo, calificación, evaluador), actas administrativas, retardos, incumplimientos de reglamento e incidencias por categoría.",
      parameters: {
        type: "OBJECT",
        properties: {
          consulta: { type: "STRING", description: "Número de empleado (ej. 4375) o parte de su nombre." },
        },
        required: ["consulta"],
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const consulta = typeof args.consulta === "string" ? args.consulta.trim() : ""
      if (!consulta) return { error: "Indica un número de empleado o nombre." }
      const esNumero = /^\d{1,6}$/.test(consulta)
      const { data: encontrados, error } = await supabase
        .from("employees")
        .select("id, numero, nombre, puesto, departamento, fecha_ingreso")
        .or(esNumero ? `numero.eq.${consulta}` : `nombre.ilike.%${consulta}%`)
        .limit(5)
      if (error) throw new Error(error.message)
      const lista = (encontrados ?? []) as Array<{ id: string; numero: string | null; nombre: string; puesto: string | null; departamento: string | null; fecha_ingreso: string | null }>
      if (lista.length === 0) return { mensaje: `No se encontró ningún empleado activo con "${consulta}".` }
      if (lista.length > 1) {
        return {
          mensaje: "Hay varias coincidencias; pide al usuario el número exacto.",
          coincidencias: lista.map(e => ({ numero: e.numero, nombre: e.nombre, puesto: e.puesto, departamento: e.departamento })),
        }
      }
      const emp = lista[0]
      const numero = emp.numero ?? ""

      const [cursos, evaluaciones, actas, retardos, incumplimientos, incidencias] = await Promise.all([
        leerTodas<{ raw_course_name: string; fecha_aplicacion: string | null; calificacion: number | null }>(
          supabase,
          "employee_courses",
          "raw_course_name, fecha_aplicacion, calificacion",
          t => t.select("raw_course_name, fecha_aplicacion, calificacion").eq("employee_id", emp.id),
        ),
        numero
          ? leerTodas<{ periodo: string | null; tipo: string | null; calificacion_final: number | null; evaluador_nombre: string | null; compromisos: string | null }>(
              supabase,
              "evaluaciones_desempeno",
              "periodo, tipo, calificacion_final, evaluador_nombre, compromisos",
              t => t.select("periodo, tipo, calificacion_final, evaluador_nombre, compromisos").eq("numero_empleado", numero),
            )
          : Promise.resolve([]),
        numero
          ? leerTodas<{ fecha: string | null; estatus: string | null; descripcion: string | null }>(
              supabase,
              "actas_seguimiento",
              "fecha, estatus, descripcion",
              t => t.select("fecha, estatus, descripcion").eq("numero_empleado", numero),
            )
          : Promise.resolve([]),
        numero
          ? leerTodas<{ mes: string | null; cantidad: number | null }>(
              supabase,
              "retardos",
              "mes, cantidad",
              t => t.select("mes, cantidad").eq("numero_empleado", numero),
            )
          : Promise.resolve([]),
        numero
          ? leerTodas<{ mes: string | null; cantidad: number | null }>(
              supabase,
              "incumplimientos_reglamento",
              "mes, cantidad",
              t => t.select("mes, cantidad").eq("numero_empleado", numero),
            )
          : Promise.resolve([]),
        numero
          ? leerTodas<{ mes: string | null; categoria: string | null; valor: number | null }>(
              supabase,
              "incidencias",
              "mes, categoria, valor",
              t => t.select("mes, categoria, valor").eq("numero_empleado", numero),
            )
          : Promise.resolve([]),
      ])

      const porCategoria = new Map<string, number>()
      for (const inc of incidencias) {
        const cat = inc.categoria?.trim() || "Sin categoría"
        porCategoria.set(cat, (porCategoria.get(cat) ?? 0) + (inc.valor ?? 0))
      }
      const suma = (rows: Array<{ cantidad: number | null }>) => rows.reduce((acc, r) => acc + (r.cantidad ?? 0), 0)

      return {
        empleado: {
          numero: emp.numero,
          nombre: emp.nombre,
          puesto: emp.puesto,
          departamento: emp.departamento,
          fecha_ingreso: emp.fecha_ingreso,
        },
        cursos_tomados_total: cursos.length,
        cursos_recientes: [...cursos]
          .sort((a, b) => (b.fecha_aplicacion ?? "").localeCompare(a.fecha_aplicacion ?? ""))
          .slice(0, 15)
          .map(c => ({ curso: c.raw_course_name, fecha: c.fecha_aplicacion, calificacion: c.calificacion })),
        evaluaciones_desempeno: evaluaciones.slice(0, 10).map(ev => ({
          periodo: ev.periodo,
          tipo: ev.tipo,
          calificacion_final: ev.calificacion_final,
          evaluador: ev.evaluador_nombre,
          compromisos: ev.compromisos ? ev.compromisos.slice(0, 200) : null,
        })),
        actas_administrativas: actas.slice(0, 10).map(a => ({ fecha: a.fecha, estatus: a.estatus, descripcion: a.descripcion?.slice(0, 160) ?? null })),
        retardos_total: suma(retardos),
        incumplimientos_reglamento_total: suma(incumplimientos),
        incidencias_por_categoria: Object.fromEntries(porCategoria),
      }
    },
  },
  {
    declaration: {
      name: "consultar_kanban",
      description:
        "Lista tarjetas del tablero Kanban con detalle (título, estado, prioridad, fechas, si es del usuario). Filtra por estado (por_hacer, pendiente, en_progreso, concluido), prioridad (alta, media, baja), vencidas, solo las del usuario o texto.",
      parameters: {
        type: "OBJECT",
        properties: {
          estado: { type: "STRING", description: "por_hacer, pendiente, en_progreso o concluido (opcional)." },
          prioridad: { type: "STRING", description: "alta, media o baja (opcional)." },
          texto: { type: "STRING", description: "Texto a buscar en título o descripción (opcional)." },
          solo_mias: { type: "BOOLEAN", description: "Solo tarjetas donde el usuario es responsable o colaborador." },
          solo_vencidas: { type: "BOOLEAN", description: "Solo tarjetas no concluidas con fecha límite pasada." },
        },
      },
    },
    allowed: role => canAccessRoute(role, TRAINING_WORKSPACE_PATH),
    execute: async (args, { supabase, userId }) => {
      const estado = typeof args.estado === "string" ? normalizar(args.estado).replace(/\s+/g, "_") : ""
      const prioridad = typeof args.prioridad === "string" ? normalizar(args.prioridad) : ""
      const texto = typeof args.texto === "string" ? normalizar(args.texto) : ""
      const hoyIso = fechaHoyIso()

      const rows = await leerTodas<{
        tablero: string | null
        tipo: string | null
        titulo: string | null
        descripcion: string | null
        estado: string | null
        prioridad: string | null
        fecha_inicio: string | null
        fecha_limite: string | null
        responsable_id: string | null
        colaboradores: string[] | null
      }>(supabase, "kanban_tarjetas", "tablero, tipo, titulo, descripcion, estado, prioridad, fecha_inicio, fecha_limite, responsable_id, colaboradores")

      const lista = rows
        .map(r => ({
          titulo: r.titulo,
          tablero: nombreTablero(r.tablero),
          tipo: r.tipo,
          estado: r.estado,
          prioridad: r.prioridad,
          fecha_limite: r.fecha_limite,
          es_mia: r.responsable_id === userId || (r.colaboradores ?? []).includes(userId),
          vencida: r.estado !== "concluido" && Boolean(r.fecha_limite && r.fecha_limite < hoyIso),
          descripcion: (r.descripcion ?? "").slice(0, 140),
        }))
        .filter(t => !estado || t.estado === estado)
        .filter(t => !prioridad || t.prioridad === prioridad)
        .filter(t => !texto || normalizar(`${t.titulo ?? ""} ${t.descripcion}`).includes(texto))
        .filter(t => args.solo_mias !== true || t.es_mia)
        .filter(t => args.solo_vencidas !== true || t.vencida)
        .sort((a, b) => (a.fecha_limite ?? "9999").localeCompare(b.fecha_limite ?? "9999"))

      return { hoy: hoyIso, total_coincidencias: lista.length, tarjetas: lista.slice(0, 20) }
    },
  },
  {
    declaration: {
      name: "consultar_dnc",
      description:
        "Detalle del DNC (Detección de Necesidades de Capacitación) de un año: por departamento, qué cursos se solicitan, su motivo, tipo (interno/externo) y quién reporta. Permite filtrar por departamento o texto de curso.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: { type: "NUMBER", description: "Año (por defecto el actual)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
          curso: { type: "STRING", description: "Texto opcional del curso solicitado." },
        },
      },
    },
    allowed: role => canAccessRoute(role, DNC_PATH),
    execute: async (args, { supabase }) => {
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const curso = typeof args.curso === "string" ? normalizar(args.curso) : ""

      const [reportes, depts, necesidades] = await Promise.all([
        leerTodas<{ id: string; department_id: string; responsable_nombre: string | null; fecha_elaboracion: string | null }>(
          supabase,
          "dnc_reportes",
          "id, department_id, responsable_nombre, fecha_elaboracion",
          t => t.select("id, department_id, responsable_nombre, fecha_elaboracion").eq("anio", anio),
        ),
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ reporte_id: string; necesidad: string; curso_nombre: string; motivo: string; tipo: string }>(
          supabase,
          "dnc_necesidades",
          "reporte_id, necesidad, curso_nombre, motivo, tipo, dnc_reportes!inner(anio)",
          t => t.select("reporte_id, necesidad, curso_nombre, motivo, tipo, dnc_reportes!inner(anio)").eq("dnc_reportes.anio", anio),
        ),
      ])

      const deptName = new Map(depts.map(d => [d.id, d.name]))
      const reportePorId = new Map(reportes.map(r => [r.id, r]))
      const porDepto = new Map<string, { responsable: string | null; necesidades: Array<{ curso: string; necesidad: string; motivo: string; tipo: string }> }>()
      for (const r of reportes) {
        const nombre = deptName.get(r.department_id) ?? "Departamento"
        porDepto.set(nombre, { responsable: r.responsable_nombre, necesidades: [] })
      }
      for (const n of necesidades) {
        const rep = reportePorId.get(n.reporte_id)
        const nombre = rep ? deptName.get(rep.department_id) ?? "Departamento" : "Departamento"
        porDepto.get(nombre)?.necesidades.push({
          curso: n.curso_nombre,
          necesidad: n.necesidad.slice(0, 140),
          motivo: n.motivo.slice(0, 140),
          tipo: n.tipo,
        })
      }

      const resultado = Array.from(porDepto.entries())
        .filter(([nombre]) => !dep || normalizar(nombre).includes(dep))
        .map(([departamento, info]) => ({
          departamento,
          responsable: info.responsable,
          total_necesidades: info.necesidades.length,
          necesidades: info.necesidades.filter(n => !curso || normalizar(n.curso).includes(curso)).slice(0, 12),
        }))
        .sort((a, b) => b.total_necesidades - a.total_necesidades)

      return { anio, departamentos_con_reporte: resultado.length, detalle: resultado }
    },
  },
  {
    declaration: {
      name: "consultar_plan_anual",
      description:
        "Detalle del Plan Anual de capacitación: cursos programados por mes de un año (nombre, área solicitante, a quién aplica, interno/externo) y los cursos fijos. Filtra por mes (1 a 12) o texto de curso.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: { type: "NUMBER", description: "Año (por defecto el actual)." },
          mes: { type: "NUMBER", description: "Mes 1 a 12 (opcional)." },
          curso: { type: "STRING", description: "Texto opcional del nombre del curso." },
        },
      },
    },
    allowed: role => canAccessRoute(role, PLAN_ANUAL_PATH),
    execute: async (args, { supabase }) => {
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const mes = typeof args.mes === "number" && args.mes >= 1 && args.mes <= 12 ? Math.round(args.mes) : null
      const curso = typeof args.curso === "string" ? normalizar(args.curso) : ""

      const [programados, fijos, cursos] = await Promise.all([
        leerTodas<{ mes: number; nombre: string; area_solicitante: string; aplica_para: string; tipo: string; orden: number }>(
          supabase,
          "plan_anual_cursos",
          "mes, nombre, area_solicitante, aplica_para, tipo, orden",
          t => t.select("mes, nombre, area_solicitante, aplica_para, tipo, orden").eq("anio", anio),
        ),
        leerTodas<{ course_id: string; area_solicitante: string; aplica_para: string; tipo: string }>(
          supabase,
          "plan_anual_cursos_fijos",
          "course_id, area_solicitante, aplica_para, tipo",
        ),
        leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
      ])

      const courseName = new Map(cursos.map(c => [c.id, c.name]))
      const filtrados = programados
        .filter(c => mes === null || c.mes === mes)
        .filter(c => !curso || normalizar(c.nombre).includes(curso))
        .sort((a, b) => a.mes - b.mes || a.orden - b.orden)

      const porMes = new Map<number, number>()
      for (const c of programados) porMes.set(c.mes, (porMes.get(c.mes) ?? 0) + 1)

      return {
        anio,
        total_programados: programados.length,
        por_mes: Array.from(porMes.entries()).sort((a, b) => a[0] - b[0]).map(([m, total]) => ({ mes: m, cursos: total })),
        cursos: filtrados.slice(0, 30).map(c => ({
          mes: c.mes,
          curso: c.nombre,
          area_solicitante: c.area_solicitante,
          aplica_para: c.aplica_para,
          tipo: c.tipo,
        })),
        cursos_fijos: fijos.slice(0, 20).map(f => ({
          curso: courseName.get(f.course_id) ?? "Curso",
          area_solicitante: f.area_solicitante,
          aplica_para: f.aplica_para,
          tipo: f.tipo,
        })),
      }
    },
  },
  {
    declaration: {
      name: "consultar_promociones",
      description:
        "Reglas de cambio de categoría (promoción) por puesto: puesto destino, meses mínimos, calificación mínima de examen y evaluación, % mínimo de cursos. Con número de empleado, también sus datos de promoción (inicio en puesto, último examen, intentos).",
      parameters: {
        type: "OBJECT",
        properties: {
          puesto: { type: "STRING", description: "Puesto opcional para ver su regla." },
          numero_empleado: { type: "STRING", description: "Número de empleado opcional para ver sus datos de promoción." },
        },
      },
    },
    allowed: role => canAccessRoute(role, PROMOCIONES_PATH),
    execute: async (args, { supabase }) => {
      const puesto = typeof args.puesto === "string" ? normalizar(args.puesto) : ""
      const numero = typeof args.numero_empleado === "string" ? args.numero_empleado.trim() : ""

      const [reglas, datos] = await Promise.all([
        leerTodas<{
          puesto: string
          promocion_a: string | null
          min_temporalidad_meses: number
          min_calificacion_examen: number
          min_calificacion_evaluacion: number
          min_porcentaje_cursos: number
          activo: boolean | null
        }>(supabase, "reglas_promocion", "puesto, promocion_a, min_temporalidad_meses, min_calificacion_examen, min_calificacion_evaluacion, min_porcentaje_cursos, activo"),
        numero
          ? leerTodas<{ numero: string; fecha_inicio_puesto: string | null; ultima_calificacion_examen: number | null; intentos_examen: number }>(
              supabase,
              "datos_promocion",
              "numero, fecha_inicio_puesto, ultima_calificacion_examen, intentos_examen",
              t => t.select("numero, fecha_inicio_puesto, ultima_calificacion_examen, intentos_examen").eq("numero", numero),
            )
          : Promise.resolve([]),
      ])

      const activas = reglas.filter(r => r.activo !== false)
      const filtradas = activas.filter(r => !puesto || normalizar(r.puesto).includes(puesto))
      return {
        total_reglas_activas: activas.length,
        reglas: filtradas.slice(0, 20).map(r => ({
          puesto: r.puesto,
          promocion_a: r.promocion_a,
          meses_minimos: r.min_temporalidad_meses,
          calificacion_minima_examen: r.min_calificacion_examen,
          calificacion_minima_evaluacion: r.min_calificacion_evaluacion,
          porcentaje_minimo_cursos: r.min_porcentaje_cursos,
        })),
        ...(numero ? { datos_empleado: datos[0] ?? null } : {}),
      }
    },
  },
  {
    declaration: {
      name: "consultar_organizacion",
      description:
        "Estructura organizacional: departamentos con sus áreas, jefes de departamento y grupos de evaluadores (a quién evalúan y quiénes los integran). Filtra por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const [depts, areas, heads, groups, evaluators, employees] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ department_id: string; name: string; activo: boolean }>(supabase, "areas", "department_id, name, activo"),
        leerTodas<{ department_id: string; numero_empleado: string }>(supabase, "department_heads", "department_id, numero_empleado"),
        leerTodas<{ id: string; name: string; department_id: string | null }>(supabase, "evaluator_groups", "id, name, department_id"),
        leerTodas<{ group_id: string; numero_empleado: string; puesto: string | null; activo: boolean }>(
          supabase,
          "evaluators",
          "group_id, numero_empleado, puesto, activo",
        ),
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null }>(supabase, "employees", "numero, nombre, departamento"),
      ])

      const nombrePorNumero = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e.nombre] as const] : [])))
      const conteo = new Map<string, number>()
      for (const e of employees) {
        const key = normalizar(e.departamento ?? "")
        conteo.set(key, (conteo.get(key) ?? 0) + 1)
      }
      const deptName = new Map(depts.map(d => [d.id, d.name]))

      return {
        departamentos: depts
          .filter(d => !dep || normalizar(d.name).includes(dep))
          .sort((a, b) => a.name.localeCompare(b.name, "es"))
          .map(d => ({
            departamento: d.name,
            empleados_activos: conteo.get(normalizar(d.name)) ?? 0,
            areas: areas.filter(a => a.department_id === d.id && a.activo !== false).map(a => a.name),
            jefes: heads
              .filter(h => h.department_id === d.id)
              .map(h => nombrePorNumero.get(h.numero_empleado) ?? `No. ${h.numero_empleado}`),
          })),
        grupos_evaluadores: groups
          .filter(g => !dep || (g.department_id ? normalizar(deptName.get(g.department_id) ?? "").includes(dep) : true))
          .map(g => ({
            grupo: g.name,
            evalua_a: g.department_id ? deptName.get(g.department_id) ?? "Departamento" : "Todos los departamentos",
            evaluadores: evaluators
              .filter(e => e.group_id === g.id && e.activo !== false)
              .map(e => ({ nombre: nombrePorNumero.get(e.numero_empleado) ?? `No. ${e.numero_empleado}`, puesto: e.puesto })),
          })),
      }
    },
  },
  {
    declaration: {
      name: "capacitaciones_periodo",
      description:
        "Cursos impartidos (registros de capacitación) en un mes (YYYY-MM) o año: total de registros, personas capacitadas, cursos más impartidos, promedio de calificación y desglose por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          mes: { type: "STRING", description: "Mes en formato YYYY-MM (opcional)." },
          anio: { type: "NUMBER", description: "Año si no se indica mes (por defecto el actual)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_DASHBOARD_PATH) || canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, { supabase }) => {
      const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes.trim()) ? args.mes.trim() : null
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const desde = mes ? `${mes}-01` : `${anio}-01-01`
      const hasta = mes ? sumarDiasIso(`${mes}-01`, 31).slice(0, 7) + "-01" : `${anio + 1}-01-01`

      const [registros, employees] = await Promise.all([
        leerTodas<{ employee_id: string; raw_course_name: string; calificacion: number | null }>(
          supabase,
          "employee_courses",
          "employee_id, raw_course_name, calificacion",
          t => t.select("employee_id, raw_course_name, calificacion").gte("fecha_aplicacion", desde).lt("fecha_aplicacion", hasta),
        ),
        leerTodas<{ id: string; departamento: string | null }>(supabase, "employees", "id, departamento"),
      ])

      const deptoPorEmp = new Map(employees.map(e => [e.id, e.departamento?.trim() || "Sin departamento"]))
      const filtrados = registros.filter(r => {
        const d = deptoPorEmp.get(r.employee_id)
        if (!d) return false
        return !dep || normalizar(d).includes(dep)
      })

      const personas = new Set(filtrados.map(r => r.employee_id))
      const porCurso = new Map<string, number>()
      const porDepto = new Map<string, number>()
      let suma = 0
      let conCal = 0
      for (const r of filtrados) {
        porCurso.set(r.raw_course_name, (porCurso.get(r.raw_course_name) ?? 0) + 1)
        const d = deptoPorEmp.get(r.employee_id) ?? "Sin departamento"
        porDepto.set(d, (porDepto.get(d) ?? 0) + 1)
        if (typeof r.calificacion === "number") {
          suma += r.calificacion
          conCal += 1
        }
      }

      return {
        periodo: mes ?? `Año ${anio}`,
        alcance: dep ? args.departamento : "Todos",
        registros_totales: filtrados.length,
        personas_capacitadas: personas.size,
        promedio_calificacion: conCal > 0 ? Number((suma / conCal).toFixed(1)) : null,
        cursos_mas_impartidos: Array.from(porCurso.entries())
          .map(([curso, registrosCurso]) => ({ curso, registros: registrosCurso }))
          .sort((a, b) => b.registros - a.registros)
          .slice(0, 10),
        por_departamento: Array.from(porDepto.entries())
          .map(([departamento, registrosDepto]) => ({ departamento, registros: registrosDepto }))
          .sort((a, b) => b.registros - a.registros),
      }
    },
  },
  {
    declaration: {
      name: "aniversarios_laborales",
      description:
        "Antigüedad del personal activo: aniversarios laborales próximos (N días), personal con más antigüedad y promedio de antigüedad. Filtra por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          dias: { type: "NUMBER", description: "Ventana de días hacia adelante para aniversarios (por defecto 30, máximo 90)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const diasRaw = typeof args.dias === "number" && Number.isFinite(args.dias) ? Math.round(args.dias) : 30
      const dias = Math.min(Math.max(diasRaw, 1), 90)
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const hoy = fechaHoyIso()
      const [anioHoy] = hoy.split("-").map(Number)

      const rows = await leerTodas<{ numero: string | null; nombre: string; departamento: string | null; fecha_ingreso: string | null }>(
        supabase,
        "employees",
        "numero, nombre, departamento, fecha_ingreso",
        t => t.select("numero, nombre, departamento, fecha_ingreso").not("fecha_ingreso", "is", null),
      )

      const personas = rows
        .filter(r => r.fecha_ingreso && (!dep || normalizar(r.departamento ?? "").includes(dep)))
        .map(r => {
          const ingreso = r.fecha_ingreso as string
          const anios = diasEntre(ingreso, hoy) / 365.25
          const [, m, d] = ingreso.split("-")
          let proximo = `${anioHoy}-${m}-${d}`
          if (proximo < hoy) proximo = `${anioHoy + 1}-${m}-${d}`
          return {
            numero: r.numero,
            nombre: r.nombre,
            departamento: r.departamento,
            fecha_ingreso: ingreso,
            antiguedad_anios: Number(anios.toFixed(1)),
            cumple_anios_en_dias: diasEntre(hoy, proximo),
            anios_a_cumplir: Number(proximo.slice(0, 4)) - Number(ingreso.slice(0, 4)),
          }
        })

      const proximos = personas
        .filter(p => p.cumple_anios_en_dias <= dias && p.anios_a_cumplir >= 1)
        .sort((a, b) => a.cumple_anios_en_dias - b.cumple_anios_en_dias)

      return {
        personas_con_fecha_ingreso: personas.length,
        antiguedad_promedio_anios: personas.length
          ? Number((personas.reduce((acc, p) => acc + p.antiguedad_anios, 0) / personas.length).toFixed(1))
          : null,
        aniversarios_proximos_total: proximos.length,
        aniversarios_proximos: proximos.slice(0, 20),
        mayor_antiguedad: [...personas].sort((a, b) => b.antiguedad_anios - a.antiguedad_anios).slice(0, 10),
      }
    },
  },
  {
    declaration: {
      name: "evaluaciones_nuevo_ingreso",
      description:
        "Evaluaciones de nuevo ingreso (30, 60 y 80 días) sin calificar: vencidas o próximas en una ventana de días, con persona, departamento y fecha. Filtra por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          dias: { type: "NUMBER", description: "Ventana de días hacia adelante (por defecto 14, máximo 60)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, DESEMPENO.routes.home),
    execute: async (args, { supabase }) => {
      const diasRaw = typeof args.dias === "number" && Number.isFinite(args.dias) ? Math.round(args.dias) : 14
      const dias = Math.min(Math.max(diasRaw, 1), 60)
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const hoy = fechaHoyIso()

      const [ingresos, employees] = await Promise.all([
        leerTodas<{
          numero: string | null
          nombre: string
          departamento: string | null
          tipo_contrato: string | null
          eval_1_fecha: string | null
          eval_1_calificacion: number | null
          eval_2_fecha: string | null
          eval_2_calificacion: number | null
          eval_3_fecha: string | null
          eval_3_calificacion: number | null
        }>(
          supabase,
          "nuevo_ingreso",
          "numero, nombre, departamento, tipo_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion",
        ),
        leerTodas<{ numero: string | null }>(supabase, "employees", "numero"),
      ])
      const activos = new Set(employees.flatMap(e => (e.numero ? [e.numero] : [])))

      const vencidas: Array<{ nombre: string; departamento: string | null; evaluacion: number; fecha: string; dias_de_retraso: number }> = []
      const proximas: Array<{ nombre: string; departamento: string | null; evaluacion: number; fecha: string; en_dias: number }> = []

      for (const row of ingresos) {
        if (row.tipo_contrato === "Indeterminado") continue
        if (row.numero && !activos.has(row.numero)) continue
        if (dep && !normalizar(row.departamento ?? "").includes(dep)) continue
        const evals = [
          { n: 1, fecha: row.eval_1_fecha, cal: row.eval_1_calificacion },
          { n: 2, fecha: row.eval_2_fecha, cal: row.eval_2_calificacion },
          { n: 3, fecha: row.eval_3_fecha, cal: row.eval_3_calificacion },
        ]
        for (const ev of evals) {
          if (ev.cal != null || !ev.fecha) continue
          const diff = diasEntre(hoy, ev.fecha)
          if (diff < 0) vencidas.push({ nombre: row.nombre, departamento: row.departamento, evaluacion: ev.n, fecha: ev.fecha, dias_de_retraso: -diff })
          else if (diff <= dias) proximas.push({ nombre: row.nombre, departamento: row.departamento, evaluacion: ev.n, fecha: ev.fecha, en_dias: diff })
        }
      }

      vencidas.sort((a, b) => b.dias_de_retraso - a.dias_de_retraso)
      proximas.sort((a, b) => a.en_dias - b.en_dias)
      return {
        hoy,
        ventana_dias: dias,
        vencidas_total: vencidas.length,
        vencidas: vencidas.slice(0, 15),
        proximas_total: proximas.length,
        proximas: proximas.slice(0, 15),
      }
    },
  },
  {
    declaration: {
      name: "distribucion_personal",
      description:
        "Distribución del personal activo por turno, área o puesto, opcionalmente dentro de un departamento. Úsala para preguntas como cuántos hay por turno o por área.",
      parameters: {
        type: "OBJECT",
        properties: {
          agrupar_por: { type: "STRING", description: "turno, area, puesto o departamento (por defecto turno)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, { supabase }) => {
      const campoRaw = typeof args.agrupar_por === "string" ? normalizar(args.agrupar_por) : "turno"
      const campo = (["turno", "area", "puesto", "departamento"] as const).find(c => c === campoRaw) ?? "turno"
      const dep = typeof args.departamento === "string" ? normalizar(args.departamento) : ""

      const rows = await leerTodas<{ turno: string | null; area: string | null; puesto: string | null; departamento: string | null }>(
        supabase,
        "employees",
        "turno, area, puesto, departamento",
      )
      const filtrados = rows.filter(r => !dep || normalizar(r.departamento ?? "").includes(dep))
      const grupos = new Map<string, number>()
      for (const r of filtrados) {
        const key = r[campo]?.trim() || "Sin dato"
        grupos.set(key, (grupos.get(key) ?? 0) + 1)
      }
      return {
        agrupado_por: campo,
        alcance: dep ? args.departamento : "Todos los departamentos",
        total_empleados: filtrados.length,
        distribucion: Array.from(grupos.entries())
          .map(([nombre, empleados]) => ({ nombre, empleados }))
          .sort((a, b) => b.empleados - a.empleados)
          .slice(0, 30),
      }
    },
  },
  {
    declaration: {
      name: "navegar_o_sugerir_enlaces",
      description:
        "Genera chips clicables de navegación o lleva directo al usuario a una pantalla cuando pide 'llévame a...', 'abre...', 'ir a...'. Soporta filtros en URL: /rh/dashboard, /rh/empleados, /rh/cumpleanos, /rh/indicadores-rys, /rh/lockers, /rh/motivos-baja, /rh/reporte-diario, /rh/tabulador, /rh/vacaciones, /plantilla, /plantilla?seccion=cursos|departamentos|puestos|cargar-cursos|compartir-pendientes, /plantilla/empleado/NUMERO, /desempeno?q=NUMERO, /pendientes?vista=semestral&departamento=DEPTO, /pendientes?departamento=DEPTO, /objetivos, /cumplimiento, /promociones, /examenes?tab=banco|generar|historial|reglas, /dnc, /plan-anual, /kanban, /ehs, /ehs/reportes, /reclutamiento/candidatos, /reclutamiento/rutas, /reclutamiento/vacantes, /ajustes.",
      parameters: {
        type: "OBJECT",
        properties: {
          abrir_ahora: {
            type: "BOOLEAN",
            description: "true SOLO si el usuario pidió explícitamente ir o abrir la pantalla ahora mismo.",
          },
          enlaces: {
            type: "ARRAY",
            description: "De 1 a 3 enlaces relevantes para mostrar como botones de acción.",
            items: {
              type: "OBJECT",
              properties: {
                etiqueta: { type: "STRING", description: "Texto corto del botón (ej. Abrir pendientes de Producción)." },
                ruta: { type: "STRING", description: "Ruta interna que inicia con /." },
              },
              required: ["etiqueta", "ruta"],
            },
          },
        },
        required: ["enlaces"],
      },
    },
    allowed: () => true,
    execute: async (args, ctx) => {
      const rawList = Array.isArray(args.enlaces) ? args.enlaces : []
      const aceptados: Array<{ etiqueta: string; ruta: string }> = []
      const rechazados: string[] = []

      for (const item of rawList) {
        if (!item || typeof item !== "object") continue
        const rec = item as Record<string, unknown>
        const etiqueta = typeof rec.etiqueta === "string" ? rec.etiqueta.trim() : ""
        const ruta = typeof rec.ruta === "string" ? rec.ruta.trim() : ""
        if (!etiqueta || !ruta) continue
        if (rutaPermitida(ctx.role, ruta)) {
          agregarAccion(ctx, etiqueta, ruta)
          aceptados.push({ etiqueta, ruta })
        } else {
          rechazados.push(ruta)
        }
      }

      if (args.abrir_ahora === true && aceptados.length > 0) {
        ctx.widgets.autoNavigate = aceptados[0].ruta
      }

      return {
        enlaces_agregados: aceptados,
        navegacion_automatica: ctx.widgets.autoNavigate ?? null,
        ...(rechazados.length > 0 ? { sin_permiso: rechazados } : {}),
      }
    },
  },
  {
    declaration: {
      name: "mostrar_grafica",
      description:
        "Muestra una gráfica horizontal limpia dentro de la respuesta (con los colores del sistema) para comparar de 2 a 10 departamentos, puestos, cursos o meses.",
      parameters: {
        type: "OBJECT",
        properties: {
          titulo: { type: "STRING", description: "Título breve de la gráfica (ej. Cumplimiento por departamento)." },
          unidad: { type: "STRING", description: "Sufijo corto opcional (ej. %, pendientes, cursos)." },
          meta: { type: "NUMBER", description: "Meta de referencia opcional (ej. 80 para cumplimiento)." },
          barras: {
            type: "ARRAY",
            description: "Serie de 2 a 10 elementos a graficar.",
            items: {
              type: "OBJECT",
              properties: {
                etiqueta: { type: "STRING", description: "Nombre corto de la fila." },
                valor: { type: "NUMBER", description: "Valor numérico." },
              },
              required: ["etiqueta", "valor"],
            },
          },
        },
        required: ["titulo", "barras"],
      },
    },
    allowed: () => true,
    execute: async (args, ctx) => {
      const titulo = typeof args.titulo === "string" ? args.titulo.trim() : "Comparativo"
      const unidad = typeof args.unidad === "string" ? args.unidad.trim() : undefined
      const meta = typeof args.meta === "number" && Number.isFinite(args.meta) ? args.meta : undefined
      const rawBarras = Array.isArray(args.barras) ? args.barras : []
      const items = rawBarras
        .flatMap(item => {
          if (!item || typeof item !== "object") return []
          const r = item as Record<string, unknown>
          const label = typeof r.etiqueta === "string" ? r.etiqueta.trim() : ""
          const value = typeof r.valor === "number" && Number.isFinite(r.valor) ? Number(r.valor.toFixed(1)) : NaN
          return label && Number.isFinite(value) ? [{ label, value }] : []
        })
        .slice(0, 10)

      if (items.length < 2) {
        return { error: "Se requieren al menos 2 elementos numéricos para mostrar una gráfica." }
      }

      ctx.widgets.chart = { title: titulo, unit: unidad, target: meta, items }
      return { grafica_lista: true, elementos: items.length }
    },
  },
  {
    declaration: {
      name: "preparar_exportacion",
      description:
        "Agrega un botón de descarga directa en Excel (.xlsx) o PDF (.pdf) dentro del chat para exportar listas operativas reales.",
      parameters: {
        type: "OBJECT",
        properties: {
          reporte: {
            type: "STRING",
            enum: [
              "pendientes_curso",
              "contratos_prueba",
              "cumplimiento_capacitacion",
              "hallazgos_seguridad",
              "hallazgos_sin_evidencia",
              "evaluaciones_pendientes",
              "cumplimiento_evaluaciones",
              "compromisos_desempeno",
              "elegibles_promocion",
              "grupos_curso",
              "reporte_mensual_capacitacion",
              "directorio_plantilla",
            ],
            description: "Tipo de reporte a exportar.",
          },
          formato: {
            type: "STRING",
            enum: ["excel", "pdf"],
            description: "Formato solicitado por el usuario (excel por defecto si pide tabla/lista).",
          },
          curso: { type: "STRING", description: "Nombre del curso (para pendientes_curso)." },
          departamento: { type: "STRING", description: "Filtro opcional de departamento." },
          turno: { type: "STRING", description: "Filtro opcional de turno (para directorio_plantilla)." },
          dias: { type: "NUMBER", description: "Ventana de días opcional (para contratos_prueba o evaluaciones_pendientes)." },
          solo_vencidos: { type: "BOOLEAN", description: "Solo vencidos (para hallazgos_seguridad)." },
          modalidad: { type: "STRING", enum: ["semestrales", "mensuales"], description: "Modalidad (para cumplimiento_evaluaciones; semestrales por defecto)." },
          evaluador: { type: "STRING", description: "Nombre parcial de un evaluador (para cumplimiento_evaluaciones)." },
          solo_pendientes: { type: "BOOLEAN", description: "Solo pendientes de entrega o de físico (para cumplimiento_evaluaciones)." },
          tamano: { type: "NUMBER", description: "Máximo por grupo (para grupos_curso)." },
          agrupar_por: { type: "STRING", enum: ["turno", "departamento", "turno_departamento"], description: "Criterio (para grupos_curso)." },
          mes: { type: "STRING", description: "Mes YYYY-MM (para reporte_mensual_capacitacion)." },
        },
        required: ["reporte", "formato"],
      },
    },
    allowed: () => true,
    execute: async (args, ctx) => {
      const reporte = args.reporte as TipoExportacionAsistente
      const formato = args.formato === "pdf" ? "pdf" : "excel"

      const rutaPermiso =
        reporte === "hallazgos_seguridad" || reporte === "hallazgos_sin_evidencia"
          ? SAFETY_HOME_PATH
          : reporte === "evaluaciones_pendientes"
            ? DESEMPENO.routes.pending
            : reporte === "cumplimiento_evaluaciones"
              ? CUMPLIMIENTO_PATH
              : reporte === "compromisos_desempeno"
                ? DESEMPENO.routes.home
                : reporte === "elegibles_promocion"
                  ? PROMOCIONES_PATH
                  : reporte === "reporte_mensual_capacitacion"
                    ? PLAN_ANUAL_PATH
                    : reporte === "contratos_prueba" || reporte === "directorio_plantilla"
                      ? HR_EMPLOYEES_PATH
                      : PLANTILLA_PATH

      // El cumplimiento de evaluaciones es solo de quien abre Cumplimiento (igual que el servidor).
      const permitido = reporte === "cumplimiento_evaluaciones" || reporte === "reporte_mensual_capacitacion"
        ? canAccessRoute(ctx.role, rutaPermiso)
        : canAccessRoute(ctx.role, rutaPermiso) || canAccessRoute(ctx.role, PLANTILLA_PATH)
      if (!permitido) {
        return { error: "Tu rol no tiene acceso para exportar este reporte." }
      }

      const params: Record<string, string | number | boolean> = {}
      if (typeof args.curso === "string" && args.curso.trim()) params.curso = args.curso.trim()
      if (typeof args.departamento === "string" && args.departamento.trim()) params.departamento = args.departamento.trim()
      if (typeof args.turno === "string" && args.turno.trim()) params.turno = args.turno.trim()
      if (typeof args.dias === "number" && Number.isFinite(args.dias)) params.dias = Math.round(args.dias)
      if (args.solo_vencidos === true) params.solo_vencidos = true
      if (args.modalidad === "mensuales") params.modalidad = "mensuales"
      if (typeof args.evaluador === "string" && args.evaluador.trim()) params.evaluador = args.evaluador.trim()
      if (args.solo_pendientes === true) params.solo_pendientes = true
      if (typeof args.tamano === "number" && Number.isFinite(args.tamano)) params.tamano = Math.round(args.tamano)
      if (typeof args.agrupar_por === "string") params.agrupar_por = args.agrupar_por
      if (typeof args.mes === "string" && args.mes.trim()) params.mes = args.mes.trim()

      const nombres: Record<TipoExportacionAsistente, string> = {
        pendientes_curso: params.curso ? `Pendientes · ${params.curso}` : "Cursos pendientes",
        contratos_prueba: "Contratos a prueba",
        cumplimiento_capacitacion: "Cumplimiento de capacitación",
        hallazgos_seguridad: params.solo_vencidos ? "Hallazgos vencidos" : "Hallazgos Safe Walk",
        hallazgos_sin_evidencia: "Hallazgos sin evidencia",
        evaluaciones_pendientes: "Evaluaciones pendientes",
        cumplimiento_evaluaciones: params.evaluador ? `Evaluaciones · ${params.evaluador}` : "Cumplimiento de evaluaciones",
        compromisos_desempeno: "Compromisos de desempeño",
        elegibles_promocion: "Elegibles a promoción",
        grupos_curso: params.curso ? `Grupos · ${params.curso}` : "Grupos del curso",
        reporte_mensual_capacitacion: params.mes ? `Reporte ${params.mes}` : "Reporte del mes",
        directorio_plantilla: "Plantilla activa",
        // Los oficiales van por descargar_reporte_seguridad; aquí solo completan el tipo.
        safe_walk_oficial: "Reporte Safe Walk",
        accidentes_oficial: "Reporte de accidentes",
        auditoria_curso: "Auditoría de curso",
        formato_it: "Formato IT",
        reporte_capacitacion: "Reporte de capacitación",
        reporte_categorias: "Reporte de categorías",
      }

      const label = `Descargar ${formato === "pdf" ? "PDF" : "Excel"} · ${nombres[reporte]}`
      const lista = ctx.widgets.exports ?? []
      if (lista.length < 3) {
        ctx.widgets.exports = [
          ...lista,
          {
            id: `exp_${lista.length + 1}_${Date.now()}`,
            label: label.slice(0, 56),
            format: formato,
            report: reporte,
            params,
          },
        ]
      }
      return { boton_descarga_agregado: true, etiqueta: label, formato, parametros: params }
    },
  },
  {
    declaration: {
      name: "proponer_incidencia",
      description:
        "Propone registrar un retardo, una omisión de marcaje o un incumplimiento de reglamento a un empleado. NO guarda: muestra una tarjeta con el resumen y el usuario la confirma. Si el día ya tenía registro, lo nuevo se SUMA a lo que había. Úsala cuando pidan registrar, capturar o anotar uno de esos tres. Para actas administrativas no la uses: indica el botón + > Incidencias.",
      parameters: {
        type: "OBJECT",
        properties: {
          tipo: { type: "STRING", enum: ["retardo", "omision", "incumplimiento"], description: "Qué registrar." },
          numero_empleado: { type: "STRING", description: "Número de empleado." },
          fecha: { type: "STRING", description: "YYYY-MM-DD; por defecto hoy." },
          cantidad: { type: "NUMBER", description: "Cuántos retardos o incumplimientos (1 por defecto). No aplica a omisiones." },
          minutos: { type: "NUMBER", description: "Solo retardo: minutos de retardo." },
          tipos_omision: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "Solo omisión: qué marcajes faltaron (entrada, salida, salida_comida, regreso_comida).",
          },
        },
        required: ["tipo", "numero_empleado"],
      },
    },
    allowed: role => ROLE_POLICIES[role].canCapturePlantilla && canAccessRoute(role, HR_EMPLOYEES_PATH),
    execute: async (args, ctx) => {
      const tipo = (["retardo", "omision", "incumplimiento"].includes(String(args.tipo)) ? args.tipo : "retardo") as TipoIncidenciaAsistente
      const config: RegistroPorDiaConfig = tipo === "retardo" ? RETARDOS_CONFIG : tipo === "omision" ? OMISIONES_MARCAJE_CONFIG : INCUMPLIMIENTOS_CONFIG
      const numero = typeof args.numero_empleado === "string" ? args.numero_empleado.trim() : String(args.numero_empleado ?? "").trim()
      if (!numero) return { error: "Falta el número de empleado." }

      const hoy = getTodayInTimeZone()
      const pad = (n: number) => String(n).padStart(2, "0")
      const fecha = typeof args.fecha === "string" && isValidDate(args.fecha) ? args.fecha : `${hoy.year}-${pad(hoy.month)}-${pad(hoy.day)}`
      if (fecha > `${hoy.year}-${pad(hoy.month)}-${pad(hoy.day)}`) return { error: "No se pueden registrar fechas futuras." }

      const { data: empleado, error: errorEmpleado } = await ctx.supabase.from("employees").select("numero, nombre").eq("numero", numero).maybeSingle()
      if (errorEmpleado) return { error: "No se pudo consultar la plantilla." }
      if (!empleado) return { error: `No encontré al empleado ${numero} en Plantilla.` }

      // Lo nuevo del pedido.
      const tiposPedidos = Array.isArray(args.tipos_omision)
        ? TIPOS_OMISION_MARCAJE.map(t => t.value).filter(valor => (args.tipos_omision as unknown[]).includes(valor))
        : []
      if (tipo === "omision" && tiposPedidos.length === 0) return { error: "Falta qué marcaje omitió (entrada, salida, salida a comer o regreso de comer); pregúntaselo al usuario." }
      const cantidad = tipo === "omision" ? tiposPedidos.length : Math.max(1, Math.round(typeof args.cantidad === "number" ? args.cantidad : 1))
      const minutos = tipo === "retardo" ? Math.max(0, Math.round(typeof args.minutos === "number" ? args.minutos : 0)) : 0

      // Lo que ya había ese día: se suma (y en omisiones se unen los tipos).
      const [anio, mes, dia] = fecha.split("-")
      const columnas = ["cantidad", config.conMinutos && "minutos", config.tipos && "tipos"].filter(Boolean).join(", ")
      const { data: previo, error: errorPrevio } = await ctx.supabase.from(config.tabla).select(columnas)
        .eq("numero_empleado", numero).eq("mes", `${anio}-${mes}`).eq("dia", Number(dia)).maybeSingle()
      if (errorPrevio) return { error: "No se pudo revisar lo registrado ese día." }
      const filaPrevia = previo as { cantidad: number; minutos?: number; tipos?: string[] } | null
      const anterior = filaPrevia ? { cantidad: filaPrevia.cantidad, minutos: filaPrevia.minutos ?? 0, tipos: filaPrevia.tipos ?? [] } : null

      const tiposFinales = tipo === "omision"
        ? TIPOS_OMISION_MARCAJE.map(t => t.value).filter(valor => tiposPedidos.includes(valor) || anterior?.tipos?.includes(valor))
        : undefined
      const valores = {
        cantidad: tipo === "omision" ? tiposFinales!.length : (anterior?.cantidad ?? 0) + cantidad,
        minutos: (anterior?.minutos ?? 0) + minutos,
        ...(tiposFinales ? { tipos: tiposFinales } : {}),
      }
      if (valores.cantidad > MAX_CANTIDAD || valores.minutos > MAX_CANTIDAD) return { error: "La cantidad es demasiado grande." }
      if (anterior && tipo === "omision" && valores.cantidad === anterior.cantidad) {
        return { error: "Esas omisiones ya estaban registradas ese día; no hay nada nuevo que guardar." }
      }

      const lista = ctx.widgets.confirmaciones ?? []
      if (lista.length >= 3) return { error: "Ya hay 3 registros por confirmar en esta respuesta." }
      ctx.widgets.confirmaciones = [...lista, {
        id: `conf_${Date.now()}_${lista.length + 1}`,
        tipo,
        numero,
        nombre: (empleado as { nombre: string }).nombre,
        fecha,
        valores,
        anterior,
      }]
      return {
        tarjeta_para_confirmar: true,
        empleado: (empleado as { nombre: string }).nombre,
        fecha,
        ya_tenia: anterior,
        quedara: valores,
        nota: "Aún no se guarda: dile al usuario que revise la tarjeta y pulse Confirmar.",
      }
    },
  },
  {
    declaration: {
      name: "proponer_seguimiento_ingreso",
      description:
        "Propone cambiar el seguimiento de ingreso de un nuevo ingreso: tipo de contrato (A prueba / Indeterminado) o el estatus del RG-REC-048 (Pendiente / Entregado). NO lo guarda: muestra una tarjeta y el usuario pulsa Confirmar. Úsala cuando digan \"ya entregó su RG-REC-048\", \"pásalo a indeterminado\" o similar.",
      parameters: {
        type: "OBJECT",
        properties: {
          numero_empleado: { type: "STRING", description: "Número de empleado." },
          tipo_contrato: { type: "STRING", enum: ["A prueba", "Indeterminado"], description: "Nuevo tipo de contrato, si cambia." },
          rg_rec_048: { type: "STRING", enum: ["Pendiente", "Entregado"], description: "Nuevo estatus del RG-REC-048, si cambia." },
        },
        required: ["numero_empleado"],
      },
    },
    allowed: role => ROLE_POLICIES[role].canEdit && (canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH)),
    execute: async (args, ctx) => {
      const numero = String(args.numero_empleado ?? "").trim()
      if (!numero) return { error: "Falta el número de empleado." }
      const tipo = args.tipo_contrato === "A prueba" || args.tipo_contrato === "Indeterminado" ? args.tipo_contrato : null
      const rg = args.rg_rec_048 === "Pendiente" || args.rg_rec_048 === "Entregado" ? args.rg_rec_048 : null
      if (!tipo && !rg) return { error: "Falta qué cambiar: el tipo de contrato o el RG-REC-048; pregúntaselo al usuario." }

      const { data, error } = await ctx.supabase.from("nuevo_ingreso")
        .select("id, numero, nombre, tipo_contrato, rg_rec_048").eq("numero", numero).maybeSingle()
      if (error) return { error: "No se pudo consultar el seguimiento de ingreso." }
      if (!data) return { error: `El empleado ${numero} no está en seguimiento de nuevo ingreso.` }
      const ingreso = data as { id: string; numero: string; nombre: string; tipo_contrato: "A prueba" | "Indeterminado" | null; rg_rec_048: "Pendiente" | "Entregado" }

      const cambiaTipo = tipo !== null && tipo !== ingreso.tipo_contrato
      const cambiaRg = rg !== null && rg !== ingreso.rg_rec_048
      if (!cambiaTipo && !cambiaRg) return { error: "Ya estaba así; no hay nada que cambiar." }

      const lista = ctx.widgets.seguimientosIngreso ?? []
      if (lista.length >= 3) return { error: "Ya hay 3 cambios de seguimiento por confirmar en esta respuesta." }
      ctx.widgets.seguimientosIngreso = [...lista, {
        id: `seg_${ingreso.id}_${Date.now()}`,
        ingreso_id: ingreso.id,
        numero: ingreso.numero,
        nombre: ingreso.nombre,
        ...(cambiaTipo ? { tipo_contrato: tipo! } : {}),
        ...(cambiaRg ? { rg_rec_048: rg! } : {}),
        anterior: { tipo_contrato: ingreso.tipo_contrato ?? "A prueba", rg_rec_048: ingreso.rg_rec_048 },
      }]
      return {
        tarjeta_para_confirmar: true,
        empleado: ingreso.nombre,
        nota: "Aún no se guarda: dile al usuario en una línea que revise la tarjeta y pulse Confirmar.",
      }
    },
  },
  {
    declaration: {
      name: "preparar_formato_recontratacion",
      description:
        "Prepara el formato de recontratación (contrato indeterminado) de un nuevo ingreso para imprimirlo: muestra una tarjeta con el botón Imprimir. Úsala cuando pidan imprimir o sacar su formato de recontratación o de contrato indeterminado.",
      parameters: {
        type: "OBJECT",
        properties: {
          numero_empleado: { type: "STRING", description: "Número de empleado." },
          rg_entregado: { type: "STRING", enum: ["SI", "NO", "BLANCO"], description: "Casilla \"RG-REC-048 requisitado y entregado\". Por defecto BLANCO (se llena a mano)." },
          autoriza_indeterminado: { type: "STRING", enum: ["SI", "NO", "BLANCO"], description: "Casilla \"¿Autoriza contrato indeterminado?\". Por defecto BLANCO." },
          area_no_entrego: { type: "BOOLEAN", description: "Mostrar «El área no entregó» en evaluaciones sin calificación (por defecto sí)." },
        },
        required: ["numero_empleado"],
      },
    },
    allowed: role => ROLE_POLICIES[role].canEdit && (canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH)),
    execute: async (args, ctx) => {
      const numero = String(args.numero_empleado ?? "").trim()
      if (!numero) return { error: "Falta el número de empleado." }
      const respuesta = (valor: unknown) => valor === "SI" || valor === "NO" ? valor : "BLANCO"

      const { data, error } = await ctx.supabase.from("nuevo_ingreso").select("id, numero, nombre").eq("numero", numero).maybeSingle()
      if (error) return { error: "No se pudo consultar el nuevo ingreso." }
      if (!data) return { error: `El empleado ${numero} no está en nuevo ingreso; el formato solo aplica a ellos.` }
      const ingreso = data as { id: string; numero: string; nombre: string }

      const lista = ctx.widgets.formatosRecontratacion ?? []
      if (lista.length >= 3) return { error: "Ya hay 3 formatos listos en esta respuesta." }
      ctx.widgets.formatosRecontratacion = [...lista, {
        id: `formato_${ingreso.id}_${Date.now()}`,
        ingreso_id: ingreso.id,
        numero: ingreso.numero,
        nombre: ingreso.nombre,
        opciones: { rg: respuesta(args.rg_entregado), autoriza: respuesta(args.autoriza_indeterminado), observacion: args.area_no_entrego !== false },
      }]
      return {
        tarjeta_para_imprimir: true,
        empleado: ingreso.nombre,
        nota: "Dile al usuario en una línea que pulse Imprimir en la tarjeta.",
      }
    },
  },
  {
    declaration: {
      name: "proponer_recordatorio",
      description:
        "Propone crear una tarjeta en el Kanban (un recordatorio con fecha o una actividad). NO la crea: muestra una tarjeta y el usuario pulsa Confirmar. Por defecto el responsable es el usuario; si menciona a otra persona del Kanban, ponla como responsable. Úsala cuando pidan \"recuérdame…\", \"recuérdale a…\", \"agenda…\" o crear una tarea o tarjeta.",
      parameters: {
        type: "OBJECT",
        properties: {
          titulo: { type: "STRING", description: "Título corto y claro (máx. ~80 caracteres), en infinitivo: \"Revisar evaluaciones de Producción\"." },
          fecha: { type: "STRING", description: "Fecha límite YYYY-MM-DD (convierte \"el viernes\" o \"mañana\" a fecha)." },
          descripcion: { type: "STRING", description: "Detalle opcional." },
          prioridad: { type: "STRING", enum: ["alta", "media", "baja"], description: "Media por defecto." },
          tipo: { type: "STRING", enum: ["recordatorio", "actividad"], description: "Recordatorio por defecto." },
          responsable: { type: "STRING", description: "Nombre de otra persona del Kanban, si el recordatorio es para ella." },
        },
        required: ["titulo"],
      },
    },
    allowed: role => canAccessRoute(role, TRAINING_WORKSPACE_PATH),
    execute: async (args, ctx) => {
      const titulo = typeof args.titulo === "string" ? args.titulo.trim().slice(0, 120) : ""
      if (!titulo) return { error: "Falta el título del recordatorio." }
      const hoy = getTodayInTimeZone()
      const pad = (n: number) => String(n).padStart(2, "0")
      const hoyIso = `${hoy.year}-${pad(hoy.month)}-${pad(hoy.day)}`
      const fecha = typeof args.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.fecha) ? args.fecha : null
      if (fecha && fecha < hoyIso) return { error: "La fecha ya pasó; pide otra al usuario." }

      const { data: miembros, error } = await ctx.supabase.rpc("kanban_miembros")
      if (error) return { error: "No se pudo consultar a las personas del Kanban." }
      const lista = (miembros ?? []) as { user_id: string; nombre: string }[]
      let responsable = lista.find(m => m.user_id === ctx.userId)
      if (typeof args.responsable === "string" && args.responsable.trim()) {
        const buscado = normalizar(args.responsable)
        const coincidencias = lista.filter(m => normalizar(m.nombre).includes(buscado) || buscado.split(/\s+/).every(p => normalizar(m.nombre).includes(p)))
        if (coincidencias.length === 0) return { error: `No encontré a "${args.responsable}" en el Kanban.`, personas: lista.map(m => m.nombre).slice(0, 20) }
        if (coincidencias.length > 1) return { error: "Hay varias personas con ese nombre; pide al usuario que elija.", opciones: coincidencias.map(m => m.nombre) }
        responsable = coincidencias[0]
      }
      if (!responsable) return { error: "No encontré tu usuario en el Kanban." }

      const propuestas = ctx.widgets.recordatorios ?? []
      if (propuestas.length >= 3) return { error: "Ya hay 3 tarjetas por confirmar en esta respuesta." }
      const prioridad = args.prioridad === "alta" || args.prioridad === "baja" ? args.prioridad : "media"
      ctx.widgets.recordatorios = [...propuestas, {
        id: `rec_${Date.now()}_${propuestas.length + 1}`,
        tipo: args.tipo === "actividad" ? "actividad" : "recordatorio",
        titulo,
        descripcion: typeof args.descripcion === "string" ? args.descripcion.trim().slice(0, 500) : "",
        fecha_limite: fecha,
        prioridad,
        responsable_id: responsable.user_id,
        responsable_nombre: responsable.nombre,
      }]
      return {
        tarjeta_para_confirmar: true,
        responsable: responsable.nombre,
        fecha_limite: fecha,
        nota: "Aún no se crea: dile al usuario que revise la tarjeta y pulse Confirmar.",
      }
    },
  },
  {
    declaration: {
      name: "descargar_reporte_capacitacion",
      description:
        "Agrega el botón para descargar los reportes OFICIALES de Capacitación, idénticos a los de las acciones rápidas: auditoria (Excel de un curso: quién lo tomó, calificación y estado), formato_it (Excel para la plataforma de IT de un curso en una fecha de aplicación; requiere código de curso y fecha), reporte_general (Excel de plantilla, puestos y cursos) o categorias (reporte de Categorías en PDF o Excel). Para formato_it, si falta el código o la fecha, pídeselos al usuario antes de llamarla.",
      parameters: {
        type: "OBJECT",
        properties: {
          reporte: { type: "STRING", enum: ["auditoria", "formato_it", "reporte_general", "categorias"], description: "Qué reporte." },
          curso: { type: "STRING", description: "Nombre del curso (auditoria y formato_it)." },
          codigo_curso: { type: "STRING", description: "Código del curso en la plataforma de IT (formato_it)." },
          fecha: { type: "STRING", description: "Fecha de aplicación YYYY-MM-DD (formato_it)." },
          formato: { type: "STRING", enum: ["pdf", "excel"], description: "Solo categorias (pdf por defecto)." },
        },
        required: ["reporte"],
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, PROMOCIONES_PATH),
    execute: async (args, ctx) => {
      const reporte = String(args.reporte)
      if (reporte === "categorias") {
        if (!canAccessRoute(ctx.role, PROMOCIONES_PATH)) return { error: "Tu rol no tiene acceso a Categorías." }
      } else if (!canAccessRoute(ctx.role, PLANTILLA_PATH) || ROLE_POLICIES[ctx.role].employeesOnly) {
        return { error: "Tu rol no tiene acceso a los reportes de cursos." }
      }

      const params: Record<string, string> = {}
      let tipo: TipoExportacionAsistente
      let etiqueta: string
      let formato: "excel" | "pdf" = "excel"

      if (reporte === "auditoria" || reporte === "formato_it") {
        const nombre = typeof args.curso === "string" ? args.curso.trim() : ""
        if (!nombre) return { error: "Falta el nombre del curso." }
        const { data, error } = await ctx.supabase.from("courses").select("id, name")
        if (error) return { error: "No se pudo consultar el catálogo de cursos." }
        const encontrados = buscarCursos((data ?? []) as { id: string; name: string }[], nombre)
        if (encontrados.length === 0) {
          return { error: "No encontré ese curso.", parecidos: cursosParecidos((data ?? []) as { id: string; name: string }[], nombre).map(c => c.name) }
        }
        if (encontrados.length > 1) {
          return { error: "Hay varios cursos con ese nombre; pide al usuario que elija uno.", opciones: encontrados.slice(0, 8).map(c => c.name) }
        }
        params.course_id = encontrados[0].id
        params.curso = encontrados[0].name
        if (reporte === "formato_it") {
          const codigo = typeof args.codigo_curso === "string" ? args.codigo_curso.trim() : ""
          const fecha = typeof args.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.fecha) ? args.fecha : ""
          if (!codigo || !fecha) return { error: "Para el Formato IT faltan el código del curso y la fecha de aplicación (YYYY-MM-DD); pídeselos al usuario." }
          params.codigo = codigo
          params.fecha = fecha
          tipo = "formato_it"
          etiqueta = `Descargar Excel · Formato IT · ${encontrados[0].name}`
        } else {
          tipo = "auditoria_curso"
          etiqueta = `Descargar Excel · Auditoría · ${encontrados[0].name}`
        }
      } else if (reporte === "categorias") {
        formato = args.formato === "excel" ? "excel" : "pdf"
        tipo = "reporte_categorias"
        etiqueta = `Descargar ${formato === "pdf" ? "PDF" : "Excel"} · Reporte de categorías`
      } else {
        tipo = "reporte_capacitacion"
        etiqueta = "Descargar Excel · Reporte de capacitación"
      }

      const lista = ctx.widgets.exports ?? []
      if (lista.length < 3) {
        ctx.widgets.exports = [
          ...lista,
          { id: `exp_${lista.length + 1}_${Date.now()}`, label: etiqueta.slice(0, 56), format: formato, report: tipo, params },
        ]
      }
      return { boton_descarga_agregado: true, etiqueta, nota: "Es el mismo archivo que generan las acciones rápidas." }
    },
  },
  {
    declaration: {
      name: "descargar_reporte_seguridad",
      description:
        "Agrega el botón para descargar el reporte OFICIAL semanal en PDF, idéntico al de Reports (/ehs/reportes): Safe Walk (hallazgos con fotos de evidencia y de cierre) o Accidentes. Úsala siempre que pidan el reporte de Safe Walk, de seguridad, de hallazgos o de accidentes de una semana (no preparar_exportacion).",
      parameters: {
        type: "OBJECT",
        properties: {
          reporte: { type: "STRING", enum: ["safe_walk", "accidentes"], description: "Qué reporte oficial." },
          semana: { type: "NUMBER", description: "Semana ISO (1-53). Sin semana ni fecha, la semana actual." },
          anio: { type: "NUMBER", description: "Año de la semana ISO (por defecto el actual)." },
          fecha: { type: "STRING", description: "Una fecha YYYY-MM-DD dentro de la semana deseada (alternativa a semana)." },
          filtro: {
            type: "STRING",
            enum: ["todos", "vencidos", "Abierto", "En seguimiento", "Cerrado"],
            description: "Solo Safe Walk: qué hallazgos incluir (todos por defecto), igual que el filtro de Reports.",
          },
        },
        required: ["reporte"],
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_REPORTS_PATH),
    execute: async (args, ctx) => {
      const reporte = args.reporte === "accidentes" ? "accidentes" : "safe_walk"
      const hoy = getTodayInTimeZone()
      const pad = (n: number) => String(n).padStart(2, "0")
      const hoyIso = `${hoy.year}-${pad(hoy.month)}-${pad(hoy.day)}`

      // Lunes de la semana pedida: por fecha, por semana ISO o la actual.
      let lunes = inicioSemana(hoyIso)
      if (typeof args.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.fecha)) {
        lunes = inicioSemana(args.fecha)
      } else if (typeof args.semana === "number" && args.semana >= 1 && args.semana <= 53) {
        const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : hoy.year
        // La semana 1 ISO es la que contiene el 4 de enero.
        lunes = sumarDias(inicioSemana(`${anio}-01-04`), (Math.round(args.semana) - 1) * 7)
      }
      if (lunes > inicioSemana(hoyIso)) return { error: "Esa semana todavía no empieza." }

      const filtros = ["todos", "vencidos", "Abierto", "En seguimiento", "Cerrado"]
      const filtro = reporte === "safe_walk" && typeof args.filtro === "string" && filtros.includes(args.filtro) ? args.filtro : "todos"
      const { semana, anio } = semanaIso(lunes)
      const detalle = filtro === "todos" ? "" : ` · ${filtro === "vencidos" ? "Vencidos" : filtro}`
      const label = `Descargar PDF · ${reporte === "safe_walk" ? "Safe Walk" : "Accidentes"} · Semana ${semana} ${anio}${detalle}`

      const lista = ctx.widgets.exports ?? []
      if (lista.length < 3) {
        ctx.widgets.exports = [
          ...lista,
          {
            id: `exp_${lista.length + 1}_${Date.now()}`,
            label: label.slice(0, 56),
            format: "pdf",
            report: reporte === "safe_walk" ? "safe_walk_oficial" : "accidentes_oficial",
            params: { lunes, filtro },
          },
        ]
      }
      return {
        boton_descarga_agregado: true,
        etiqueta: label,
        semana_iso: semana,
        anio,
        nota: "Es el mismo PDF que genera Reports; con fotos puede tardar unos segundos en armarse al pulsar el botón.",
      }
    },
  },
  {
    declaration: {
      name: "diagnosticar_capacitacion",
      description:
        "Análisis y recomendaciones cruzando 5 fuentes por departamento: cumplimiento de cursos requeridos, necesidades DNC, promedio y pendientes de evaluaciones de desempeño, incidencias/retardos y hallazgos de seguridad vencidos. Úsala cuando pregunten qué departamento necesita más capacitación o atención y por qué.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: { type: "NUMBER", description: "Año de referencia opcional (por defecto el actual)." },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_DASHBOARD_PATH) || canAccessRoute(role, PLANTILLA_PATH),
    execute: async (args, ctx) => {
      const { meta_capacitacion: metaCapacitacion } = await leerMetas(ctx.supabase)
      const { supabase, role } = ctx
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const hoyIso = fechaHoyIso()
      const veSeguridad = canAccessRoute(role, SAFETY_HOME_PATH)

      const [depts, positions, posCourses, employees, empCourses, dncReps, dncNecs, evals, ingresos, retardos, hallazgos] =
        await Promise.all([
          leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
          leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
          leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
          leerTodas<{ id: string; numero: string | null; puesto: string | null; departamento: string | null }>(
            supabase,
            "employees",
            "id, numero, puesto, departamento",
          ),
          leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(
            supabase,
            "employee_courses",
            "employee_id, course_id, calificacion",
          ),
          leerTodas<{ id: string; department_id: string }>(
            supabase,
            "dnc_reportes",
            "id, department_id",
            t => t.select("id, department_id").eq("anio", anio),
          ),
          leerTodas<{ reporte_id: string }>(
            supabase,
            "dnc_necesidades",
            "reporte_id, dnc_reportes!inner(anio)",
            t => t.select("reporte_id, dnc_reportes!inner(anio)").eq("dnc_reportes.anio", anio),
          ),
          leerTodas<{ numero_empleado: string | null; calificacion_final: number | null }>(
            supabase,
            "evaluaciones_desempeno",
            "numero_empleado, calificacion_final",
            t => t.select("numero_empleado, calificacion_final").ilike("periodo", `%${anio}%`),
          ),
          leerTodas<{
            numero: string | null
            departamento: string | null
            tipo_contrato: string | null
            eval_1_fecha: string | null
            eval_1_calificacion: number | null
            eval_2_fecha: string | null
            eval_2_calificacion: number | null
            eval_3_fecha: string | null
            eval_3_calificacion: number | null
          }>(
            supabase,
            "nuevo_ingreso",
            "numero, departamento, tipo_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion",
          ),
          leerTodas<{ numero_empleado: string | null; cantidad: number | null }>(
            supabase,
            "retardos",
            "numero_empleado, cantidad",
            t => t.select("numero_empleado, cantidad").like("mes", `${anio}-%`),
          ),
          veSeguridad
            ? leerTodas<{ departments: string[] | null; status: string | null; deadline: string | null; finding_date: string | null }>(
                supabase,
                "safety_findings",
                "departments, status, deadline, finding_date",
              )
            : Promise.resolve([]),
        ])

      const deptByKey = new Map(depts.map(d => [normalizar(d.name), d]))
      const posByKey = new Map(positions.map(p => [`${normalizar(p.name)}|${p.department_id}`, p]))
      const reqByPos = new Map<string, Set<string>>()
      for (const pc of posCourses) {
        const set = reqByPos.get(pc.position_id) ?? new Set<string>()
        set.add(pc.course_id)
        reqByPos.set(pc.position_id, set)
      }
      // La mejor calificación de cada persona en cada curso, igual en todas las consultas.
      const takenByEmp = mapaDeTomados(empCourses)

      type Diag = {
        id: string
        nombre: string
        empleados: number
        asignados: number
        aprobados: number
        pendientes: number
        dnc: number
        evalSuma: number
        evalCount: number
        evalsIngresoVencidas: number
        retardos: number
        hallazgosVencidos: number
      }
      const stats = new Map<string, Diag>()
      for (const d of depts) {
        stats.set(d.id, {
          id: d.id,
          nombre: d.name,
          empleados: 0,
          asignados: 0,
          aprobados: 0,
          pendientes: 0,
          dnc: 0,
          evalSuma: 0,
          evalCount: 0,
          evalsIngresoVencidas: 0,
          retardos: 0,
          hallazgosVencidos: 0,
        })
      }

      const deptIdPorNumero = new Map<string, string>()
      for (const emp of employees) {
        if (!emp.departamento) continue
        const dept = deptByKey.get(normalizar(emp.departamento))
        if (!dept) continue
        const st = stats.get(dept.id)!
        st.empleados += 1
        if (emp.numero) deptIdPorNumero.set(emp.numero, dept.id)
        if (!emp.puesto) continue
        const pos = posByKey.get(`${normalizar(emp.puesto)}|${dept.id}`)
        const req = pos ? reqByPos.get(pos.id) : undefined
        if (!req?.size) continue
        const taken = takenByEmp.get(emp.id)
        for (const cid of req) {
          st.asignados += 1
          const cal = taken?.get(cid)
          if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) st.aprobados += 1
          else st.pendientes += 1
        }
      }

      const repDept = new Map(dncReps.map(r => [r.id, r.department_id]))
      for (const n of dncNecs) {
        const dId = repDept.get(n.reporte_id)
        if (dId && stats.has(dId)) stats.get(dId)!.dnc += 1
      }

      for (const ev of evals) {
        const dId = ev.numero_empleado ? deptIdPorNumero.get(ev.numero_empleado) : undefined
        if (!dId || typeof ev.calificacion_final !== "number") continue
        const st = stats.get(dId)!
        st.evalSuma += ev.calificacion_final
        st.evalCount += 1
      }

      for (const ing of ingresos) {
        if (ing.tipo_contrato === "Indeterminado") continue
        if (ing.numero && !deptIdPorNumero.has(ing.numero)) continue
        const dId = (ing.numero ? deptIdPorNumero.get(ing.numero) : undefined) ?? (ing.departamento ? deptByKey.get(normalizar(ing.departamento))?.id : undefined)
        if (!dId || !stats.has(dId)) continue
        const st = stats.get(dId)!
        if (ing.eval_1_calificacion == null && ing.eval_1_fecha && ing.eval_1_fecha < hoyIso) st.evalsIngresoVencidas += 1
        if (ing.eval_2_calificacion == null && ing.eval_2_fecha && ing.eval_2_fecha < hoyIso) st.evalsIngresoVencidas += 1
        if (ing.eval_3_calificacion == null && ing.eval_3_fecha && ing.eval_3_fecha < hoyIso) st.evalsIngresoVencidas += 1
      }

      for (const r of retardos) {
        const dId = r.numero_empleado ? deptIdPorNumero.get(r.numero_empleado) : undefined
        if (dId && stats.has(dId)) stats.get(dId)!.retardos += r.cantidad ?? 0
      }

      for (const h of hallazgos) {
        const lim = fechaLimiteHallazgo(h.finding_date, h.deadline)
        if (normalizar(h.status ?? "") === "cerrado" || !lim || lim >= hoyIso) continue
        for (const depName of h.departments ?? []) {
          const dept = deptByKey.get(normalizar(depName))
          if (dept && stats.has(dept.id)) stats.get(dept.id)!.hallazgosVencidos += 1
        }
      }

      const ranking = Array.from(stats.values())
        .filter(s => s.empleados > 0)
        .map(s => {
          const cumplimiento = s.asignados > 0 ? Math.round((s.aprobados / s.asignados) * 100) : 100
          const promedioEval = s.evalCount > 0 ? Number((s.evalSuma / s.evalCount).toFixed(1)) : null
          const brechaMeta = Math.max(0, metaCapacitacion - cumplimiento)
          const puntajeUrgencia =
            brechaMeta * 1.4 +
            Math.min(s.pendientes, 60) * 0.6 +
            s.dnc * 3 +
            s.evalsIngresoVencidas * 4 +
            s.hallazgosVencidos * 5 +
            (promedioEval !== null && promedioEval < UMBRAL_CALIFICACION_APROBATORIA ? (UMBRAL_CALIFICACION_APROBATORIA - promedioEval) * 0.8 : 0)

          const motivos: string[] = []
          if (s.asignados > 0 && cumplimiento < metaCapacitacion) motivos.push(`Cumplimiento en ${cumplimiento}% (${s.pendientes} cursos por aprobar)`)
          if (s.dnc > 0) motivos.push(`${s.dnc} necesidades detectadas en DNC ${anio}`)
          if (s.evalsIngresoVencidas > 0) motivos.push(`${s.evalsIngresoVencidas} evaluaciones de nuevo ingreso vencidas`)
          if (promedioEval !== null && promedioEval < UMBRAL_CALIFICACION_APROBATORIA) motivos.push(`Promedio de desempeño de ${promedioEval}`)
          if (s.hallazgosVencidos > 0) motivos.push(`${s.hallazgosVencidos} hallazgos de seguridad vencidos`)
          if (s.retardos >= 10) motivos.push(`${s.retardos} retardos acumulados`)

          return {
            departamento: s.nombre,
            empleados: s.empleados,
            cumplimiento_cursos_pct: cumplimiento,
            cursos_pendientes: s.pendientes,
            necesidades_dnc: s.dnc,
            promedio_desempeno: promedioEval,
            evals_ingreso_vencidas: s.evalsIngresoVencidas,
            hallazgos_vencidos: s.hallazgosVencidos,
            puntaje_prioridad: Number(puntajeUrgencia.toFixed(1)),
            motivos,
          }
        })
        .sort((a, b) => b.puntaje_prioridad - a.puntaje_prioridad)

      const conCursos = ranking.filter(r => r.cursos_pendientes > 0 || r.cumplimiento_cursos_pct < 100).slice(0, 7)
      if (conCursos.length >= 2) {
        ctx.widgets.chart = {
          title: "Cumplimiento de capacitación por departamento",
          unit: "%",
          target: metaCapacitacion,
          items: conCursos.map(r => ({ label: r.departamento, value: r.cumplimiento_cursos_pct })),
        }
      }
      agregarAccion(ctx, "Abrir Dashboard", HR_DASHBOARD_PATH)
      agregarAccion(ctx, "Ver Cursos en Plantilla", `${PLANTILLA_PATH}?seccion=cursos`)
      agregarAccion(ctx, "Abrir DNC", DNC_PATH)

      return {
        anio,
        meta_capacitacion_pct: metaCapacitacion,
        prioridades: ranking.slice(0, 8),
      }
    },
  },
  {
    declaration: {
      name: "resumen_semanal_seguridad",
      description:
        "Corte semanal ISO de Safe Walk (ej. semana 49 o la semana actual): hallazgos detectados, cerrados, abiertos, vencidos, comparativo contra la semana anterior y gráfica automática por departamento.",
      parameters: {
        type: "OBJECT",
        properties: {
          semana: { type: "NUMBER", description: "Número de semana ISO (1 a 53, por defecto la actual)." },
          anio: { type: "NUMBER", description: "Año ISO opcional (por defecto el actual)." },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, ctx) => {
      const semArg = typeof args.semana === "number" && args.semana >= 1 && args.semana <= 53 ? Math.round(args.semana) : undefined
      const anioArg = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : undefined
      const { lunes, semana, anio } = lunesSemanaIso(semArg, anioArg)
      const domingo = sumarDiasIso(lunes, 6)
      const lunesPrev = sumarDiasIso(lunes, -7)
      const domingoPrev = sumarDiasIso(lunes, -1)
      const hoyIso = fechaHoyIso()

      const rows = await leerTodas<{
        title: string | null
        departments: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
      }>(
        ctx.supabase,
        "safety_findings",
        "title, departments, status, deadline, finding_date",
        t => t.select("title, departments, status, deadline, finding_date").gte("finding_date", lunesPrev).lte("finding_date", domingo),
      )

      const actuales = rows.filter(r => r.finding_date && r.finding_date >= lunes && r.finding_date <= domingo)
      const previos = rows.filter(r => r.finding_date && r.finding_date >= lunesPrev && r.finding_date <= domingoPrev)

      let cerrados = 0
      let vencidos = 0
      const porDepto = new Map<string, number>()
      for (const h of actuales) {
        const esCerrado = normalizar(h.status ?? "") === "cerrado"
        if (esCerrado) cerrados += 1
        const lim = fechaLimiteHallazgo(h.finding_date, h.deadline)
        if (!esCerrado && lim && lim < hoyIso) vencidos += 1
        for (const dep of h.departments ?? []) {
          porDepto.set(dep, (porDepto.get(dep) ?? 0) + 1)
        }
      }

      const ranking = Array.from(porDepto.entries())
        .map(([departamento, hallazgos]) => ({ departamento, hallazgos }))
        .sort((a, b) => b.hallazgos - a.hallazgos)

      if (ranking.length >= 2) {
        ctx.widgets.chart = {
          title: `Hallazgos Semana ${semana} por área`,
          unit: "hallazgos",
          items: ranking.slice(0, 8).map(r => ({ label: r.departamento, value: r.hallazgos })),
        }
      }
      agregarAccion(ctx, "Abrir Reports PDF", SAFETY_REPORTS_PATH)
      agregarAccion(ctx, "Abrir Safe Walk", SAFETY_HOME_PATH)

      return {
        semana_iso: semana,
        anio,
        rango: `${lunes} a ${domingo}`,
        detectados: actuales.length,
        cerrados,
        abiertos_o_seguimiento: actuales.length - cerrados,
        vencidos,
        semana_anterior_total: previos.length,
        diferencia_vs_semana_anterior: actuales.length - previos.length,
        por_departamento: ranking.slice(0, 10),
      }
    },
  },
  {
    declaration: {
      name: "estado_bandeja_recorrido",
      description:
        "Consulta las fotografías pendientes de clasificar en Walk Capture (Fotos del recorrido), agrupadas por área, capturista y antigüedad.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Área opcional para filtrar." },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const rows = await leerTodas<{
        department: string | null
        taken_at: string | null
        taken_by_name: string | null
      }>(
        supabase,
        "safety_captures",
        "department, taken_at, taken_by_name",
        t => t.select("department, taken_at, taken_by_name").eq("status", "pendiente"),
      )

      const filtradas = rows.filter(r => !depFiltro || normalizar(r.department ?? "").includes(depFiltro))
      const porArea = new Map<string, number>()
      const porCapturista = new Map<string, number>()
      let masAntigua: string | null = null

      for (const c of filtradas) {
        const area = c.department?.trim() || "Sin área"
        porArea.set(area, (porArea.get(area) ?? 0) + 1)
        const quien = c.taken_by_name?.trim() || "Sin nombre"
        porCapturista.set(quien, (porCapturista.get(quien) ?? 0) + 1)
        const fecha = c.taken_at?.slice(0, 10) ?? null
        if (fecha && (!masAntigua || fecha < masAntigua)) masAntigua = fecha
      }

      return {
        alcance: depFiltro ? args.departamento : "Todas las áreas",
        total_fotos_pendientes: filtradas.length,
        fecha_mas_antigua: masAntigua,
        por_area: Array.from(porArea.entries())
          .map(([area, fotos]) => ({ area, fotos }))
          .sort((a, b) => b.fotos - a.fotos),
        por_capturista: Array.from(porCapturista.entries())
          .map(([capturista, fotos]) => ({ capturista, fotos }))
          .sort((a, b) => b.fotos - a.fotos),
      }
    },
  },
  {
    declaration: {
      name: "hallazgos_sin_evidencia",
      description:
        "Lista hallazgos abiertos o en seguimiento que no tienen evidencia de cumplimiento (o sin fotografía inicial), agrupados por responsable.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Departamento opcional." },
          solo_vencidos: { type: "BOOLEAN", description: "Si es true, solo los ya vencidos." },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const soloVencidos = args.solo_vencidos === true
      const hoyIso = fechaHoyIso()

      const rows = await leerTodas<{
        title: string | null
        departments: string[] | null
        responsibles: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
        evidence_paths: string[] | null
        completion_evidence_paths: string[] | null
      }>(
        supabase,
        "safety_findings",
        "title, departments, responsibles, status, deadline, finding_date, evidence_paths, completion_evidence_paths",
        t => t.select("title, departments, responsibles, status, deadline, finding_date, evidence_paths, completion_evidence_paths").neq("status", "Cerrado"),
      )

      const sinEvidencia = rows
        .map(r => {
          const limite = fechaLimiteHallazgo(r.finding_date, r.deadline)
          const vencido = Boolean(limite && limite < hoyIso)
          return {
            titulo: r.title,
            departamentos: r.departments ?? [],
            responsables: r.responsibles ?? [],
            fecha_limite: limite,
            vencido,
            sin_foto_inicial: (r.evidence_paths ?? []).length === 0,
            sin_evidencia_cierre: (r.completion_evidence_paths ?? []).length === 0,
          }
        })
        .filter(h => h.sin_evidencia_cierre || h.sin_foto_inicial)
        .filter(h => !depFiltro || h.departamentos.some(d => normalizar(d).includes(depFiltro)))
        .filter(h => !soloVencidos || h.vencido)
        .sort((a, b) => Number(b.vencido) - Number(a.vencido) || (a.fecha_limite ?? "9999").localeCompare(b.fecha_limite ?? "9999"))

      const porResponsable = new Map<string, number>()
      for (const h of sinEvidencia) {
        const lista = h.responsables.length ? h.responsables : ["Sin responsable"]
        for (const resp of lista) {
          porResponsable.set(resp, (porResponsable.get(resp) ?? 0) + 1)
        }
      }

      return {
        total_sin_evidencia: sinEvidencia.length,
        sin_foto_inicial_total: sinEvidencia.filter(h => h.sin_foto_inicial).length,
        por_responsable: Array.from(porResponsable.entries())
          .map(([responsable, cantidad]) => ({ responsable, cantidad }))
          .sort((a, b) => b.cantidad - a.cantidad)
          .slice(0, 12),
        hallazgos: sinEvidencia.slice(0, 15),
      }
    },
  },
  {
    declaration: {
      name: "auditar_datos_incompletos",
      description:
        "Detecta huecos de captura en la plataforma: empleados sin puesto, departamento o fecha de ingreso; puestos sin cursos requeridos o sin objetivos SMART propios del año; hallazgos sin fotografía.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: { type: "NUMBER", description: "Año para validar objetivos SMART (por defecto el actual)." },
        },
      },
    },
    allowed: role => canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, ctx) => {
      const { supabase, role } = ctx
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const vePlantilla = canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH)
      const veObjetivos = canAccessRoute(role, DESEMPENO.routes.objectives)
      const veSeguridad = canAccessRoute(role, SAFETY_HOME_PATH)

      const [employees, positions, posCourses, objectives, findings] = await Promise.all([
        vePlantilla
          ? leerTodas<{ numero: string | null; nombre: string; departamento: string | null; puesto: string | null; fecha_ingreso: string | null }>(
              supabase,
              "employees",
              "numero, nombre, departamento, puesto, fecha_ingreso",
            )
          : Promise.resolve([]),
        vePlantilla || veObjetivos
          ? leerTodas<{ id: string; name: string; activo: boolean }>(supabase, "positions", "id, name, activo")
          : Promise.resolve([]),
        vePlantilla
          ? leerTodas<{ position_id: string }>(supabase, "position_courses", "position_id")
          : Promise.resolve([]),
        veObjetivos
          ? leerTodas<{ position_id: string }>(
              supabase,
              "position_objectives",
              "position_id",
              t => t.select("position_id").eq("anio", anio),
            )
          : Promise.resolve([]),
        veSeguridad
          ? leerTodas<{ title: string | null; evidence_paths: string[] | null; status: string | null }>(
              supabase,
              "safety_findings",
              "title, evidence_paths, status",
            )
          : Promise.resolve([]),
      ])

      const sinPuesto = employees.filter(e => !e.puesto?.trim())
      const sinDepto = employees.filter(e => !e.departamento?.trim())
      const sinIngreso = employees.filter(e => !e.fecha_ingreso)

      const puestosActivos = positions.filter(p => p.activo !== false)
      const conCursos = new Set(posCourses.map(pc => pc.position_id))
      const conObjAnio = new Set(objectives.map(o => o.position_id))
      const puestosSinCursos = vePlantilla ? puestosActivos.filter(p => !conCursos.has(p.id)) : []
      const puestosSinObjetivos = veObjetivos ? puestosActivos.filter(p => !conObjAnio.has(p.id)) : []
      const hallazgosSinFoto = veSeguridad ? findings.filter(f => (f.evidence_paths ?? []).length === 0) : []

      const barras = [
        { label: "Empleados sin puesto", value: sinPuesto.length },
        { label: "Empleados sin fecha de ingreso", value: sinIngreso.length },
        { label: "Puestos sin cursos", value: puestosSinCursos.length },
        { label: `Puestos sin objetivos ${anio}`, value: puestosSinObjetivos.length },
        { label: "Hallazgos sin foto", value: hallazgosSinFoto.length },
      ].filter(b => b.value > 0)

      if (barras.length >= 2) {
        ctx.widgets.chart = {
          title: "Datos incompletos detectados",
          unit: "registros",
          items: barras,
        }
      }

      return {
        anio_objetivos: anio,
        empleados_sin_puesto: sinPuesto.length,
        empleados_sin_departamento: sinDepto.length,
        empleados_sin_fecha_ingreso: sinIngreso.length,
        ejemplos_empleados_incompletos: [...sinPuesto, ...sinIngreso].slice(0, 8).map(e => ({ numero: e.numero, nombre: e.nombre })),
        puestos_sin_cursos_requeridos: puestosSinCursos.length,
        ejemplos_puestos_sin_cursos: puestosSinCursos.slice(0, 8).map(p => p.name),
        puestos_sin_objetivos_propios_anio: puestosSinObjetivos.length,
        hallazgos_sin_fotografia: hallazgosSinFoto.length,
      }
    },
  },
  {
    declaration: {
      name: "resumen_compromisos",
      description:
        "Consulta los compromisos registrados en evaluaciones de desempeño por departamento, periodo o año.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Departamento opcional." },
          periodo: { type: "STRING", description: "Periodo opcional (ej. ENE-JUN 2026)." },
          anio: { type: "NUMBER", description: "Año opcional si no se indica periodo (por defecto el actual)." },
        },
      },
    },
    allowed: role => canAccessRoute(role, DESEMPENO.routes.home),
    execute: async (args, { supabase }) => {
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const periodoFiltro = typeof args.periodo === "string" ? args.periodo.trim() : ""
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()

      const [evals, employees] = await Promise.all([
        leerTodas<{
          numero_empleado: string | null
          periodo: string | null
          evaluador_nombre: string | null
          compromisos: string | null
        }>(
          supabase,
          "evaluaciones_desempeno",
          "numero_empleado, periodo, evaluador_nombre, compromisos",
          t => {
            const q = t.select("numero_empleado, periodo, evaluador_nombre, compromisos").not("compromisos", "is", null)
            return periodoFiltro ? q.ilike("periodo", `%${periodoFiltro}%`) : q.ilike("periodo", `%${anio}%`)
          },
        ),
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null; puesto: string | null }>(
          supabase,
          "employees",
          "numero, nombre, departamento, puesto",
        ),
      ])

      const empByNum = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e] as const] : [])))
      const conTexto = evals
        .filter(ev => Boolean(ev.compromisos?.trim()))
        .map(ev => {
          const emp = ev.numero_empleado ? empByNum.get(ev.numero_empleado) : undefined
          return {
            numero: ev.numero_empleado,
            nombre: emp?.nombre ?? `No. ${ev.numero_empleado ?? ""}`,
            departamento: emp?.departamento ?? "Sin departamento",
            periodo: ev.periodo,
            evaluador: ev.evaluador_nombre,
            compromisos: ev.compromisos!.trim().slice(0, 220),
          }
        })
        .filter(item => !depFiltro || normalizar(item.departamento).includes(depFiltro))

      const porDepto = new Map<string, number>()
      for (const item of conTexto) {
        porDepto.set(item.departamento, (porDepto.get(item.departamento) ?? 0) + 1)
      }

      return {
        alcance: depFiltro ? args.departamento : "Todos los departamentos",
        periodo: periodoFiltro || `Año ${anio}`,
        total_con_compromisos: conTexto.length,
        por_departamento: Array.from(porDepto.entries())
          .map(([departamento, cantidad]) => ({ departamento, cantidad }))
          .sort((a, b) => b.cantidad - a.cantidad),
        compromisos: conTexto.slice(0, 15),
      }
    },
  },
  {
    declaration: {
      name: "redactar_aviso_jefe",
      description:
        "Reúne los pendientes reales de un departamento (jefe de área, hallazgos vencidos, evaluaciones de nuevo ingreso vencidas, contratos próximos y cursos pendientes) para redactar un mensaje breve listo para copiar y enviar por WhatsApp o correo.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Nombre del departamento destinatario (ej. Mantenimiento, Calidad)." },
          enfoque: {
            type: "STRING",
            enum: ["todo", "seguridad", "evaluaciones", "capacitacion"],
            description: "Tema opcional del aviso (por defecto todo).",
          },
        },
        required: ["departamento"],
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, { supabase, role }) => {
      const depRaw = typeof args.departamento === "string" ? args.departamento.trim() : ""
      if (!depRaw) return { error: "Indica el departamento para preparar el aviso." }
      const enfoque = typeof args.enfoque === "string" ? args.enfoque : "todo"
      const depNorm = normalizar(depRaw)
      const hoyIso = fechaHoyIso()
      const en14Dias = sumarDiasIso(hoyIso, 14)

      const vePlantilla = canAccessRoute(role, PLANTILLA_PATH)
      const veSeguridad = canAccessRoute(role, SAFETY_HOME_PATH)

      const [depts, heads, employees, ingresos, hallazgos, positions, posCourses, empCourses] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ department_id: string; numero_empleado: string }>(supabase, "department_heads", "department_id, numero_empleado"),
        leerTodas<{ id: string; numero: string | null; nombre: string; departamento: string | null; puesto: string | null }>(
          supabase,
          "employees",
          "id, numero, nombre, departamento, puesto",
        ),
        vePlantilla && (enfoque === "todo" || enfoque === "evaluaciones")
          ? leerTodas<{
              numero: string | null
              nombre: string
              departamento: string | null
              tipo_contrato: string | null
              termino_contrato: string | null
              eval_1_fecha: string | null
              eval_1_calificacion: number | null
              eval_2_fecha: string | null
              eval_2_calificacion: number | null
              eval_3_fecha: string | null
              eval_3_calificacion: number | null
            }>(
              supabase,
              "nuevo_ingreso",
              "numero, nombre, departamento, tipo_contrato, termino_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion",
            )
          : Promise.resolve([]),
        veSeguridad && (enfoque === "todo" || enfoque === "seguridad")
          ? leerTodas<{ title: string | null; departments: string[] | null; status: string | null; deadline: string | null; finding_date: string | null }>(
              supabase,
              "safety_findings",
              "title, departments, status, deadline, finding_date",
              t => t.select("title, departments, status, deadline, finding_date").neq("status", "Cerrado"),
            )
          : Promise.resolve([]),
        vePlantilla && (enfoque === "todo" || enfoque === "capacitacion")
          ? leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id")
          : Promise.resolve([]),
        vePlantilla && (enfoque === "todo" || enfoque === "capacitacion")
          ? leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id")
          : Promise.resolve([]),
        vePlantilla && (enfoque === "todo" || enfoque === "capacitacion")
          ? leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(supabase, "employee_courses", "employee_id, course_id, calificacion")
          : Promise.resolve([]),
      ])

      const dept = depts.find(d => normalizar(d.name).includes(depNorm))
      if (!dept) return { error: `No se encontró un departamento que coincida con "${depRaw}".` }

      const nombrePorNum = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e.nombre] as const] : [])))
      const jefes = heads
        .filter(h => h.department_id === dept.id)
        .map(h => nombrePorNum.get(h.numero_empleado) ?? `No. ${h.numero_empleado}`)

      const activosDepto = employees.filter(e => e.departamento && normalizar(e.departamento) === normalizar(dept.name))
      const numsActivos = new Set(activosDepto.flatMap(e => (e.numero ? [e.numero] : [])))

      const hallazgosVencidos = hallazgos
        .filter(h => (h.departments ?? []).some(d => normalizar(d) === normalizar(dept.name)))
        .map(h => ({ titulo: h.title, limite: fechaLimiteHallazgo(h.finding_date, h.deadline) }))
        .filter(h => Boolean(h.limite && h.limite < hoyIso))

      const evalsVencidas: string[] = []
      const contratosProximos: string[] = []
      for (const r of ingresos) {
        if (r.tipo_contrato === "Indeterminado") continue
        if (r.numero && !numsActivos.has(r.numero)) continue
        if (!r.departamento || normalizar(r.departamento) !== normalizar(dept.name)) continue
        if (r.termino_contrato && r.termino_contrato <= en14Dias) {
          contratosProximos.push(`${r.nombre} (${r.termino_contrato})`)
        }
        if (
          (r.eval_1_calificacion == null && r.eval_1_fecha && r.eval_1_fecha < hoyIso) ||
          (r.eval_2_calificacion == null && r.eval_2_fecha && r.eval_2_fecha < hoyIso) ||
          (r.eval_3_calificacion == null && r.eval_3_fecha && r.eval_3_fecha < hoyIso)
        ) {
          evalsVencidas.push(r.nombre)
        }
      }

      let cursosPendientes = 0
      let cumplimientoPct: number | null = null
      if (positions.length > 0) {
        const posByKey = new Map(positions.filter(p => p.department_id === dept.id).map(p => [normalizar(p.name), p.id]))
        const reqByPos = new Map<string, Set<string>>()
        for (const pc of posCourses) {
          const s = reqByPos.get(pc.position_id) ?? new Set<string>()
          s.add(pc.course_id)
          reqByPos.set(pc.position_id, s)
        }
        const takenByEmp = new Map<string, Map<string, number | null>>()
        for (const ec of empCourses) {
          if (!ec.course_id) continue
          const m = takenByEmp.get(ec.employee_id) ?? new Map<string, number | null>()
          m.set(ec.course_id, ec.calificacion)
          takenByEmp.set(ec.employee_id, m)
        }
        let asignados = 0
        let aprobados = 0
        for (const emp of activosDepto) {
          const pid = emp.puesto ? posByKey.get(normalizar(emp.puesto)) : undefined
          const req = pid ? reqByPos.get(pid) : undefined
          if (!req?.size) continue
          const taken = takenByEmp.get(emp.id)
          for (const cid of req) {
            asignados += 1
            const cal = taken?.get(cid)
            if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) aprobados += 1
            else cursosPendientes += 1
          }
        }
        if (asignados > 0) cumplimientoPct = Math.round((aprobados / asignados) * 100)
      }

      return {
        departamento: dept.name,
        jefes,
        fecha_hoy: hoyIso,
        enfoque,
        hallazgos_vencidos_total: hallazgosVencidos.length,
        hallazgos_vencidos: hallazgosVencidos.slice(0, 6),
        evaluaciones_nuevo_ingreso_vencidas: evalsVencidas.slice(0, 8),
        contratos_proximos_14d: contratosProximos.slice(0, 8),
        cumplimiento_capacitacion_pct: cumplimientoPct,
        cursos_pendientes_total: cursosPendientes,
        instruccion_formato:
          "Redacta un mensaje breve, cordial y directo listo para copiar y pegar en WhatsApp o correo dirigido al jefe del área, incluyendo solo los puntos con pendientes reales.",
      }
    },
  },
  {
    declaration: {
      name: "buscar_guia_sistema",
      description:
        "Busca en el índice completo de la guía operativa del sistema cómo funciona cualquier pantalla, filtro, atajo o regla.",
      parameters: {
        type: "OBJECT",
        properties: {
          consulta: { type: "STRING", description: "Tema o pregunta sobre el uso de la plataforma." },
        },
        required: ["consulta"],
      },
    },
    allowed: () => true,
    execute: async args => {
      const q = typeof args.consulta === "string" ? args.consulta.trim() : ""
      const secciones = recuperarGuiaRelevante(q, "/", 5)
      return {
        secciones: secciones.map(s => ({ titulo: s.titulo, rutas: s.rutas, guia: s.contenido })),
      }
    },
  },
  ...herramientasMetricasCapacitacion,
  ...herramientasPlaneacionCapacitacion,
  ...herramientasAnalisisAvanzado,
  ...herramientasLockersUniformes,
  ...herramientasReclutamiento,
  ...herramientasOperacionDiaria,
]

const ACCIONES_AUTOMATICAS_POR_TOOL: Readonly<Record<string, { label: string; href: string }>> = {
  horas_capacitacion: { label: "Abrir Dashboard", href: HR_DASHBOARD_PATH },
  avance_plan_anual: { label: "Abrir Plan Anual", href: PLAN_ANUAL_PATH },
  sugerir_programacion: { label: "Abrir Plan Anual", href: PLAN_ANUAL_PATH },
  armar_grupos_curso: { label: "Ver Cursos en Plantilla", href: `${PLANTILLA_PATH}?seccion=cursos` },
  induccion_nuevos_ingresos: { label: "Abrir Empleados", href: HR_EMPLOYEES_PATH },
  resumen_plantilla: { label: "Abrir Empleados", href: HR_EMPLOYEES_PATH },
  seguimiento_contratos: { label: "Ver contratos en Empleados", href: HR_EMPLOYEES_PATH },
  resumen_capacitacion: { label: "Abrir Dashboard", href: HR_DASHBOARD_PATH },
  consultar_curso: { label: "Ver Cursos en Plantilla", href: `${PLANTILLA_PATH}?seccion=cursos` },
  consultar_puesto: { label: "Ver Puestos en Plantilla", href: `${PLANTILLA_PATH}?seccion=puestos` },
  consultar_objetivos: { label: "Abrir Objetivos", href: DESEMPENO.routes.objectives },
  cumplimiento_evaluaciones: { label: "Abrir Cumplimiento", href: CUMPLIMIENTO_PATH },
  resumen_evaluaciones: { label: "Abrir Cumplimiento", href: CUMPLIMIENTO_PATH },
  evaluaciones_nuevo_ingreso: { label: "Abrir Por evaluar", href: DESEMPENO.routes.pending },
  resumen_seguridad: { label: "Abrir Safe Walk", href: SAFETY_HOME_PATH },
  consultar_hallazgos: { label: "Abrir Safe Walk", href: SAFETY_HOME_PATH },
  resumen_kanban: { label: "Abrir Kanban", href: TRAINING_WORKSPACE_PATH },
  consultar_kanban: { label: "Abrir Kanban", href: TRAINING_WORKSPACE_PATH },
  resumen_incidencias: { label: "Abrir Empleados", href: HR_EMPLOYEES_PATH },
  resumen_registros: { label: "Abrir Empleados", href: HR_EMPLOYEES_PATH },
  proximos_cumpleanos: { label: "Abrir Cumpleaños", href: HR_BIRTHDAYS_PATH },
  resumen_dnc_plan: { label: "Abrir Plan Anual", href: PLAN_ANUAL_PATH },
  consultar_dnc: { label: "Abrir DNC", href: DNC_PATH },
  consultar_plan_anual: { label: "Abrir Plan Anual", href: PLAN_ANUAL_PATH },
  resumen_examenes: { label: "Abrir Exámenes", href: EXAMENES_PATH },
  consultar_promociones: { label: "Abrir Categorías", href: PROMOCIONES_PATH },
  consultar_organizacion: { label: "Ver Departamentos", href: `${PLANTILLA_PATH}?seccion=departamentos` },
  estado_bandeja_recorrido: { label: "Abrir Safe Walk", href: SAFETY_HOME_PATH },
  hallazgos_sin_evidencia: { label: "Abrir Safe Walk", href: SAFETY_HOME_PATH },
  auditar_datos_incompletos: { label: "Abrir Empleados", href: HR_EMPLOYEES_PATH },
  resumen_compromisos: { label: "Abrir Evaluar", href: DESEMPENO.routes.home },
}

/** Etiqueta breve en español de lo que está consultando una herramienta (para mostrar en vivo en el chat). */
export function etiquetaHerramienta(name: string, args: Record<string, unknown> = {}): string {
  const texto = (key: string) => (typeof args[key] === "string" && args[key].trim() ? String(args[key]).trim() : "")
  switch (name) {
    case "resumen_semanal_seguridad":
      return typeof args.semana === "number" ? `Analizando semana ${Math.round(args.semana)} de Safe Walk` : "Analizando semana actual de Safe Walk"
    case "proponer_etapa":
      return "Buscando al candidato"
    case "proponer_seguimiento_ingreso":
      return "Buscando su seguimiento de ingreso"
    case "preparar_formato_recontratacion":
      return "Preparando su formato de recontratación"
    case "proponer_ausencia":
      return "Preparando la solicitud"
    case "revisar_ausencia":
      return "Buscando la solicitud pendiente"
    case "proponer_candidato":
      return "Preparando el registro del candidato"
    case "plantilla_autorizada":
      return "Comparando plantilla autorizada contra ocupados"
    case "motivos_baja":
      return "Revisando bajas y sus motivos"
    case "indicadores_reclutador":
      return texto("reclutador") ? `Revisando indicadores de ${texto("reclutador")}` : "Revisando indicadores del reclutador"
    case "consultar_ausencias":
      return "Revisando vacaciones y permisos"
    case "consultar_ausentismo":
      return texto("area") ? `Revisando ausentismo de ${texto("area")}` : "Revisando el ausentismo del Reporte diario"
    case "estado_bandeja_recorrido":
      return "Revisando fotos pendientes del recorrido"
    case "hallazgos_sin_evidencia":
      return "Buscando hallazgos sin evidencia"
    case "auditar_datos_incompletos":
      return "Auditando datos incompletos"
    case "resumen_compromisos":
      return "Consultando compromisos de desempeño"
    case "redactar_aviso_jefe":
      return texto("departamento") ? `Preparando aviso para ${texto("departamento")}` : "Preparando aviso para jefatura"
    case "elegibles_promocion":
      return texto("departamento") ? `Calculando elegibles en ${texto("departamento")}` : "Calculando elegibles a promoción"
    case "tendencia_seguridad":
      return "Analizando tendencia de Safe Walk"
    case "brecha_dnc_plan":
      return "Comparando DNC contra Plan Anual"
    case "cobertura_banco_examenes":
      return "Revisando cobertura del banco de preguntas"
    case "comparar_departamentos":
      return "Comparando departamentos"
    case "resumen_plantilla":
      return texto("departamento") ? `Consultando plantilla de ${texto("departamento")}` : "Consultando plantilla activa"
    case "resumen_capacitacion":
      return texto("departamento") ? `Calculando cumplimiento de ${texto("departamento")}` : "Calculando cumplimiento de capacitación"
    case "consultar_curso":
      return texto("curso") ? `Revisando curso "${texto("curso")}"` : "Revisando cursos con más pendientes"
    case "consultar_puesto":
      return texto("puesto") ? `Consultando puesto ${texto("puesto")}` : "Consultando catálogo de puestos"
    case "consultar_objetivos":
      return texto("puesto") ? `Consultando objetivos de ${texto("puesto")}` : "Consultando objetivos SMART"
    case "resumen_evaluaciones":
      return "Consultando evaluaciones de desempeño"
    case "cumplimiento_evaluaciones":
      return texto("evaluador")
        ? `Revisando evaluaciones de ${texto("evaluador")}`
        : texto("departamento") ? `Revisando evaluaciones de ${texto("departamento")}` : "Revisando cumplimiento de evaluaciones"
    case "horas_capacitacion":
      return "Calculando horas de capacitación"
    case "avance_plan_anual":
      return "Comparando el Plan Anual con lo impartido"
    case "reporte_mensual_capacitacion":
      return "Armando el reporte del mes"
    case "eficacia_cursos":
      return "Revisando calificaciones de los cursos"
    case "induccion_nuevos_ingresos":
      return "Revisando la inducción de nuevos ingresos"
    case "armar_grupos_curso":
      return texto("curso") ? `Armando grupos para "${texto("curso")}"` : "Armando grupos"
    case "sugerir_programacion":
      return "Buscando qué conviene programar"
    case "revisar_datos":
      return "Revisando los datos de Plantilla"
    case "consultar_lockers":
      return texto("consulta") ? `Buscando el locker de ${texto("consulta")}` : "Revisando lockers"
    case "proponer_locker":
      return "Preparando locker para confirmar"
    case "consultar_uniformes":
      return texto("consulta") ? `Revisando uniformes de ${texto("consulta")}` : "Revisando entregas y stock de uniformes"
    case "explicar_persona":
      return texto("consulta") ? `Revisando el caso de ${texto("consulta")}` : "Revisando el caso"
    case "evaluaciones_nuevo_ingreso":
      return "Revisando evaluaciones de nuevo ingreso"
    case "seguimiento_contratos":
      return "Revisando contratos a prueba"
    case "resumen_seguridad":
    case "consultar_hallazgos":
      return "Revisando hallazgos de Safe Walk"
    case "resumen_kanban":
    case "consultar_kanban":
      return "Consultando tablero Kanban"
    case "buscar_empleado":
    case "historial_empleado":
      return texto("consulta") ? `Buscando datos de ${texto("consulta")}` : "Buscando empleado"
    case "resumen_incidencias":
    case "resumen_registros":
      return "Consultando incidencias y registros"
    case "proximos_cumpleanos":
      return "Revisando próximos cumpleaños"
    case "aniversarios_laborales":
      return "Consultando antigüedad y aniversarios"
    case "resumen_dnc_plan":
    case "consultar_dnc":
      return "Consultando necesidades de DNC"
    case "consultar_plan_anual":
      return "Consultando Plan Anual"
    case "resumen_examenes":
      return "Consultando exámenes y reglas"
    case "consultar_promociones":
      return "Consultando reglas de promoción"
    case "consultar_organizacion":
      return "Consultando departamentos y evaluadores"
    case "capacitaciones_periodo":
      return "Consultando cursos impartidos"
    case "distribucion_personal":
      return "Calculando distribución de personal"
    case "diagnosticar_capacitacion":
      return "Analizando prioridades por departamento"
    case "mostrar_grafica":
      return "Preparando gráfica"
    case "preparar_exportacion":
      return args.formato === "pdf" ? "Preparando archivo PDF" : "Preparando archivo Excel"
    case "proponer_recordatorio":
      return "Preparando recordatorio para confirmar"
    case "mover_tarjeta_kanban":
      return "Buscando tarjeta en Kanban"
    case "proponer_curso_empleado":
      return "Preparando registro de curso"
    case "resumen_mi_dia":
      return "Preparando el resumen de tu día"
    case "comparar_periodos":
      return "Comparando los dos meses"
    case "proponer_incidencia":
      return "Preparando registro para confirmar"
    case "descargar_reporte_capacitacion":
      return "Preparando reporte de capacitación"
    case "descargar_reporte_seguridad":
      return args.reporte === "accidentes" ? "Preparando reporte de accidentes" : "Preparando reporte de Safe Walk"
    case "navegar_o_sugerir_enlaces":
      return "Preparando acceso directo"
    case "buscar_guia_sistema":
      return "Consultando guía del sistema"
    default:
      return "Consultando información del sistema"
  }
}

/** Declaraciones de herramientas visibles para Gemini según el rol autenticado. */
/**
 * Herramientas que el rol puede usar. Con `consulta` y `pathname`, solo las del tema de la pregunta
 * (temas-herramientas.ts); si ningún tema coincide, todas las del rol.
 */
export function herramientasParaRol(role: AppRole, consulta?: string, pathname?: string): GeminiFunctionDeclaration[] {
  const delTema = consulta === undefined ? null : herramientasDelTema(consulta, pathname ?? "/")
  return TOOL_REGISTRY
    .filter(tool => tool.allowed(role) && (!delTema || delTema.has(tool.declaration.name)))
    .map(tool => tool.declaration)
}

// En desarrollo, una herramienta nueva sin tema se avisa: sin tema solo llegaría cuando ningún tema coincide.
if (process.env.NODE_ENV !== "production") {
  const sinTema = TOOL_REGISTRY.map(tool => tool.declaration.name).filter(nombre => !HERRAMIENTAS_CON_TEMA.has(nombre))
  if (sinTema.length) console.warn(`[asistente] Herramientas sin tema (lib/asistente/temas-herramientas.ts): ${sinTema.join(", ")}`)
}

/** Ejecuta una herramienta de solo lectura verificando permisos del rol antes de consultar Supabase. */
export async function ejecutarHerramienta(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<Record<string, unknown>> {
  const tool = TOOL_REGISTRY.find(item => item.declaration.name === name)
  if (!tool || !tool.allowed(ctx.role)) {
    return { error: "Tu rol no tiene permiso para consultar esa información." }
  }
  try {
    const res = await tool.execute(args, ctx)
    const autoChip = ACCIONES_AUTOMATICAS_POR_TOOL[name]
    if (autoChip && !("error" in res)) {
      agregarAccion(ctx, autoChip.label, autoChip.href)
    }
    if ((name === "buscar_empleado" || name === "historial_empleado" || name === "explicar_persona") && !("error" in res)) {
      const emp = res.empleado as { numero?: string | null; en_plantilla?: boolean } | undefined
      if (emp?.numero) {
        // Quien solo está en Nuevo ingreso todavía no tiene ficha en Plantilla.
        if (emp.en_plantilla !== false) agregarAccion(ctx, `Registros de #${emp.numero}`, `${PLANTILLA_PATH}/empleado/${encodeURIComponent(emp.numero)}`)
        agregarAccion(ctx, `Evaluar #${emp.numero}`, `${DESEMPENO.routes.home}?q=${encodeURIComponent(emp.numero)}`)
      } else {
        agregarAccion(ctx, "Abrir Empleados", HR_EMPLOYEES_PATH)
      }
    }
    return res
  } catch (cause) {
    console.error(`[asistente:tool:${name}]`, cause)
    return { error: "No se pudo consultar la base de datos en este momento." }
  }
}
