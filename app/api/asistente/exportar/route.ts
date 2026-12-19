import { createServerClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { z } from "zod"
import { canAccessRoute, toAppRole, type AppRole } from "@/lib/constants/roles"
import { clavePuesto } from "@/lib/catalogos/organizacion"
import { getTodayInTimeZone } from "@/lib/cumpleanos"
import { leerMetas } from "@/lib/metas"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import { exportarCumplimientoEvaluaciones } from "@/lib/asistente/consultas/exportar-cumplimiento"
import { calcularReporteMensual } from "@/lib/asistente/consultas/metricas-capacitacion"
import { calcularGruposCurso } from "@/lib/asistente/consultas/planeacion-capacitacion"
import { CUMPLIMIENTO_PATH, HR_DASHBOARD_PATH, HR_EMPLOYEES_PATH, PLANTILLA_PATH, PLAN_ANUAL_PATH, PROMOCIONES_PATH } from "@/lib/workspace-paths"

export const runtime = "nodejs"

const APROBADO_MIN = 7
const PLAZO_DIAS: Record<string, number> = {
  "correccion inmediata": 0,
  "1 semana": 7,
  "15 dias": 15,
}

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

const sumarDiasIso = (iso: string, dias: number) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

const diasEntre = (desdeIso: string, hastaIso: string) => {
  const [y1, m1, d1] = desdeIso.split("-").map(Number)
  const [y2, m2, d2] = hastaIso.split("-").map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

async function leerTodas<T>(supabase: SupabaseClient, table: string, columns: string): Promise<T[]> {
  const rows: T[] = []
  const pageSize = 1000
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(table).select(columns).range(offset, offset + pageSize - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < pageSize) break
  }
  return rows
}

const exportSchema = z.object({
  report: z.enum([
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
  ]),
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
})

export interface DatosExportacionAsistente {
  filename: string
  title: string
  subtitle: string
  columns: { key: string; header: string; width: number }[]
  rows: Record<string, string | number>[]
}

function permitido(role: AppRole, report: z.infer<typeof exportSchema>["report"]): boolean {
  switch (report) {
    case "pendientes_curso":
    case "cumplimiento_capacitacion":
      return canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, HR_DASHBOARD_PATH)
    case "contratos_prueba":
    case "directorio_plantilla":
      return canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH)
    case "evaluaciones_pendientes":
      return canAccessRoute(role, HR_EMPLOYEES_PATH) || canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, DESEMPENO.routes.pending)
    case "hallazgos_seguridad":
    case "hallazgos_sin_evidencia":
      return canAccessRoute(role, SAFETY_HOME_PATH)
    case "cumplimiento_evaluaciones":
      return canAccessRoute(role, CUMPLIMIENTO_PATH)
    case "compromisos_desempeno":
      return canAccessRoute(role, DESEMPENO.routes.home)
    case "elegibles_promocion":
      return canAccessRoute(role, PROMOCIONES_PATH)
    case "grupos_curso":
      return canAccessRoute(role, PLANTILLA_PATH)
    case "reporte_mensual_capacitacion":
      return canAccessRoute(role, HR_DASHBOARD_PATH) && canAccessRoute(role, PLAN_ANUAL_PATH)
  }
}

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return Response.json({ error: "Configuración incompleta." }, { status: 500 })
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: () => {},
    },
  })

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: "No autenticado." }, { status: 401 })

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  const role = toAppRole(profile?.role)
  if (role === "evaluador") return Response.json({ error: "No disponible." }, { status: 403 })

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return Response.json({ error: "Solicitud inválida." }, { status: 400 })
  }

  const parsed = exportSchema.safeParse(raw)
  if (!parsed.success) return Response.json({ error: "Parámetros inválidos." }, { status: 400 })

  const { report, params } = parsed.data
  if (!permitido(role, report)) {
    return Response.json({ error: "Tu rol no tiene acceso a este reporte." }, { status: 403 })
  }

  const hoy = getTodayInTimeZone()
  const hoyIso = `${hoy.year}-${String(hoy.month).padStart(2, "0")}-${String(hoy.day).padStart(2, "0")}`
  const strParam = (k: string) => (typeof params[k] === "string" ? String(params[k]).trim() : "")
  const numParam = (k: string, fallback: number) =>
    typeof params[k] === "number" && Number.isFinite(params[k]) ? Math.round(Number(params[k])) : fallback

  try {
    if (report === "pendientes_curso") {
      const cursoFiltro = strParam("curso")
      const depFiltro = strParam("departamento")
      const [courses, depts, positions, posCourses, employees, empCourses] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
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
        ),
      ])

      const deptByKey = new Map(depts.map(d => [normalizar(d.name), d]))
      const posByKey = new Map(positions.map(p => [`${normalizar(p.name)}|${p.department_id}`, p]))
      const courseById = new Map(courses.map(c => [c.id, c.name]))
      const reqByPos = new Map<string, Set<string>>()
      for (const pc of posCourses) {
        const set = reqByPos.get(pc.position_id) ?? new Set<string>()
        set.add(pc.course_id)
        reqByPos.set(pc.position_id, set)
      }
      const takenByEmp = new Map<string, Map<string, number | null>>()
      for (const ec of empCourses) {
        if (!ec.course_id) continue
        const map = takenByEmp.get(ec.employee_id) ?? new Map<string, number | null>()
        map.set(ec.course_id, ec.calificacion)
        takenByEmp.set(ec.employee_id, map)
      }

      const needle = normalizar(cursoFiltro)
      const tokens = needle.split(/\s+/).filter(t => t.length >= 2)
      let targetCourseIds: Set<string> | null = null
      if (cursoFiltro) {
        let m = courses.filter(c => normalizar(c.name) === needle)
        if (!m.length) m = courses.filter(c => normalizar(c.name).includes(needle))
        if (!m.length && tokens.length) m = courses.filter(c => tokens.every(t => normalizar(c.name).includes(t)))
        targetCourseIds = new Set(m.map(c => c.id))
      }

      const rows: Record<string, string | number>[] = []
      for (const emp of employees) {
        if (!emp.puesto || !emp.departamento) continue
        const dept = deptByKey.get(normalizar(emp.departamento))
        if (!dept) continue
        if (depFiltro && !normalizar(dept.name).includes(normalizar(depFiltro))) continue
        const pos = posByKey.get(`${normalizar(emp.puesto)}|${dept.id}`)
        if (!pos) continue
        const required = reqByPos.get(pos.id)
        if (!required) continue
        const taken = takenByEmp.get(emp.id)
        for (const cid of required) {
          if (targetCourseIds && !targetCourseIds.has(cid)) continue
          const cal = taken?.get(cid)
          if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) continue
          rows.push({
            numero: emp.numero ?? "",
            nombre: emp.nombre,
            departamento: dept.name,
            puesto: emp.puesto,
            curso: courseById.get(cid) ?? "CURSO",
            estado: cal === undefined ? "SIN TOMAR" : "REPROBADO",
            calificacion: cal ?? "",
          })
        }
      }
      rows.sort((a, b) => String(a.departamento).localeCompare(String(b.departamento), "es") || String(a.nombre).localeCompare(String(b.nombre), "es"))

      const payload: DatosExportacionAsistente = {
        filename: `pendientes-capacitacion-${hoyIso}`,
        title: cursoFiltro ? `PENDIENTES DE CURSO: ${cursoFiltro.toUpperCase()}` : "PERSONAL CON CURSOS PENDIENTES",
        subtitle: `${depFiltro ? `DEPARTAMENTO: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "numero", header: "NO.", width: 10 },
          { key: "nombre", header: "NOMBRE", width: 30 },
          { key: "departamento", header: "DEPARTAMENTO", width: 20 },
          { key: "puesto", header: "PUESTO", width: 24 },
          { key: "curso", header: "CURSO", width: 28 },
          { key: "estado", header: "ESTADO", width: 14 },
          { key: "calificacion", header: "CALIF.", width: 10 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "contratos_prueba") {
      const dias = Math.min(Math.max(numParam("dias", 90), 1), 365)
      const depFiltro = strParam("departamento")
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
          rg_rec_048: string | null
        }>(supabase, "nuevo_ingreso", "numero, nombre, departamento, puesto, fecha_ingreso, tipo_contrato, termino_contrato, rg_rec_048"),
      ])
      const activos = new Map(employees.flatMap(e => (e.numero ? [[e.numero, e] as const] : [])))
      const rows = ingresos
        .filter(r => r.tipo_contrato !== "Indeterminado")
        .filter(r => !r.numero || activos.has(r.numero))
        .map(r => {
          const emp = r.numero ? activos.get(r.numero) : undefined
          const depto = emp?.departamento ?? r.departamento ?? ""
          const diff = r.termino_contrato ? diasEntre(hoyIso, r.termino_contrato) : null
          return {
            numero: r.numero ?? "",
            nombre: emp?.nombre ?? r.nombre,
            departamento: depto,
            puesto: emp?.puesto ?? r.puesto ?? "",
            ingreso: r.fecha_ingreso ?? "",
            fin_contrato: r.termino_contrato ?? "",
            dias_restantes: diff ?? "",
            rg_rec_048: r.rg_rec_048 ?? "PENDIENTE",
            _diff: diff,
          }
        })
        .filter(r => !depFiltro || normalizar(String(r.departamento)).includes(normalizar(depFiltro)))
        .filter(r => r._diff === null || r._diff <= dias)
        .sort((a, b) => (a._diff ?? 9999) - (b._diff ?? 9999))
        .map(({ _diff: _ignored, ...rest }) => rest)

      const payload: DatosExportacionAsistente = {
        filename: `contratos-a-prueba-${hoyIso}`,
        title: "SEGUIMIENTO DE CONTRATOS A PRUEBA",
        subtitle: `VENTANA: ${dias} DÍAS · FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "numero", header: "NO.", width: 10 },
          { key: "nombre", header: "NOMBRE", width: 30 },
          { key: "departamento", header: "DEPARTAMENTO", width: 20 },
          { key: "puesto", header: "PUESTO", width: 24 },
          { key: "ingreso", header: "INGRESO", width: 14 },
          { key: "fin_contrato", header: "FIN CONTRATO", width: 14 },
          { key: "dias_restantes", header: "DÍAS", width: 10 },
          { key: "rg_rec_048", header: "RG-REC-048", width: 14 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "cumplimiento_capacitacion") {
      const depFiltro = strParam("departamento")
      const { meta_capacitacion: metaCapacitacion } = await leerMetas(supabase)
      const [depts, positions, posCourses, employees, empCourses] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ id: string; puesto: string | null; departamento: string | null }>(supabase, "employees", "id, puesto, departamento"),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(supabase, "employee_courses", "employee_id, course_id, calificacion"),
      ])
      const deptByKey = new Map(depts.map(d => [normalizar(d.name), d]))
      const posByKey = new Map(positions.map(p => [`${normalizar(p.name)}|${p.department_id}`, p]))
      const reqByPos = new Map<string, Set<string>>()
      for (const pc of posCourses) {
        const set = reqByPos.get(pc.position_id) ?? new Set<string>()
        set.add(pc.course_id)
        reqByPos.set(pc.position_id, set)
      }
      const takenByEmp = new Map<string, Map<string, number | null>>()
      for (const ec of empCourses) {
        if (!ec.course_id) continue
        const map = takenByEmp.get(ec.employee_id) ?? new Map<string, number | null>()
        map.set(ec.course_id, ec.calificacion)
        takenByEmp.set(ec.employee_id, map)
      }
      const targetDept = depFiltro ? depts.find(d => normalizar(d.name).includes(normalizar(depFiltro))) : null
      const buckets = new Map<string, { nombre: string; asignados: number; aprobados: number; reprobados: number; pendientes: number }>()
      for (const emp of employees) {
        if (!emp.puesto || !emp.departamento) continue
        const dept = deptByKey.get(normalizar(emp.departamento))
        if (!dept) continue
        if (targetDept && dept.id !== targetDept.id) continue
        const pos = posByKey.get(`${normalizar(emp.puesto)}|${dept.id}`)
        if (!pos) continue
        const req = reqByPos.get(pos.id)
        if (!req?.size) continue
        const key = targetDept ? pos.id : dept.id
        const label = targetDept ? pos.name : dept.name
        const acc = buckets.get(key) ?? { nombre: label, asignados: 0, aprobados: 0, reprobados: 0, pendientes: 0 }
        const taken = takenByEmp.get(emp.id)
        for (const cid of req) {
          acc.asignados += 1
          const cal = taken?.get(cid)
          if (cal === undefined) acc.pendientes += 1
          else if (cal !== null && cal >= APROBADO_MIN) acc.aprobados += 1
          else acc.reprobados += 1
        }
        buckets.set(key, acc)
      }
      const rows = Array.from(buckets.values())
        .map(b => ({
          unidad: b.nombre,
          asignados: b.asignados,
          aprobados: b.aprobados,
          reprobados: b.reprobados,
          pendientes: b.pendientes,
          porcentaje: b.asignados > 0 ? `${Math.round((b.aprobados / b.asignados) * 100)}%` : "0%",
        }))
        .sort((a, b) => b.pendientes - a.pendientes)

      const payload: DatosExportacionAsistente = {
        filename: `cumplimiento-capacitacion-${hoyIso}`,
        title: targetDept ? `CUMPLIMIENTO POR PUESTO: ${targetDept.name}` : "CUMPLIMIENTO GENERAL POR DEPARTAMENTO",
        subtitle: `META: ${metaCapacitacion}% · FECHA: ${hoyIso}`,
        columns: [
          { key: "unidad", header: targetDept ? "PUESTO" : "DEPARTAMENTO", width: 28 },
          { key: "asignados", header: "ASIGNADOS", width: 14 },
          { key: "aprobados", header: "APROBADOS", width: 14 },
          { key: "reprobados", header: "REPROBADOS", width: 14 },
          { key: "pendientes", header: "PENDIENTES", width: 14 },
          { key: "porcentaje", header: "CUMPLIMIENTO", width: 16 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "hallazgos_seguridad") {
      const depFiltro = strParam("departamento")
      const soloVencidos = params.solo_vencidos === true
      const raw = await leerTodas<{
        title: string | null
        departments: string[] | null
        responsibles: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
      }>(supabase, "safety_findings", "title, departments, responsibles, status, deadline, finding_date")

      const rows = raw
        .map(r => {
          const dias = r.deadline ? PLAZO_DIAS[normalizar(r.deadline)] : undefined
          const limite = r.finding_date && dias !== undefined ? sumarDiasIso(r.finding_date, dias) : ""
          const vencido = normalizar(r.status ?? "") !== "cerrado" && Boolean(limite && limite < hoyIso)
          return {
            fecha: r.finding_date ?? "",
            titulo: r.title ?? "",
            departamentos: (r.departments ?? []).join(", "),
            responsables: (r.responsibles ?? []).join(", "),
            plazo: r.deadline ?? "",
            fecha_limite: limite,
            estatus: vencido ? `${r.status ?? "Abierto"} (VENCIDO)` : (r.status ?? ""),
            _vencido: vencido,
            _deps: r.departments ?? [],
          }
        })
        .filter(r => !depFiltro || r._deps.some(d => normalizar(d).includes(normalizar(depFiltro))))
        .filter(r => !soloVencidos || r._vencido)
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
        .map(({ _vencido: _v, _deps: _d, ...rest }) => rest)

      const payload: DatosExportacionAsistente = {
        filename: `hallazgos-seguridad-${hoyIso}`,
        title: soloVencidos ? "HALLAZGOS DE SEGURIDAD VENCIDOS" : "REPORTE DE HALLAZGOS SAFE WALK",
        subtitle: `${depFiltro ? `ÁREA: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "fecha", header: "DETECTADO", width: 14 },
          { key: "titulo", header: "HALLAZGO", width: 28 },
          { key: "departamentos", header: "DEPARTAMENTOS", width: 24 },
          { key: "responsables", header: "RESPONSABLES", width: 24 },
          { key: "plazo", header: "PLAZO", width: 16 },
          { key: "fecha_limite", header: "LÍMITE", width: 14 },
          { key: "estatus", header: "ESTATUS", width: 18 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "grupos_curso") {
      const tamano = Math.min(40, Math.max(3, numParam("tamano", 15)))
      const agrupar = strParam("agrupar_por")
      const resultado = await calcularGruposCurso(supabase, {
        curso: strParam("curso"),
        tamano,
        agrupar: agrupar === "departamento" || agrupar === "turno_departamento" ? agrupar : "turno",
      })
      if (!resultado.ok) return Response.json({ error: "No encontré ese curso." }, { status: 404 })
      const payload: DatosExportacionAsistente = {
        filename: `grupos-${normalizar(resultado.curso).replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${hoyIso}`,
        title: `LISTA DE ASISTENCIA · ${resultado.curso.toUpperCase()}`,
        subtitle: `FECHA: ${hoyIso} · PERSONAS: ${resultado.total} · GRUPOS: ${resultado.grupos.length} · MÁXIMO POR GRUPO: ${tamano}`,
        columns: [
          { key: "grupo", header: "GRUPO", width: 26 },
          { key: "numero", header: "NO.", width: 9 },
          { key: "nombre", header: "NOMBRE", width: 30 },
          { key: "departamento", header: "DEPARTAMENTO", width: 20 },
          { key: "puesto", header: "PUESTO", width: 22 },
          { key: "estado", header: "ESTADO", width: 12 },
          { key: "firma", header: "FIRMA", width: 22 },
        ],
        rows: resultado.grupos.flatMap(g => g.integrantes.map(e => ({
          grupo: g.nombre,
          numero: e.numero ?? "",
          nombre: e.nombre,
          departamento: e.departamento ?? "",
          puesto: e.puesto ?? "",
          estado: e.estado.toUpperCase(),
          firma: "",
        }))),
      }
      return Response.json(payload)
    }

    if (report === "reporte_mensual_capacitacion") {
      const [anioParam, mesParam] = strParam("mes").split("-").map(Number)
      const anio = Number.isInteger(anioParam) ? anioParam : hoy.year
      const mes = mesParam >= 1 && mesParam <= 12 ? mesParam : hoy.month
      const r = await calcularReporteMensual(supabase, anio, mes)
      const fila = (seccion: string, indicador: string, valor: string | number) => ({ seccion, indicador, valor })
      const personas = (n: number) => (n === 1 ? "1 persona" : `${n} personas`)
      const payload: DatosExportacionAsistente = {
        filename: `reporte-capacitacion-${anio}-${String(mes).padStart(2, "0")}`,
        title: `REPORTE DE CAPACITACIÓN · ${r.periodo.toUpperCase()}`,
        subtitle: `GENERADO: ${hoyIso}`,
        columns: [
          { key: "seccion", header: "SECCIÓN", width: 22 },
          { key: "indicador", header: "INDICADOR", width: 46 },
          { key: "valor", header: "VALOR", width: 18 },
        ],
        rows: [
          fila("HORAS", "Horas de capacitación", r.horas.horas),
          fila("HORAS", "Personas capacitadas", r.horas.personas),
          fila("HORAS", "Promedio de horas por persona", r.horas.promedio_por_persona),
          fila("HORAS", "Cursos impartidos", r.cursos_impartidos),
          ...r.cursos_mas_impartidos.map(c => fila("MÁS IMPARTIDOS", c.curso, personas(c.personas))),
          fila("PLAN DEL MES", "Programados", r.plan_del_mes.programados),
          fila("PLAN DEL MES", "Impartidos", r.plan_del_mes.impartidos),
          ...r.plan_del_mes.pendientes.map(c => fila("PLAN DEL MES", `Pendiente: ${c}`, "")),
          ...r.plan_del_mes.sin_medir.map(c => fila("PLAN DEL MES", `Sin curso del catálogo: ${c}`, "")),
          fila("PLAN DEL AÑO", "Cumplimiento a la fecha", `${r.plan_del_anio.porcentaje_cumplimiento}%`),
          fila("PLAN DEL AÑO", "Cursos atrasados", r.plan_del_anio.atrasados),
          fila("CUMPLIMIENTO", "Cursos exigidos aprobados", `${r.cumplimiento_general.aprobados} de ${r.cumplimiento_general.cursos_exigidos} (${r.cumplimiento_general.porcentaje}%)`),
          ...r.cursos_con_mas_pendientes.map(c => fila("MÁS PENDIENTES", c.curso, personas(c.pendientes))),
        ],
      }
      return Response.json(payload)
    }

    if (report === "cumplimiento_evaluaciones") {
      const payload: DatosExportacionAsistente = await exportarCumplimientoEvaluaciones(supabase, {
        modalidad: strParam("modalidad"),
        departamento: strParam("departamento"),
        evaluador: strParam("evaluador"),
        soloPendientes: params.solo_pendientes === true,
      }, hoyIso)
      return Response.json(payload)
    }

    if (report === "evaluaciones_pendientes") {
      const dias = Math.min(Math.max(numParam("dias", 30), 1), 90)
      const depFiltro = strParam("departamento")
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
      const rows: Array<Record<string, string | number> & { _diff: number }> = []
      for (const r of ingresos) {
        if (r.tipo_contrato === "Indeterminado") continue
        if (r.numero && !activos.has(r.numero)) continue
        if (depFiltro && !normalizar(r.departamento ?? "").includes(normalizar(depFiltro))) continue
        const hitos = [
          { label: "1A (30 DÍAS)", fecha: r.eval_1_fecha, cal: r.eval_1_calificacion },
          { label: "2A (60 DÍAS)", fecha: r.eval_2_fecha, cal: r.eval_2_calificacion },
          { label: "3A (80 DÍAS)", fecha: r.eval_3_fecha, cal: r.eval_3_calificacion },
        ]
        for (const h of hitos) {
          if (h.cal != null || !h.fecha) continue
          const diff = diasEntre(hoyIso, h.fecha)
          if (diff > dias) continue
          rows.push({
            numero: r.numero ?? "",
            nombre: r.nombre,
            departamento: r.departamento ?? "",
            evaluacion: h.label,
            fecha_programada: h.fecha,
            estado: diff < 0 ? `VENCIDA (${-diff}D)` : diff === 0 ? "HOY" : `EN ${diff}D`,
            _diff: diff,
          })
        }
      }
      rows.sort((a, b) => a._diff - b._diff)
      const payload: DatosExportacionAsistente = {
        filename: `evaluaciones-nuevo-ingreso-${hoyIso}`,
        title: "EVALUACIONES DE NUEVO INGRESO PENDIENTES",
        subtitle: `VENTANA: ${dias} DÍAS · FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "numero", header: "NO.", width: 10 },
          { key: "nombre", header: "NOMBRE", width: 30 },
          { key: "departamento", header: "DEPARTAMENTO", width: 22 },
          { key: "evaluacion", header: "HITO", width: 16 },
          { key: "fecha_programada", header: "FECHA", width: 14 },
          { key: "estado", header: "ESTADO", width: 18 },
        ],
        rows: rows.map(({ _diff: _d, ...rest }) => rest),
      }
      return Response.json(payload)
    }

    if (report === "hallazgos_sin_evidencia") {
      const depFiltro = strParam("departamento")
      const soloVencidos = params.solo_vencidos === true
      const raw = await leerTodas<{
        title: string | null
        departments: string[] | null
        responsibles: string[] | null
        status: string | null
        deadline: string | null
        finding_date: string | null
        evidence_paths: string[] | null
        completion_evidence_paths: string[] | null
      }>(supabase, "safety_findings", "title, departments, responsibles, status, deadline, finding_date, evidence_paths, completion_evidence_paths")

      const rows = raw
        .filter(r => normalizar(r.status ?? "") !== "cerrado")
        .filter(r => (r.completion_evidence_paths ?? []).length === 0 || (r.evidence_paths ?? []).length === 0)
        .map(r => {
          const d = r.deadline ? PLAZO_DIAS[normalizar(r.deadline)] : undefined
          const limite = r.finding_date && d !== undefined ? sumarDiasIso(r.finding_date, d) : ""
          const vencido = Boolean(limite && limite < hoyIso)
          return {
            fecha: r.finding_date ?? "",
            titulo: r.title ?? "",
            departamentos: (r.departments ?? []).join(", "),
            responsables: (r.responsibles ?? []).join(", "),
            limite,
            faltante: (r.evidence_paths ?? []).length === 0 ? "SIN FOTO INICIAL" : "SIN EVIDENCIA CIERRE",
            estatus: vencido ? "VENCIDO" : (r.status ?? "").toUpperCase(),
            _vencido: vencido,
            _deps: r.departments ?? [],
          }
        })
        .filter(r => !depFiltro || r._deps.some(d => normalizar(d).includes(normalizar(depFiltro))))
        .filter(r => !soloVencidos || r._vencido)
        .sort((a, b) => Number(b._vencido) - Number(a._vencido) || String(a.limite).localeCompare(String(b.limite)))
        .map(({ _vencido: _v, _deps: _d, ...rest }) => rest)

      const payload: DatosExportacionAsistente = {
        filename: `hallazgos-sin-evidencia-${hoyIso}`,
        title: "HALLAZGOS SIN EVIDENCIA DE CUMPLIMIENTO",
        subtitle: `${depFiltro ? `ÁREA: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "fecha", header: "DETECTADO", width: 14 },
          { key: "titulo", header: "HALLAZGO", width: 28 },
          { key: "departamentos", header: "ÁREAS", width: 22 },
          { key: "responsables", header: "RESPONSABLES", width: 24 },
          { key: "limite", header: "VENCE", width: 14 },
          { key: "faltante", header: "FALTANTE", width: 22 },
          { key: "estatus", header: "ESTATUS", width: 14 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "compromisos_desempeno") {
      const depFiltro = strParam("departamento")
      const anio = numParam("anio", new Date().getFullYear())
      const [evals, emps] = await Promise.all([
        leerTodas<{ numero_empleado: string | null; periodo: string | null; evaluador_nombre: string | null; compromisos: string | null }>(
          supabase,
          "evaluaciones_desempeno",
          "numero_empleado, periodo, evaluador_nombre, compromisos",
        ),
        leerTodas<{ numero: string | null; nombre: string; departamento: string | null }>(supabase, "employees", "numero, nombre, departamento"),
      ])
      const empByNum = new Map(emps.flatMap(e => (e.numero ? [[e.numero, e] as const] : [])))
      const rows = evals
        .filter(ev => Boolean(ev.compromisos?.trim()) && (ev.periodo ?? "").includes(String(anio)))
        .map(ev => {
          const emp = ev.numero_empleado ? empByNum.get(ev.numero_empleado) : undefined
          return {
            numero: ev.numero_empleado ?? "",
            nombre: emp?.nombre ?? "",
            departamento: emp?.departamento ?? "",
            periodo: ev.periodo ?? "",
            evaluador: ev.evaluador_nombre ?? "",
            compromisos: ev.compromisos!.trim(),
          }
        })
        .filter(r => !depFiltro || normalizar(r.departamento).includes(normalizar(depFiltro)))
        .sort((a, b) => a.departamento.localeCompare(b.departamento, "es") || a.nombre.localeCompare(b.nombre, "es"))

      const payload: DatosExportacionAsistente = {
        filename: `compromisos-desempeno-${anio}`,
        title: `COMPROMISOS DE EVALUACIONES ${anio}`,
        subtitle: `${depFiltro ? `DEPARTAMENTO: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "numero", header: "NO.", width: 10 },
          { key: "nombre", header: "NOMBRE", width: 28 },
          { key: "departamento", header: "DEPARTAMENTO", width: 20 },
          { key: "periodo", header: "PERIODO", width: 16 },
          { key: "evaluador", header: "EVALUADOR", width: 24 },
          { key: "compromisos", header: "COMPROMISOS", width: 42 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    if (report === "elegibles_promocion") {
      const depFiltro = strParam("departamento")
      const [emps, reglas, datosProm, depts, positions, posCourses, empCourses, evals] = await Promise.all([
        leerTodas<{ id: string; numero: string | null; nombre: string; departamento: string | null; puesto: string | null; fecha_ingreso: string | null }>(
          supabase,
          "employees",
          "id, numero, nombre, departamento, puesto, fecha_ingreso",
        ),
        leerTodas<{
          puesto: string
          promocion_a: string | null
          min_temporalidad_meses: number
          min_calificacion_examen: number
          min_calificacion_evaluacion: number
          min_porcentaje_cursos: number
          activo: boolean | null
        }>(supabase, "reglas_promocion", "puesto, promocion_a, min_temporalidad_meses, min_calificacion_examen, min_calificacion_evaluacion, min_porcentaje_cursos, activo"),
        leerTodas<{ numero: string; fecha_inicio_puesto: string | null; ultima_calificacion_examen: number | null }>(
          supabase,
          "datos_promocion",
          "numero, fecha_inicio_puesto, ultima_calificacion_examen",
        ),
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(supabase, "employee_courses", "employee_id, course_id, calificacion"),
        leerTodas<{ numero_empleado: string | null; calificacion_final: number | null; created_at: string | null }>(
          supabase,
          "evaluaciones_desempeno",
          "numero_empleado, calificacion_final, created_at",
        ),
      ])

      const reglaPorPuesto = new Map(reglas.filter(r => r.activo !== false).map(r => [clavePuesto(r.puesto), r]))
      const datosPorNum = new Map(datosProm.map(d => [d.numero, d]))
      const deptByKey = new Map(depts.map(d => [normalizar(d.name), d.id]))
      const posByKey = new Map(positions.map(p => [`${normalizar(p.name)}|${p.department_id}`, p.id]))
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
      const ultimaEvalPorNum = new Map<string, { cal: number; at: string }>()
      for (const ev of evals) {
        if (!ev.numero_empleado || typeof ev.calificacion_final !== "number") continue
        const at = ev.created_at ?? ""
        const prev = ultimaEvalPorNum.get(ev.numero_empleado)
        if (!prev || at > prev.at) ultimaEvalPorNum.set(ev.numero_empleado, { cal: ev.calificacion_final, at })
      }

      const rows: Record<string, string | number>[] = []
      for (const emp of emps) {
        if (!emp.puesto) continue
        const regla = reglaPorPuesto.get(clavePuesto(emp.puesto))
        if (!regla) continue
        if (depFiltro && !normalizar(emp.departamento ?? "").includes(normalizar(depFiltro))) continue
        const dato = emp.numero ? datosPorNum.get(emp.numero) : undefined
        const inicio = dato?.fecha_inicio_puesto ?? emp.fecha_ingreso
        const meses = inicio ? Math.floor(diasEntre(inicio, hoyIso) / 30.4375) : 0
        const dId = emp.departamento ? deptByKey.get(normalizar(emp.departamento)) : undefined
        const pId = dId ? posByKey.get(`${normalizar(emp.puesto)}|${dId}`) : undefined
        const req = pId ? reqByPos.get(pId) : undefined
        const taken = takenByEmp.get(emp.id)
        let aprobados = 0
        if (req) {
          for (const cid of req) {
            const cal = taken?.get(cid)
            if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) aprobados += 1
          }
        }
        const cursosPct = req?.size ? Math.round((aprobados / req.size) * 100) : 100
        const ultimaEval = emp.numero ? (ultimaEvalPorNum.get(emp.numero)?.cal ?? null) : null
        const examen = typeof dato?.ultima_calificacion_examen === "number" ? Number(dato.ultima_calificacion_examen) : null
        const cumpleBase =
          meses >= regla.min_temporalidad_meses &&
          cursosPct >= Number(regla.min_porcentaje_cursos) &&
          ultimaEval !== null &&
          ultimaEval >= Number(regla.min_calificacion_evaluacion)
        const cumpleExamen = examen !== null && examen >= Number(regla.min_calificacion_examen)
        const estado = cumpleBase && cumpleExamen ? "APTO" : cumpleBase ? "PENDIENTE EXAMEN" : "EN PROCESO"
        rows.push({
          numero: emp.numero ?? "",
          nombre: emp.nombre,
          departamento: emp.departamento ?? "",
          puesto: emp.puesto,
          destino: regla.promocion_a ?? "",
          meses,
          cursos: `${cursosPct}%`,
          evaluacion: ultimaEval ?? "-",
          examen: examen ?? "-",
          estado,
        })
      }
      const ordenEstado: Record<string, number> = { APTO: 0, "PENDIENTE EXAMEN": 1, "EN PROCESO": 2 }
      rows.sort((a, b) => (ordenEstado[String(a.estado)] ?? 9) - (ordenEstado[String(b.estado)] ?? 9) || String(a.nombre).localeCompare(String(b.nombre), "es"))

      const payload: DatosExportacionAsistente = {
        filename: `elegibles-promocion-${hoyIso}`,
        title: "ELEGIBILIDAD PARA CAMBIO DE CATEGORÍA",
        subtitle: `${depFiltro ? `DEPARTAMENTO: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
        columns: [
          { key: "numero", header: "NO.", width: 10 },
          { key: "nombre", header: "NOMBRE", width: 28 },
          { key: "departamento", header: "DEPARTAMENTO", width: 18 },
          { key: "puesto", header: "PUESTO ACTUAL", width: 22 },
          { key: "destino", header: "PROMOCIÓN A", width: 22 },
          { key: "meses", header: "MESES", width: 9 },
          { key: "cursos", header: "CURSOS", width: 10 },
          { key: "evaluacion", header: "EVAL.", width: 9 },
          { key: "examen", header: "EXAMEN", width: 10 },
          { key: "estado", header: "ESTADO", width: 18 },
        ],
        rows,
      }
      return Response.json(payload)
    }

    const depFiltro = strParam("departamento")
    const turnoFiltro = strParam("turno")
    const emps = await leerTodas<{
      numero: string | null
      nombre: string
      departamento: string | null
      area: string | null
      puesto: string | null
      turno: string | null
      fecha_ingreso: string | null
    }>(supabase, "employees", "numero, nombre, departamento, area, puesto, turno, fecha_ingreso")

    const rows = emps
      .filter(e => !depFiltro || normalizar(e.departamento ?? "").includes(normalizar(depFiltro)))
      .filter(e => !turnoFiltro || normalizar(e.turno ?? "").includes(normalizar(turnoFiltro)))
      .sort((a, b) => (a.departamento ?? "").localeCompare(b.departamento ?? "", "es") || a.nombre.localeCompare(b.nombre, "es"))
      .map(e => ({
        numero: e.numero ?? "",
        nombre: e.nombre,
        departamento: e.departamento ?? "",
        area: e.area ?? "",
        puesto: e.puesto ?? "",
        turno: e.turno ?? "",
        ingreso: e.fecha_ingreso ?? "",
      }))

    const payload: DatosExportacionAsistente = {
      filename: `plantilla-activa-${hoyIso}`,
      title: "DIRECTORIO DE PERSONAL ACTIVO",
      subtitle: `${depFiltro ? `DEPARTAMENTO: ${depFiltro.toUpperCase()} · ` : ""}FECHA: ${hoyIso} · TOTAL: ${rows.length}`,
      columns: [
        { key: "numero", header: "NO.", width: 10 },
        { key: "nombre", header: "NOMBRE", width: 30 },
        { key: "departamento", header: "DEPARTAMENTO", width: 20 },
        { key: "area", header: "ÁREA", width: 18 },
        { key: "puesto", header: "PUESTO", width: 24 },
        { key: "turno", header: "TURNO", width: 14 },
        { key: "ingreso", header: "INGRESO", width: 14 },
      ],
      rows,
    }
    return Response.json(payload)
  } catch (cause) {
    console.error("[asistente:exportar]", cause)
    return Response.json({ error: "No se pudo generar el archivo." }, { status: 500 })
  }
}
