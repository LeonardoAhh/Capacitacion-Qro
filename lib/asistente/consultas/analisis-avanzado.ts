import "server-only"

import { canAccessRoute } from "@/lib/constants/roles"
import { clavePuesto } from "@/lib/catalogos/organizacion"
import { HOME_PATH, SAFETY_HOME_PATH } from "@/lib/navigation"
import { DNC_PATH, EXAMENES_PATH, PLAN_ANUAL_PATH, PLANTILLA_PATH, PROMOCIONES_PATH, SAFETY_INDICATORS_PATH } from "@/lib/workspace-paths"
import {
  agregarAccion,
  APROBADO_MIN,
  diasEntre,
  fechaHoyIso,
  leerTodas,
  normalizar,
  sumarDiasIso,
  type ToolDefinition,
} from "./base"
import { leerMetas } from "@/lib/metas"

const PLAZO_DIAS: Record<string, number> = { "correccion inmediata": 0, "1 semana": 7, "15 dias": 15 }

const fechaLimiteHallazgo = (fecha: string | null, plazo: string | null): string | null => {
  if (!fecha || !plazo) return null
  const dias = PLAZO_DIAS[normalizar(plazo)]
  return dias === undefined ? null : sumarDiasIso(fecha, dias)
}

function isoWeekOf(iso: string): { semana: number; anio: number } {
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const anio = date.getUTCFullYear()
  const inicio = new Date(Date.UTC(anio, 0, 1))
  const semana = Math.ceil(((date.getTime() - inicio.getTime()) / 86400000 + 1) / 7)
  return { semana, anio }
}

/**
 * 5 herramientas de análisis avanzado en solo lectura:
 * elegibles_promocion, tendencia_seguridad, brecha_dnc_plan,
 * cobertura_banco_examenes y comparar_departamentos.
 */
export const herramientasAnalisisAvanzado: readonly ToolDefinition[] = [
  {
    declaration: {
      name: "elegibles_promocion",
      description:
        "Calcula qué empleados activos son aptos (o están a punto) para cambio de categoría cruzando reglas_promocion, antigüedad en puesto, % de cursos requeridos, última evaluación de desempeño y examen teórico.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Departamento opcional para filtrar." },
          puesto: { type: "STRING", description: "Puesto actual opcional para filtrar." },
        },
      },
    },
    allowed: role => canAccessRoute(role, PROMOCIONES_PATH),
    execute: async (args, ctx) => {
      const { supabase } = ctx
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const puestoFiltro = typeof args.puesto === "string" ? normalizar(args.puesto) : ""
      const hoyIso = fechaHoyIso()

      const [employees, reglas, datosProm, depts, positions, posCourses, empCourses, evals] = await Promise.all([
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
        leerTodas<{ numero: string; fecha_inicio_puesto: string | null; ultima_calificacion_examen: number | null; intentos_examen: number }>(
          supabase,
          "datos_promocion",
          "numero, fecha_inicio_puesto, ultima_calificacion_examen, intentos_examen",
        ),
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(
          supabase,
          "employee_courses",
          "employee_id, course_id, calificacion",
        ),
        leerTodas<{ numero_empleado: string | null; calificacion_final: number | null; created_at: string | null }>(
          supabase,
          "evaluaciones_desempeno",
          "numero_empleado, calificacion_final, created_at",
        ),
      ])

      const reglaPorPuesto = new Map(
        reglas.filter(r => r.activo !== false).map(r => [clavePuesto(r.puesto), r]),
      )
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

      type ItemProm = {
        numero: string | null
        nombre: string
        departamento: string | null
        puesto: string
        promocion_a: string | null
        estado: "apto" | "pendiente_examen" | "en_proceso"
        meses_en_puesto: number | null
        cursos_pct: number
        ultima_eval: number | null
        examen: number | null
        faltantes: string[]
      }

      const evaluados: ItemProm[] = []
      for (const emp of employees) {
        if (!emp.puesto) continue
        const regla = reglaPorPuesto.get(clavePuesto(emp.puesto))
        if (!regla) continue
        if (depFiltro && !normalizar(emp.departamento ?? "").includes(depFiltro)) continue
        if (puestoFiltro && !normalizar(emp.puesto).includes(puestoFiltro)) continue

        const dato = emp.numero ? datosPorNum.get(emp.numero) : undefined
        const fechaInicio = dato?.fecha_inicio_puesto ?? emp.fecha_ingreso
        const meses = fechaInicio ? Math.floor(diasEntre(fechaInicio, hoyIso) / 30.4375) : null

        const dId = emp.departamento ? deptByKey.get(normalizar(emp.departamento)) : undefined
        const pId = dId ? posByKey.get(`${normalizar(emp.puesto)}|${dId}`) : undefined
        const req = pId ? reqByPos.get(pId) : undefined
        const taken = takenByEmp.get(emp.id)
        let aprobados = 0
        const asignados = req?.size ?? 0
        if (req) {
          for (const cid of req) {
            const cal = taken?.get(cid)
            if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) aprobados += 1
          }
        }
        const cursosPct = asignados > 0 ? Math.round((aprobados / asignados) * 100) : 100
        const ultimaEval = emp.numero ? (ultimaEvalPorNum.get(emp.numero)?.cal ?? null) : null
        const examen = typeof dato?.ultima_calificacion_examen === "number" ? Number(dato.ultima_calificacion_examen) : null

        const faltantes: string[] = []
        if (meses === null || meses < regla.min_temporalidad_meses) {
          faltantes.push(`Antigüedad (${meses ?? 0}/${regla.min_temporalidad_meses} meses)`)
        }
        if (cursosPct < Number(regla.min_porcentaje_cursos)) {
          faltantes.push(`Cursos (${cursosPct}%/${regla.min_porcentaje_cursos}%)`)
        }
        if (ultimaEval === null || ultimaEval < Number(regla.min_calificacion_evaluacion)) {
          faltantes.push(`Evaluación (${ultimaEval ?? "sin eval"}/${regla.min_calificacion_evaluacion})`)
        }
        const cumpleExamen = examen !== null && examen >= Number(regla.min_calificacion_examen)
        if (!cumpleExamen) {
          faltantes.push(`Examen (${examen ?? "pendiente"}/${regla.min_calificacion_examen})`)
        }

        const estado: ItemProm["estado"] =
          faltantes.length === 0
            ? "apto"
            : faltantes.length === 1 && !cumpleExamen
              ? "pendiente_examen"
              : "en_proceso"

        evaluados.push({
          numero: emp.numero,
          nombre: emp.nombre,
          departamento: emp.departamento,
          puesto: emp.puesto,
          promocion_a: regla.promocion_a,
          estado,
          meses_en_puesto: meses,
          cursos_pct: cursosPct,
          ultima_eval: ultimaEval,
          examen,
          faltantes,
        })
      }

      const aptos = evaluados.filter(e => e.estado === "apto")
      const pendienteExamen = evaluados.filter(e => e.estado === "pendiente_examen")
      agregarAccion(ctx, "Abrir Categorías", PROMOCIONES_PATH)

      return {
        alcance: depFiltro ? args.departamento : "Todos los departamentos",
        total_con_regla: evaluados.length,
        aptos_total: aptos.length,
        pendiente_solo_examen_total: pendienteExamen.length,
        en_proceso_total: evaluados.length - aptos.length - pendienteExamen.length,
        aptos: aptos.slice(0, 15),
        pendientes_solo_examen: pendienteExamen.slice(0, 12),
      }
    },
  },
  {
    declaration: {
      name: "tendencia_seguridad",
      description:
        "Evolución de Safe Walk en las últimas N semanas (por defecto 6, máximo 12): hallazgos detectados, cerrados, tasa de cierre % y áreas más reincidentes, con gráfica automática.",
      parameters: {
        type: "OBJECT",
        properties: {
          semanas: { type: "NUMBER", description: "Cantidad de semanas hacia atrás (por defecto 6, máximo 12)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, SAFETY_HOME_PATH),
    execute: async (args, ctx) => {
      const nRaw = typeof args.semanas === "number" && Number.isFinite(args.semanas) ? Math.round(args.semanas) : 6
      const nSemanas = Math.min(Math.max(nRaw, 2), 12)
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""
      const hoyIso = fechaHoyIso()
      const desdeIso = sumarDiasIso(hoyIso, -nSemanas * 7)

      const rows = await leerTodas<{
        departments: string[] | null
        status: string | null
        finding_date: string | null
      }>(
        ctx.supabase,
        "safety_findings",
        "departments, status, finding_date",
        t => t.select("departments, status, finding_date").gte("finding_date", desdeIso),
      )

      const filtrados = rows.filter(
        r => r.finding_date && (!depFiltro || (r.departments ?? []).some(d => normalizar(d).includes(depFiltro))),
      )

      const porSemana = new Map<string, { label: string; detectados: number; cerrados: number }>()
      const porArea = new Map<string, number>()

      for (const r of filtrados) {
        const { semana, anio } = isoWeekOf(r.finding_date!)
        const key = `${anio}-${String(semana).padStart(2, "0")}`
        const acc = porSemana.get(key) ?? { label: `Sem ${semana}`, detectados: 0, cerrados: 0 }
        acc.detectados += 1
        if (normalizar(r.status ?? "") === "cerrado") acc.cerrados += 1
        porSemana.set(key, acc)
        for (const dep of r.departments ?? []) {
          porArea.set(dep, (porArea.get(dep) ?? 0) + 1)
        }
      }

      const serie = Array.from(porSemana.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-nSemanas)
        .map(([, v]) => ({
          semana: v.label,
          detectados: v.detectados,
          cerrados: v.cerrados,
          tasa_cierre_pct: v.detectados > 0 ? Math.round((v.cerrados / v.detectados) * 100) : 0,
        }))

      const totalDet = filtrados.length
      const totalCer = filtrados.filter(r => normalizar(r.status ?? "") === "cerrado").length

      if (serie.length >= 2) {
        ctx.widgets.chart = {
          title: `Hallazgos detectados (últimas ${serie.length} semanas)`,
          unit: "hallazgos",
          items: serie.map(s => ({ label: s.semana, value: s.detectados })),
        }
      }
      agregarAccion(ctx, "Abrir Indicators", SAFETY_INDICATORS_PATH)
      agregarAccion(ctx, "Abrir Safe Walk", SAFETY_HOME_PATH)

      return {
        alcance: depFiltro ? args.departamento : "Todas las áreas",
        semanas_analizadas: serie.length,
        total_detectados: totalDet,
        total_cerrados: totalCer,
        tasa_cierre_global_pct: totalDet > 0 ? Math.round((totalCer / totalDet) * 100) : 0,
        serie_semanal: serie,
        areas_mas_reincidentes: Array.from(porArea.entries())
          .map(([area, hallazgos]) => ({ area, hallazgos }))
          .sort((a, b) => b.hallazgos - a.hallazgos)
          .slice(0, 6),
      }
    },
  },
  {
    declaration: {
      name: "brecha_dnc_plan",
      description:
        "Cruza las necesidades registradas en la DNC de un año contra los cursos ya programados en el Plan Anual (y cursos fijos) para listar qué cursos del DNC faltan por programar.",
      parameters: {
        type: "OBJECT",
        properties: {
          anio: { type: "NUMBER", description: "Año opcional (por defecto el actual)." },
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, DNC_PATH) || canAccessRoute(role, PLAN_ANUAL_PATH),
    execute: async (args, ctx) => {
      const { supabase } = ctx
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""

      const [depts, reportes, necesidades, planCursos, fijos, cursos] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; department_id: string }>(
          supabase,
          "dnc_reportes",
          "id, department_id",
          t => t.select("id, department_id").eq("anio", anio),
        ),
        leerTodas<{ reporte_id: string; curso_nombre: string; course_id: string | null; tipo: string }>(
          supabase,
          "dnc_necesidades",
          "reporte_id, curso_nombre, course_id, tipo, dnc_reportes!inner(anio)",
          t => t.select("reporte_id, curso_nombre, course_id, tipo, dnc_reportes!inner(anio)").eq("dnc_reportes.anio", anio),
        ),
        leerTodas<{ nombre: string }>(
          supabase,
          "plan_anual_cursos",
          "nombre",
          t => t.select("nombre").eq("anio", anio),
        ),
        leerTodas<{ course_id: string }>(supabase, "plan_anual_cursos_fijos", "course_id"),
        leerTodas<{ id: string; name: string }>(supabase, "courses", "id, name"),
      ])

      const deptName = new Map(depts.map(d => [d.id, d.name]))
      const repDept = new Map(reportes.map(r => [r.id, deptName.get(r.department_id) ?? "Departamento"]))
      const courseName = new Map(cursos.map(c => [c.id, c.name]))
      const programadosNorm = new Set(planCursos.map(c => normalizar(c.nombre)))
      const fijosIds = new Set(fijos.map(f => f.course_id))
      for (const fid of fijosIds) {
        const cn = courseName.get(fid)
        if (cn) programadosNorm.add(normalizar(cn))
      }

      const faltantes: Array<{ departamento: string; curso: string; tipo: string }> = []
      let cubiertas = 0
      for (const n of necesidades) {
        const dep = repDept.get(n.reporte_id) ?? "Departamento"
        if (depFiltro && !normalizar(dep).includes(depFiltro)) continue
        const yaEnPlan =
          (n.course_id && fijosIds.has(n.course_id)) ||
          programadosNorm.has(normalizar(n.curso_nombre))
        if (yaEnPlan) cubiertas += 1
        else faltantes.push({ departamento: dep, curso: n.curso_nombre, tipo: n.tipo })
      }

      const porDepto = new Map<string, number>()
      for (const f of faltantes) porDepto.set(f.departamento, (porDepto.get(f.departamento) ?? 0) + 1)

      agregarAccion(ctx, "Abrir Plan Anual", PLAN_ANUAL_PATH)
      agregarAccion(ctx, "Abrir DNC", DNC_PATH)

      return {
        anio,
        alcance: depFiltro ? args.departamento : "Todos los departamentos",
        total_necesidades_evaluadas: cubiertas + faltantes.length,
        cubiertas_en_plan: cubiertas,
        faltantes_por_programar: faltantes.length,
        por_departamento: Array.from(porDepto.entries())
          .map(([departamento, pendientes]) => ({ departamento, pendientes }))
          .sort((a, b) => b.pendientes - a.pendientes),
        cursos_sin_programar: faltantes.slice(0, 20),
      }
    },
  },
  {
    declaration: {
      name: "cobertura_banco_examenes",
      description:
        "Compara la cantidad de preguntas disponibles en el banco por departamento contra las reglas activas de exámenes (D->C, C->B, B->A) para detectar a qué departamentos les faltan preguntas.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamento: { type: "STRING", description: "Departamento opcional." },
        },
      },
    },
    allowed: role => canAccessRoute(role, EXAMENES_PATH),
    execute: async (args, ctx) => {
      const { supabase } = ctx
      const depFiltro = typeof args.departamento === "string" ? normalizar(args.departamento) : ""

      const [preguntas, reglas] = await Promise.all([
        leerTodas<{ departamento: string | null }>(supabase, "preguntas_examen", "departamento"),
        leerTodas<{ departamento: string | null; transicion: string | null; num_preguntas: number | null; activo: boolean | null }>(
          supabase,
          "reglas_examen",
          "departamento, transicion, num_preguntas, activo",
        ),
      ])

      const pregCount = new Map<string, number>()
      for (const p of preguntas) {
        if (!p.departamento) continue
        const key = normalizar(p.departamento)
        pregCount.set(key, (pregCount.get(key) ?? 0) + 1)
      }

      const brechas: Array<{ departamento: string; transicion: string; disponibles: number; requeridas: number; faltan: number }> = []
      let reglasActivas = 0

      for (const r of reglas) {
        if (r.activo === false || !r.departamento || !r.num_preguntas) continue
        if (depFiltro && !normalizar(r.departamento).includes(depFiltro)) continue
        reglasActivas += 1
        const disp = pregCount.get(normalizar(r.departamento)) ?? 0
        if (disp < r.num_preguntas) {
          brechas.push({
            departamento: r.departamento,
            transicion: r.transicion ?? "",
            disponibles: disp,
            requeridas: r.num_preguntas,
            faltan: r.num_preguntas - disp,
          })
        }
      }

      brechas.sort((a, b) => b.faltan - a.faltan)
      agregarAccion(ctx, "Abrir Banco de preguntas", `${EXAMENES_PATH}?tab=banco`)
      agregarAccion(ctx, "Abrir Reglas de exámenes", `${EXAMENES_PATH}?tab=reglas`)

      return {
        alcance: depFiltro ? args.departamento : "Todos los departamentos",
        reglas_activas_revisadas: reglasActivas,
        transiciones_con_faltante: brechas.length,
        brechas: brechas.slice(0, 20),
      }
    },
  },
  {
    declaration: {
      name: "comparar_departamentos",
      description:
        "Compara 2 a 4 departamentos cara a cara en plantilla activa, cumplimiento de cursos %, promedio de desempeño, evaluaciones de nuevo ingreso vencidas, retardos y hallazgos vencidos, con gráfica automática.",
      parameters: {
        type: "OBJECT",
        properties: {
          departamentos: {
            type: "ARRAY",
            description: "Lista de 2 a 4 nombres de departamentos a comparar (ej. ['Calidad', 'Producción']).",
            items: { type: "STRING" },
          },
          anio: { type: "NUMBER", description: "Año opcional para evaluaciones y retardos (por defecto el actual)." },
        },
        required: ["departamentos"],
      },
    },
    allowed: role => canAccessRoute(role, PLANTILLA_PATH) || canAccessRoute(role, HOME_PATH),
    execute: async (args, ctx) => {
      const { meta_capacitacion: metaCapacitacion } = await leerMetas(ctx.supabase)
      const { supabase, role } = ctx
      const rawDeps = Array.isArray(args.departamentos)
        ? args.departamentos.filter((d): d is string => typeof d === "string" && d.trim().length > 0).slice(0, 4)
        : []
      if (rawDeps.length < 2) {
        return { error: "Indica al menos 2 departamentos para comparar." }
      }
      const anio = typeof args.anio === "number" && Number.isInteger(args.anio) ? args.anio : new Date().getFullYear()
      const hoyIso = fechaHoyIso()
      const veSeguridad = canAccessRoute(role, SAFETY_HOME_PATH)

      const [depts, positions, posCourses, employees, empCourses, evals, ingresos, retardos, hallazgos] = await Promise.all([
        leerTodas<{ id: string; name: string }>(supabase, "departments", "id, name"),
        leerTodas<{ id: string; name: string; department_id: string }>(supabase, "positions", "id, name, department_id"),
        leerTodas<{ position_id: string; course_id: string }>(supabase, "position_courses", "position_id, course_id"),
        leerTodas<{ id: string; numero: string | null; departamento: string | null; puesto: string | null }>(
          supabase,
          "employees",
          "id, numero, departamento, puesto",
        ),
        leerTodas<{ employee_id: string; course_id: string | null; calificacion: number | null }>(
          supabase,
          "employee_courses",
          "employee_id, course_id, calificacion",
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
              t => t.select("departments, status, deadline, finding_date").neq("status", "Cerrado"),
            )
          : Promise.resolve([]),
      ])

      const elegidos = rawDeps
        .map(name => depts.find(d => normalizar(d.name).includes(normalizar(name))))
        .filter((d): d is { id: string; name: string } => Boolean(d))

      const unicos = Array.from(new Map(elegidos.map(d => [d.id, d])).values())
      if (unicos.length < 2) {
        return { error: "No se encontraron al menos 2 departamentos válidos con esos nombres." }
      }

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

      const comparativo = unicos.map(dept => {
        const delDepto = employees.filter(e => e.departamento && normalizar(e.departamento) === normalizar(dept.name))
        const nums = new Set(delDepto.flatMap(e => (e.numero ? [e.numero] : [])))

        let asignados = 0
        let aprobados = 0
        for (const emp of delDepto) {
          const pId = emp.puesto ? posByKey.get(`${normalizar(emp.puesto)}|${dept.id}`) : undefined
          const req = pId ? reqByPos.get(pId) : undefined
          if (!req?.size) continue
          const taken = takenByEmp.get(emp.id)
          for (const cid of req) {
            asignados += 1
            const cal = taken?.get(cid)
            if (cal !== undefined && cal !== null && cal >= APROBADO_MIN) aprobados += 1
          }
        }

        const evalsDepto = evals.filter(ev => ev.numero_empleado && nums.has(ev.numero_empleado) && typeof ev.calificacion_final === "number")
        const promEval = evalsDepto.length
          ? Number((evalsDepto.reduce((acc, e) => acc + (e.calificacion_final ?? 0), 0) / evalsDepto.length).toFixed(1))
          : null

        let evalsIngresoVencidas = 0
        for (const r of ingresos) {
          if (r.tipo_contrato === "Indeterminado") continue
          if (r.numero && !nums.has(r.numero)) continue
          if (!r.departamento || normalizar(r.departamento) !== normalizar(dept.name)) continue
          if (r.eval_1_calificacion == null && r.eval_1_fecha && r.eval_1_fecha < hoyIso) evalsIngresoVencidas += 1
          if (r.eval_2_calificacion == null && r.eval_2_fecha && r.eval_2_fecha < hoyIso) evalsIngresoVencidas += 1
          if (r.eval_3_calificacion == null && r.eval_3_fecha && r.eval_3_fecha < hoyIso) evalsIngresoVencidas += 1
        }

        const totalRetardos = retardos
          .filter(r => r.numero_empleado && nums.has(r.numero_empleado))
          .reduce((acc, r) => acc + (r.cantidad ?? 0), 0)

        const hallazgosVencidos = hallazgos.filter(h => {
          const lim = fechaLimiteHallazgo(h.finding_date, h.deadline)
          return Boolean(lim && lim < hoyIso) && (h.departments ?? []).some(d => normalizar(d) === normalizar(dept.name))
        }).length

        return {
          departamento: dept.name,
          empleados: delDepto.length,
          cumplimiento_cursos_pct: asignados > 0 ? Math.round((aprobados / asignados) * 100) : 100,
          cursos_pendientes: asignados - aprobados,
          promedio_desempeno: promEval,
          evals_ingreso_vencidas: evalsIngresoVencidas,
          retardos_anio: totalRetardos,
          ...(veSeguridad ? { hallazgos_vencidos: hallazgosVencidos } : {}),
        }
      })

      ctx.widgets.chart = {
        title: "Cumplimiento de capacitación",
        unit: "%",
        target: metaCapacitacion,
        items: comparativo.map(c => ({ label: c.departamento, value: c.cumplimiento_cursos_pct })),
      }
      agregarAccion(ctx, "Ver tablero de Inicio", HOME_PATH)

      return { anio, comparativo }
    },
  },
]
