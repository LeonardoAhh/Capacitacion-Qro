import "server-only"

import { canAccessRoute } from "@/lib/constants/roles"
import { leerPlantillaOcupada, llave, sinNivel } from "@/lib/catalogos/plantilla-autorizada"
import { calcularVacantes, coberturaDe, reporteVacantes } from "@/lib/reclutamiento/vacantes"
import { COLUMNAS_TABULADOR, coincide, PESOS, TIPOS_TABULADOR, type PuestoTabulador } from "@/lib/reclutamiento/tabulador"
import { COLUMNAS_INGRESO, reporteAsignacionRuta, turnoIngreso, usaTransporte, type EmpleadoIngreso } from "@/lib/reclutamiento/ingresos"
import { inicioSemana, sumarDias } from "@/lib/fechas"
import {
  buscarCandidatos, COLUMNAS_CANDIDATO, enGrupo, ETAPAS, ETAPAS_ACTIVAS, etapaDe, resumenCandidatos, resumenPorReclutador, semanasPauta, validarCandidato,
  type Candidato,
} from "@/lib/reclutamiento/candidatos"
import { RECRUITMENT_CANDIDATES_PATH, RECRUITMENT_DEPARTURE_REASONS_PATH, RECRUITMENT_LEAVE_PATH, RECRUITMENT_METRICS_PATH, RECRUITMENT_PAY_SCALE_PATH, RECRUITMENT_REPORT_PATH, RECRUITMENT_TRANSPORT_PATH, RECRUITMENT_VACANCIES_PATH } from "@/lib/workspace-paths"
import { CATEGORY_META } from "@/lib/constants/incidencias"
import { requiereExcepcion, validarAusencia } from "@/lib/reclutamiento/ausencias"
import { calcularIndicadores, eficienciaDeBaja, mesAnterior, SIN_RECLUTADOR, type Ingreso, type Meta } from "@/lib/reclutamiento/indicadores"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"
import { diasDelMes, esIncidencia, formatMes, leerReporte, SIN_AREA, totalesDelMes, type ReporteFila } from "@/lib/reclutamiento/reporte-diario"
import { agregarAccion, fechaHoyIso, leerTodas, normalizar, type ToolDefinition } from "./base"

/**
 * Reclutamiento para el asistente (vacantes, cobertura de un puesto, ingresos con su ruta y candidatos). Da lo que en rys daban los botones de Resumen y Reporte
 * (copiar a WhatsApp), que en cp no se trajeron: el texto sale en un bloque para copiar.
 */

const consultarVacantes: ToolDefinition = {
  declaration: {
    name: "consultar_vacantes",
    description:
      "Vacantes de Reclutamiento: puestos donde faltan personas contra la plantilla autorizada (de plantilla y de respaldo), por departamento y área, y el reporte de vacantes listo para WhatsApp. Úsala cuando pregunten por vacantes, puestos por cubrir, cuánta gente falta o pidan el reporte de vacantes.",
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: puesto, área o departamento para filtrar (ej. \"operador\", \"producción\")." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_VACANCIES_PATH),
  execute: async (args, ctx) => {
    const filas = await leerPlantillaOcupada((tabla, columnas) => leerTodas(ctx.supabase, tabla, columnas))
    agregarAccion(ctx, "Abrir Vacantes", RECRUITMENT_VACANCIES_PATH)

    const palabras = normalizar(typeof args.consulta === "string" ? args.consulta : "").split(/\s+/).filter(Boolean)
    const vacantes = calcularVacantes(filas).filter(v => {
      const texto = normalizar(`${v.puesto} ${v.area.name} ${v.departamento}`)
      return palabras.every(p => texto.includes(p))
    })

    return {
      total: vacantes.reduce((suma, v) => suma + v.total, 0),
      de_plantilla: vacantes.reduce((suma, v) => suma + v.faltanPlantilla, 0),
      de_respaldo: vacantes.reduce((suma, v) => suma + v.faltanRespaldo, 0),
      puestos: vacantes.map(v => ({
        puesto: v.puesto, departamento: v.departamento, area: v.area.name,
        ocupados: v.ocupados, autorizados: v.autorizados, respaldo: v.respaldo,
        faltan_plantilla: v.faltanPlantilla, faltan_respaldo: v.faltanRespaldo,
      })),
      reporte_whatsapp: reporteVacantes(vacantes, fechaHoyIso()),
      nota: "Si piden el reporte o algo para copiar o mandar, entrega reporte_whatsapp tal cual dentro de un bloque ```mensaje```. Los empleados cubren primero la plantilla autorizada y lo que sobra, el respaldo.",
    }
  },
}

const coberturaPuesto: ToolDefinition = {
  declaration: {
    name: "cobertura_puesto",
    description:
      "Cobertura de un puesto (Reclutamiento): por cada área donde está autorizado, cuántos autorizados y de respaldo (backup) tiene, cuántos lo ocupan hoy, sus vacantes de plantilla y de respaldo, sus próximos ingresos (ya dados de alta con fecha futura) y los candidatos activos para ese puesto con su etapa del proceso, cita y reclutador. Úsala cuando pregunten por la cobertura de un puesto, cuántos faltan en un puesto, su backup o autorizado, quién está por ingresar a ese puesto o qué candidatos hay para él.",
    parameters: {
      type: "OBJECT",
      properties: {
        puesto: { type: "STRING", description: "Puesto sin nivel o parte de él (ej. \"operador de máquina\", \"montador\")." },
        area: { type: "STRING", description: "Opcional: área o departamento para acotar (ej. \"producción 1er turno\", \"calidad\")." },
      },
      required: ["puesto"],
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_VACANCIES_PATH),
  execute: async (args, ctx) => {
    const palabras = (texto: unknown) => normalizar(typeof texto === "string" ? texto : "").split(/\s+/).filter(Boolean)
    const buscado = palabras(args.puesto)
    if (!buscado.length) return { error: "Indica el puesto." }
    const enArea = palabras(args.area)
    const hoy = fechaHoyIso()

    const [plantilla, proximos, candidatos, reclutadores] = await Promise.all([
      leerPlantillaOcupada((tabla, columnas) => leerTodas(ctx.supabase, tabla, columnas)),
      leerTodas<{ numero: string | null; nombre: string; departamento: string | null; area: string | null; puesto: string | null; fecha_ingreso: string }>(
        ctx.supabase, "employees", "numero, nombre, departamento, area, puesto, fecha_ingreso",
        q => q.select("numero, nombre, departamento, area, puesto, fecha_ingreso").gt("fecha_ingreso", hoy)),
      leerTodas<Candidato>(ctx.supabase, "candidatos", COLUMNAS_CANDIDATO, q => q.select(COLUMNAS_CANDIDATO).in("etapa", [...ETAPAS_ACTIVAS])),
      leerTodas<{ id: string; nombre_corto: string }>(ctx.supabase, "reclutadores", "id, nombre_corto"),
    ])
    agregarAccion(ctx, "Abrir Vacantes", RECRUITMENT_VACANCIES_PATH)
    agregarAccion(ctx, "Abrir Candidatos", RECRUITMENT_CANDIDATES_PATH)

    const contiene = (texto: string, buscadas: string[]) => { const t = normalizar(texto); return buscadas.every(p => t.includes(p)) }
    const filas = plantilla
      .filter(f => contiene(f.puesto, buscado) && (!enArea.length || contiene(`${f.area.name} ${f.departamento}`, enArea)))
      .map(coberturaDe)
      .sort((a, b) => a.departamento.localeCompare(b.departamento, "es") || a.area.name.localeCompare(b.area.name, "es"))
    if (!filas.length) {
      const parecidos = [...new Set(plantilla.filter(f => buscado.some(p => normalizar(f.puesto).includes(p))).map(f => f.puesto))].slice(0, 10)
      return { error: "Ese puesto no está en la plantilla autorizada" + (enArea.length ? " de esa área" : "") + ".", puestos_parecidos: parecidos }
    }

    const puestosBase = new Set(filas.map(f => llave(f.puesto)))
    const nombreReclutador = new Map(reclutadores.map(r => [r.id, r.nombre_corto]))
    const deLaFila = (f: (typeof filas)[number]) => proximos.filter(e =>
      llave(e.departamento) === llave(f.departamento) && llave(e.area) === llave(f.area.name) && llave(sinNivel(e.puesto)) === llave(f.puesto))
    const suma = (campo: "autorizados" | "respaldo" | "ocupados" | "faltanPlantilla" | "faltanRespaldo") => filas.reduce((s, f) => s + f[campo], 0)
    const totalProximos = filas.reduce((s, f) => s + deLaFila(f).length, 0)
    const activos = candidatos.filter(c => puestosBase.has(llave(sinNivel(c.puesto))))

    return {
      totales: {
        autorizados: suma("autorizados"), respaldo: suma("respaldo"),
        ocupados: suma("ocupados"), ocupados_hoy: suma("ocupados") - totalProximos, proximos_ingresos: totalProximos,
        vacantes_plantilla: suma("faltanPlantilla"), vacantes_respaldo: suma("faltanRespaldo"),
        candidatos_activos: activos.length,
      },
      por_area: filas.map(f => {
        const llegan = deLaFila(f)
        return {
          departamento: f.departamento, area: f.area.name, puesto: f.puesto,
          autorizados: f.autorizados, respaldo: f.respaldo,
          ocupados: f.ocupados, ocupados_hoy: f.ocupados - llegan.length,
          vacantes_plantilla: f.faltanPlantilla, vacantes_respaldo: f.faltanRespaldo,
          excedente: Math.max(0, f.ocupados - f.autorizados - f.respaldo),
          proximos_ingresos: llegan.map(e => ({ numero: e.numero, nombre: e.nombre, puesto: e.puesto, fecha_ingreso: e.fecha_ingreso })),
        }
      }),
      candidatos_activos: activos
        .sort((a, b) => (a.fecha_cita ?? "").localeCompare(b.fecha_cita ?? ""))
        .map(c => ({
          nombre: c.nombre, puesto: c.puesto, departamento: c.departamento, area: c.area,
          etapa: etapaDe(c.etapa).label, cita: c.fecha_cita,
          reclutador: (c.reclutador_id && nombreReclutador.get(c.reclutador_id)) || "Sin asignar",
        })),
      nota: "Ocupados incluye a los próximos ingresos (ya dados de alta con fecha futura); ocupados_hoy no. Las vacantes ya descuentan a los próximos ingresos: los empleados cubren primero la plantilla autorizada y lo que sobra, el respaldo. Los candidatos se buscan por puesto (sin nivel) en cualquier área; su área puede venir escrita distinto si vienen de rys.",
    }
  },
}

const consultarIngresosRuta: ToolDefinition = {
  declaration: {
    name: "consultar_ingresos_ruta",
    description:
      "Ingresos de personal y su asignación de ruta de transporte (Reclutamiento › Rutas › Ingresos de la semana): quién ingresa en una fecha o en la semana, su turno, ruta y parada, a quién le falta ruta o parada, y el texto de asignación de ruta listo para WhatsApp. Úsala cuando pregunten quién ingresa, por la ruta de los nuevos ingresos o pidan la asignación de ruta para transporte.",
    parameters: {
      type: "OBJECT",
      properties: {
        fecha: { type: "STRING", description: "Opcional: fecha de ingreso AAAA-MM-DD. Sin fecha, la semana actual (lunes a domingo)." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_TRANSPORT_PATH),
  execute: async (args, ctx) => {
    const fecha = typeof args.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.fecha) ? args.fecha : null
    const desde = fecha ?? inicioSemana(fechaHoyIso())
    const hasta = fecha ?? sumarDias(desde, 6)
    const [empleados, claves] = await Promise.all([
      leerTodas<EmpleadoIngreso>(ctx.supabase, "employees", COLUMNAS_INGRESO, q =>
        q.select(COLUMNAS_INGRESO).gte("fecha_ingreso", desde).lte("fecha_ingreso", hasta).order("fecha_ingreso").order("nombre")),
      leerTodas<{ clave: string; turno: string }>(ctx.supabase, "claves_horario", "clave, turno"),
    ])
    agregarAccion(ctx, "Abrir Rutas", RECRUITMENT_TRANSPORT_PATH)
    const catalogo = { claves: new Map(claves.map(c => [c.clave, { turno: c.turno, dias: [] }])) }

    const ingresos = empleados.map(e => {
      const turno = turnoIngreso(e, catalogo)
      return { numero: e.numero, nombre: e.nombre, puesto: e.puesto, fecha_ingreso: e.fecha_ingreso, turno, usa_transporte: usaTransporte(turno), ruta: e.ruta, parada: e.parada }
    })
    const conTransporte = ingresos.filter(e => e.usa_transporte)
    return {
      periodo: fecha ? { fecha } : { desde, hasta },
      total: ingresos.length,
      usan_transporte: conTransporte.length,
      sin_ruta: conTransporte.filter(e => !e.ruta).length,
      sin_parada: conTransporte.filter(e => !e.parada).length,
      ingresos,
      reporte_whatsapp: reporteAsignacionRuta(empleados, catalogo),
      nota: "Si piden la asignación de ruta o algo para copiar o mandar, entrega reporte_whatsapp tal cual dentro de un bloque ```mensaje```. El turno 5 y el mixto no usan transporte. Los formatos de credencial y contratos se imprimen en Rutas › Ingresos de la semana.",
    }
  },
}

const MAX_CANDIDATOS = 30

const consultarCandidatos: ToolDefinition = {
  declaration: {
    name: "consultar_candidatos",
    description:
      "Candidatos de Reclutamiento: cuántos hay en proceso y en qué etapa (entrevista, entrega o faltan documentos, feedback pendiente), buscar a un candidato por nombre, teléfono o puesto, su cita y reclutador, el resumen de candidatos activos listo para WhatsApp, y las métricas del mes: candidatos por reclutador (contratados, rechazados, no asistió) y Pauta por semana contra su meta. Úsala cuando pregunten por candidatos, entrevistas, citas, el resumen de candidatos o las métricas de Pauta.",
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: nombre, teléfono o puesto del candidato." },
        mes: { type: "STRING", description: "Opcional: mes AAAA-MM para las métricas; por defecto el actual." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_CANDIDATES_PATH),
  execute: async (args, ctx) => {
    const [candidatos, reclutadores, parametros] = await Promise.all([
      leerTodas<Candidato>(ctx.supabase, "candidatos", COLUMNAS_CANDIDATO),
      leerTodas<{ id: string; nombre: string; nombre_corto: string; en_metricas: boolean }>(ctx.supabase, "reclutadores", "id, nombre, nombre_corto, en_metricas"),
      leerTodas<{ clave: string; valor: unknown }>(ctx.supabase, "parametros_reclutamiento", "clave, valor"),
    ])
    // Meta y fuente de Pauta desde parametros_reclutamiento, igual que la pantalla de Indicadores.
    const parametro = (clave: string) => parametros.find(p => p.clave === clave)?.valor
    const pauta = {
      meta_pauta: Number(parametro("meta_pauta")),
      meta_pauta_reclutador: Number(parametro("meta_pauta_reclutador")),
      fuente_pauta: String(parametro("fuente_pauta") ?? ""),
    }
    agregarAccion(ctx, "Abrir Candidatos", RECRUITMENT_CANDIDATES_PATH)
    agregarAccion(ctx, "Abrir Indicadores", RECRUITMENT_METRICS_PATH)
    const hoy = fechaHoyIso()
    const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes) ? args.mes : hoy.slice(0, 7)
    const nombre = new Map(reclutadores.map(r => [r.id, r.nombre_corto]))
    const nombreReclutador = (id: string | null) => (id && nombre.get(id)) || "Sin asignar"
    const consulta = typeof args.consulta === "string" ? args.consulta.trim() : ""
    const activos = candidatos.filter(c => enGrupo(c, "activos"))
    const encontrados = consulta ? buscarCandidatos(candidatos, consulta) : activos

    return {
      en_proceso: activos.length,
      por_etapa: Object.fromEntries([...ETAPAS_ACTIVAS].map(e => [etapaDe(e).label, activos.filter(c => c.etapa === e).length])),
      contratados_total: candidatos.filter(c => c.etapa === "contratado").length,
      candidatos: encontrados.slice(0, MAX_CANDIDATOS).map(c => ({
        nombre: c.nombre, telefono: c.telefono, puesto: c.puesto, departamento: c.departamento, area: c.area,
        etapa: etapaDe(c.etapa).label, cita: c.fecha_cita, reclutador: nombreReclutador(c.reclutador_id), fuente: c.fuente,
        numero_empleado: c.numero_empleado,
      })),
      candidatos_sin_mostrar: Math.max(0, encontrados.length - MAX_CANDIDATOS),
      metricas_del_mes: {
        mes,
        por_reclutador: resumenPorReclutador(candidatos, reclutadores, mes).map(({ id: _id, ...r }) => r),
        pauta_por_semana: semanasPauta(candidatos, mes, null, pauta),
      },
      resumen_whatsapp: resumenCandidatos(candidatos, nombreReclutador, hoy),
      nota: `Si piden el resumen o algo para copiar o mandar, entrega resumen_whatsapp tal cual dentro de un bloque \`\`\`mensaje\`\`\`. Las métricas del mes cuentan candidatos por fecha de entrevista; Pauta usa semanas de miércoles a martes con meta de ${pauta.meta_pauta} contrataciones (${pauta.meta_pauta_reclutador} por reclutador). El pase de entrevista se genera como imagen en la ficha del candidato.`,
    }
  },
}

const MAX_TABULADOR = 40

const consultarTabulador: ToolDefinition = {
  declaration: {
    name: "consultar_tabulador",
    description:
      "Tabulador de sueldos (Reclutamiento › Tabulador): sueldo diario y mensual de un puesto por área, sindicalizado o no sindicalizado, del año más reciente (u otro). Úsala cuando pregunten cuánto gana un puesto, su sueldo o salario, o qué puestos de un área están en el tabulador.",
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: puesto o área (ej. \"operador de máquina\", \"almacén\")." },
        tipo: { type: "STRING", description: "Opcional: \"sindicalizado\" o \"no_sindicalizado\"." },
        anio: { type: "NUMBER", description: "Opcional: año del tabulador; por defecto el más reciente." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_PAY_SCALE_PATH),
  execute: async (args, ctx) => {
    const todos = await leerTodas<PuestoTabulador>(ctx.supabase, "tabulador_sueldos", COLUMNAS_TABULADOR)
    agregarAccion(ctx, "Abrir Tabulador", RECRUITMENT_PAY_SCALE_PATH)
    const anios = [...new Set(todos.map(p => p.anio))].sort((a, b) => b - a)
    if (!anios.length) return { error: "El tabulador aún no tiene puestos." }
    const anio = typeof args.anio === "number" && anios.includes(args.anio) ? args.anio : anios[0]
    const tipo = args.tipo === "sindicalizado" || args.tipo === "no_sindicalizado" ? args.tipo : null
    const consulta = typeof args.consulta === "string" ? args.consulta : ""
    const encontrados = todos.filter(p => p.anio === anio && (!tipo || p.tipo === tipo) && (!consulta.trim() || coincide(p, consulta)))
      .sort((a, b) => a.area.localeCompare(b.area, "es") || b.sueldo_diario - a.sueldo_diario)
    return {
      anio, anios_disponibles: anios,
      total: encontrados.length,
      puestos: encontrados.slice(0, MAX_TABULADOR).map(p => ({
        puesto: p.puesto, area: p.area, tipo: TIPOS_TABULADOR.find(t => t.value === p.tipo)?.label ?? p.tipo,
        sueldo_diario: PESOS.format(p.sueldo_diario), sueldo_mensual: PESOS.format(p.sueldo_mensual),
      })),
      puestos_sin_mostrar: Math.max(0, encontrados.length - MAX_TABULADOR),
      nota: "Montos tal como los da RH. Si el mismo puesto aparece en varias áreas o en ambos tipos, menciona cada uno.",
    }
  },
}

const NOMBRE_INCIDENCIA = new Map(Object.entries(CATEGORY_META).map(([nombre, meta]) => [meta.codigo, nombre.toLocaleLowerCase("es-MX")]))

/** Incidencias por código ("F": 12) de unas filas, en los días dados, con el nombre del catálogo. */
function porCodigo(filas: ReporteFila[], dias: readonly string[]) {
  const cuenta = new Map<string, number>()
  for (const fila of filas) for (const dia of dias) {
    const codigo = fila.days[dia]
    if (esIncidencia(codigo)) cuenta.set(codigo, (cuenta.get(codigo) ?? 0) + 1)
  }
  return [...cuenta].sort((a, b) => b[1] - a[1]).map(([codigo, total]) => ({ codigo, tipo: NOMBRE_INCIDENCIA.get(codigo) ?? codigo, total }))
}

const consultarAusentismo: ToolDefinition = {
  declaration: {
    name: "consultar_ausentismo",
    description:
      "Ausentismo e incidencias del Reporte diario de asistencia: % de ausentismo del mes contra la meta y contra el mes anterior, áreas con más incidencias y su % contra los umbrales de alerta y crítico, tipos de incidencia (faltas, permisos, incapacidades…) y el detalle de un día. Úsala para faltas, ausentismo, asistencia, incidencias de un mes, día o área, y qué área va peor.",
    parameters: {
      type: "OBJECT",
      properties: {
        mes: { type: "STRING", description: "Mes YYYY-MM. Si no lo dicen ni está abierto en pantalla, el último mes guardado." },
        dia: { type: "STRING", description: "Opcional: día del mes (\"15\" o YYYY-MM-DD) para ver ese día." },
        area: { type: "STRING", description: "Opcional: área o departamento para filtrar (ej. \"producción\", \"almacén\")." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_REPORT_PATH),
  execute: async (args, ctx) => {
    const { data: guardados, error } = await ctx.supabase.from("reportes_diarios").select("mes, pct_ausentismo").order("mes", { ascending: false })
    if (error) return { error: "No se pudieron leer los reportes guardados." }
    if (!guardados?.length) return { error: "Todavía no hay reportes diarios guardados." }
    const pedido = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes) ? args.mes : guardados[0].mes as string
    if (!guardados.some(r => r.mes === pedido)) {
      return { error: `No hay reporte guardado de ${formatMes(pedido)}.`, meses_guardados: guardados.map(r => formatMes(r.mes as string)) }
    }
    const [{ data: reporte }, { data: parametros }, empleados] = await Promise.all([
      ctx.supabase.from("reportes_diarios").select("data").eq("mes", pedido).maybeSingle(),
      ctx.supabase.from("parametros_reclutamiento").select("clave, valor").in("clave", ["meta_ausentismo", "area_alerta", "area_critica"]),
      leerTodas<{ numero: string | null; area: string | null }>(ctx.supabase, "employees", "numero, area"),
    ])
    agregarAccion(ctx, `Abrir Reporte de ${formatMes(pedido)}`, RECRUITMENT_REPORT_PATH)
    const valor = (clave: string) => Number(parametros?.find(p => p.clave === clave)?.valor ?? NaN)
    const meta = valor("meta_ausentismo")
    const [alerta, critica] = [valor("area_alerta"), valor("area_critica")]

    // El área es la que cada empleado tiene hoy en Plantilla, como en la pantalla.
    const areaDe = new Map(empleados.filter(e => e.numero && e.area).map(e => [e.numero!.trim(), e.area!.trim()]))
    let filas = leerReporte(Array.isArray(reporte?.data) ? reporte.data : []).filas
    const filtro = normalizar(typeof args.area === "string" ? args.area : "")
    if (filtro) filas = filas.filter(f => normalizar(`${areaDe.get(f.numero_empleado) ?? ""} ${f.departamento} ${f.area}`).includes(filtro))

    const totales = totalesDelMes(filas, pedido)
    const anterior = guardados.find(r => (r.mes as string) < pedido)
    const dias = diasDelMes(pedido)

    const grupos = new Map<string, ReporteFila[]>()
    for (const fila of filas) {
      const area = areaDe.get(fila.numero_empleado) ?? SIN_AREA
      grupos.set(area, [...(grupos.get(area) ?? []), fila])
    }
    const areas = [...grupos].map(([area, deArea]) => {
      const t = totalesDelMes(deArea, pedido)
      return {
        area, empleados: t.total_empleados, incidencias: t.total_incidencias, pct_ausentismo: t.pct_ausentismo,
        estado: Number.isNaN(critica) ? null : t.pct_ausentismo >= critica ? "crítico" : t.pct_ausentismo >= alerta ? "alerta" : "bien",
      }
    }).sort((a, b) => b.incidencias - a.incidencias)

    const diaPedido = typeof args.dia === "string" ? args.dia.slice(-2).padStart(2, "0") : null
    const delDia = diaPedido && dias.includes(diaPedido) ? {
      fecha: `${pedido}-${diaPedido}`,
      con_incidencia: filas.filter(f => esIncidencia(f.days[diaPedido])).length,
      por_tipo: porCodigo(filas, [diaPedido]),
      por_area: [...grupos].map(([area, deArea]) => ({ area, con_incidencia: deArea.filter(f => esIncidencia(f.days[diaPedido])).length }))
        .filter(a => a.con_incidencia).sort((a, b) => b.con_incidencia - a.con_incidencia).slice(0, 8),
    } : null

    return {
      mes: formatMes(pedido),
      filtro_area: filtro || null,
      empleados: totales.total_empleados,
      incidencias: totales.total_incidencias,
      pct_ausentismo: totales.pct_ausentismo,
      meta_ausentismo: Number.isNaN(meta) ? null : meta,
      mes_anterior: !filtro && anterior ? { mes: formatMes(anterior.mes as string), pct_ausentismo: Number(anterior.pct_ausentismo) } : null,
      por_tipo: porCodigo(filas, dias),
      areas_con_mas_incidencias: areas.slice(0, 8),
      umbrales_area: Number.isNaN(alerta) ? null : { alerta, critico: critica },
      dia: delDia,
      meses_guardados: guardados.slice(0, 12).map(r => formatMes(r.mes as string)),
      nota: "El % de ausentismo cuenta faltas, faltas justificadas, suspensiones, permisos e incapacidades sobre los días del mes; las áreas son las de Plantilla. Compara contra meta_ausentismo y el mes anterior; para áreas usa umbrales_area.",
    }
  },
}

const consultarAusencias: ToolDefinition = {
  declaration: {
    name: "consultar_ausencias",
    description:
      "Vacaciones y permisos: solicitudes pendientes de autorizar, quién está fuera hoy o en un rango de fechas, las próximas autorizadas y el estado de las solicitudes de la persona. Úsala para vacaciones, permisos, ausencias, quién falta o sale y qué falta por autorizar.",
    parameters: {
      type: "OBJECT",
      properties: {
        desde: { type: "STRING", description: "Opcional: inicio del rango YYYY-MM-DD para ver quién está fuera (por defecto hoy)." },
        hasta: { type: "STRING", description: "Opcional: fin del rango YYYY-MM-DD (por defecto, igual a desde)." },
        persona: { type: "STRING", description: "Opcional: nombre de quien solicitó, para filtrar." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_LEAVE_PATH),
  execute: async (args, ctx) => {
    // RLS: cada cuenta ve las suyas; solo dev (rol real) ve todas.
    const { data, error } = await ctx.supabase.from("ausencias")
      .select("solicitante_id, solicitante_nombre, tipo, inicio, fin, estado, requiere_excepcion, solicitada_en")
      .order("inicio", { ascending: true })
    if (error) return { error: "No se pudieron leer las solicitudes de vacaciones y permisos." }
    agregarAccion(ctx, "Abrir Vacaciones y permisos", RECRUITMENT_LEAVE_PATH)

    const hoy = fechaHoyIso()
    const fecha = (valor: unknown, otro: string) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : otro
    const desde = fecha(args.desde, hoy)
    const hasta = fecha(args.hasta, desde)
    const filtro = normalizar(typeof args.persona === "string" ? args.persona : "")
    const filas = (data ?? []).filter(a => !filtro || normalizar(a.solicitante_nombre).includes(filtro))
    const breve = (a: (typeof filas)[number]) => ({
      persona: a.solicitante_nombre, tipo: a.tipo === "vacaciones" ? "Vacaciones" : "Permiso", del: a.inicio, al: a.fin,
      ...(a.requiere_excepcion ? { sin_anticipacion: true } : {}),
    })

    return {
      ve_todas: ctx.role === "dev",
      por_autorizar: filas.filter(a => a.estado === "pendiente").map(breve),
      fuera_en_el_rango: { desde, hasta, personas: filas.filter(a => a.estado === "autorizada" && a.inicio <= hasta && a.fin >= desde).map(breve) },
      proximas_autorizadas: filas.filter(a => a.estado === "autorizada" && a.inicio > hasta).slice(0, 10).map(breve),
      propias: filas.filter(a => a.solicitante_id === ctx.userId).slice(-5).map(a => ({ ...breve(a), estado: a.estado })),
      nota: "Si ve_todas es false, la persona solo ve sus propias solicitudes: dilo si pregunta por otras. Solo Desarrollador autoriza o rechaza, desde Vacaciones y permisos. sin_anticipacion marca una solicitud que no respetó los días de anticipación.",
    }
  },
}

const indicadoresReclutador: ToolDefinition = {
  declaration: {
    name: "indicadores_reclutador",
    description:
      "Indicadores del reclutador de un mes: contrataciones por reclutador y por semana contra la meta mensual y semanal, cambio contra el mes anterior, quién va en meta, retención (cuántos de los que ingresaron siguen activos) y bajas con su permanencia y eficiencia. Úsala para contrataciones, metas de reclutamiento, qué reclutador va mejor o peor, retención y bajas tempranas.",
    parameters: {
      type: "OBJECT",
      properties: {
        mes: { type: "STRING", description: "Mes YYYY-MM. Si no lo dicen ni está abierto en pantalla, el mes actual." },
        reclutador: { type: "STRING", description: "Opcional: nombre o nombre corto del reclutador para ver solo el suyo." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_METRICS_PATH),
  execute: async (args, ctx) => {
    const mes = typeof args.mes === "string" && /^\d{4}-\d{2}$/.test(args.mes) ? args.mes : fechaHoyIso().slice(0, 7)
    const desde = `${mesAnterior(mes)}-01`
    const [anio, numeroMes] = mes.split("-").map(Number)
    const fin = `${mes}-${String(new Date(anio, numeroMes, 0).getDate()).padStart(2, "0")}`
    const [empleados, bajas, reclutadores, metas, parametros] = await Promise.all([
      leerTodas<Omit<Ingreso, "fecha_baja">>(ctx.supabase, "employees", "", q => q.select("numero, nombre, fecha_ingreso, reclutador_id").gte("fecha_ingreso", desde).lte("fecha_ingreso", fin)),
      leerTodas<Ingreso>(ctx.supabase, "bajas", "", q => q.select("numero, nombre, fecha_ingreso, reclutador_id, fecha_baja").gte("fecha_ingreso", desde).lte("fecha_ingreso", fin)),
      ctx.supabase.from("reclutadores").select("id, nombre, nombre_corto, en_metricas, activo"),
      ctx.supabase.from("metas_reclutamiento").select("desde, meta_mensual, meta_semanal"),
      ctx.supabase.from("parametros_reclutamiento").select("clave, valor").in("clave", ["retencion_favorable", "eficiencia_meta_dias", "eficiencia_alta", "eficiencia_media"]),
    ])
    if (reclutadores.error || metas.error) return { error: "No se pudieron leer los indicadores de Reclutamiento." }
    agregarAccion(ctx, "Abrir Indicadores", RECRUITMENT_METRICS_PATH)

    const catalogo = (reclutadores.data ?? []) as Reclutador[]
    const buscado = normalizar(typeof args.reclutador === "string" ? args.reclutador : "")
    const elegido = buscado ? catalogo.find(r => normalizar(`${r.nombre} ${r.nombre_corto}`).includes(buscado)) : undefined
    if (buscado && !elegido) return { error: `No encontré al reclutador "${args.reclutador}".`, reclutadores: catalogo.filter(r => r.en_metricas).map(r => r.nombre_corto) }

    const ind = calcularIndicadores([...empleados.map(e => ({ ...e, fecha_baja: null })), ...bajas], catalogo, (metas.data ?? []) as Meta[], mes, elegido?.id ?? null)
    const valor = (clave: string) => Number(parametros.data?.find(p => p.clave === clave)?.valor ?? NaN)
    const efic = { eficiencia_meta_dias: valor("eficiencia_meta_dias"), eficiencia_alta: valor("eficiencia_alta"), eficiencia_media: valor("eficiencia_media") }
    const conEficiencia = !Object.values(efic).some(Number.isNaN)

    return {
      mes: formatMes(mes),
      reclutador: elegido?.nombre ?? null,
      contrataciones: ind.totalIngresos,
      mes_anterior: ind.totalMesAnterior,
      promedio_semanal: ind.promedioSemanal,
      meta: ind.meta ? { mensual_por_reclutador: ind.meta.meta_mensual, semanal_por_reclutador: ind.meta.meta_semanal } : null,
      en_meta: ind.enMeta,
      por_reclutador: ind.reclutadores.map(r => ({
        nombre: r.id === SIN_RECLUTADOR ? "Sin reclutador" : r.nombre, contrataciones: r.ingresos, bajas: r.bajas,
        retencion_pct: r.retencion, dias_promedio_antes_de_baja: r.diasPromedio,
      })),
      por_semana: ind.semanas.map(s => ({ semana: s.semana, contrataciones: s.total })),
      retencion_pct: ind.retencion,
      retencion_favorable_pct: Number.isNaN(valor("retencion_favorable")) ? null : valor("retencion_favorable"),
      bajas: ind.bajas.slice(0, 15).map(b => ({
        nombre: b.nombre, reclutador: b.reclutador, dias: b.dias,
        ...(conEficiencia ? { eficiencia_pct: eficienciaDeBaja(b.dias, efic).valor } : {}),
      })),
      nota: "La meta mensual y semanal es por reclutador (la del equipo es la meta por cuántos reclutadores cuentan). Retención: % de quienes ingresaron en el mes que siguen activos; compárala con retencion_favorable_pct. Eficiencia de una baja: días que duró contra la meta de permanencia.",
    }
  },
}

/** Cuenta por clave, de mayor a menor, con su % del total. */
function ranking(valores: readonly string[], max = 8) {
  const cuenta = new Map<string, number>()
  for (const valor of valores) cuenta.set(valor, (cuenta.get(valor) ?? 0) + 1)
  return [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, max)
    .map(([nombre, total]) => ({ nombre, total, porcentaje: Math.round((total / valores.length) * 100) }))
}

const motivosBaja: ToolDefinition = {
  declaration: {
    name: "motivos_baja",
    description:
      "Bajas de personal y sus motivos: cuántas hubo en un periodo, por tipo y motivo del catálogo, por mes (tendencia), por área, departamento y puesto, y las más recientes. Úsala para rotación, bajas, renuncias, despidos, por qué se va la gente y qué áreas pierden más personal.",
    parameters: {
      type: "OBJECT",
      properties: {
        desde: { type: "STRING", description: "Opcional: inicio YYYY-MM-DD (por defecto, hace 12 meses)." },
        hasta: { type: "STRING", description: "Opcional: fin YYYY-MM-DD (por defecto, hoy)." },
        area: { type: "STRING", description: "Opcional: área, departamento o puesto para filtrar." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_DEPARTURE_REASONS_PATH),
  execute: async (args, ctx) => {
    const hoy = fechaHoyIso()
    const fecha = (valor: unknown, otro: string) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : otro
    const hasta = fecha(args.hasta, hoy)
    const desde = fecha(args.desde, `${Number(hasta.slice(0, 4)) - 1}${hasta.slice(4)}`)
    const [bajas, motivos] = await Promise.all([
      leerTodas<{ nombre: string; departamento: string | null; area: string | null; puesto: string | null; fecha_baja: string; tipo_baja: string | null; motivo_baja_id: string | null; motivo: string | null }>(
        ctx.supabase, "bajas", "", q => q.select("nombre, departamento, area, puesto, fecha_baja, tipo_baja, motivo_baja_id, motivo").gte("fecha_baja", desde).lte("fecha_baja", hasta)),
      ctx.supabase.from("motivos_baja").select("id, tipo, motivo"),
    ])
    agregarAccion(ctx, "Abrir Motivos de baja", RECRUITMENT_DEPARTURE_REASONS_PATH)
    const motivoDe = new Map((motivos.data ?? []).map(m => [m.id as string, m.motivo as string]))
    const filtro = normalizar(typeof args.area === "string" ? args.area : "")
    const filas = bajas.filter(b => !filtro || normalizar(`${b.area ?? ""} ${b.departamento ?? ""} ${b.puesto ?? ""}`).includes(filtro))
      .sort((a, b) => b.fecha_baja.localeCompare(a.fecha_baja))
    if (!filas.length) return { desde, hasta, total: 0, nota: "No hay bajas registradas en ese periodo." }

    return {
      desde, hasta, filtro: filtro || null,
      total: filas.length,
      por_tipo: ranking(filas.map(b => b.tipo_baja?.trim() || "Sin clasificar")),
      por_motivo: ranking(filas.map(b => (b.motivo_baja_id && motivoDe.get(b.motivo_baja_id)) || "Sin motivo")),
      por_mes: ranking(filas.map(b => b.fecha_baja.slice(0, 7)), 24).sort((a, b) => a.nombre.localeCompare(b.nombre)).map(m => ({ mes: formatMes(m.nombre), bajas: m.total })),
      por_area: ranking(filas.map(b => b.area?.trim() || "Sin área")),
      por_puesto: ranking(filas.map(b => b.puesto?.trim() || "Sin puesto"), 5),
      recientes: filas.slice(0, 10).map(b => ({ nombre: b.nombre, fecha: b.fecha_baja, area: b.area, tipo: b.tipo_baja, motivo: (b.motivo_baja_id && motivoDe.get(b.motivo_baja_id)) || b.motivo })),
      nota: "Las bajas se registran al eliminar a un empleado en Plantilla. Para una gráfica por mes usa por_mes. No compartas el motivo detallado de una persona en mensajes para grupos.",
    }
  },
}

const plantillaAutorizada: ToolDefinition = {
  declaration: {
    name: "plantilla_autorizada",
    description:
      "Plantilla autorizada por área y departamento: personas autorizadas, de respaldo y ocupadas hoy, y dónde falta o sobra gente, con los totales de la empresa. Úsala para cuánta gente debería haber, qué área está incompleta o excedida, o comparar plantilla real contra autorizada. Para un solo puesto usa cobertura_puesto; para la lista de vacantes, consultar_vacantes.",
    parameters: {
      type: "OBJECT",
      properties: {
        consulta: { type: "STRING", description: "Opcional: área o departamento para filtrar (ej. \"producción\")." },
      },
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_VACANCIES_PATH),
  execute: async (args, ctx) => {
    const filas = await leerPlantillaOcupada((tabla, columnas) => leerTodas(ctx.supabase, tabla, columnas))
    agregarAccion(ctx, "Abrir Vacantes", RECRUITMENT_VACANCIES_PATH)
    const palabras = normalizar(typeof args.consulta === "string" ? args.consulta : "").split(/\s+/).filter(Boolean)
    const delFiltro = filas.filter(f => palabras.every(p => normalizar(`${f.area.name} ${f.departamento}`).includes(p)))

    const porArea = new Map<string, { area: string; departamento: string; autorizados: number; respaldo: number; ocupados: number; puestos: number }>()
    for (const f of delFiltro) {
      const clave = `${f.departamento}|${f.area.id}`
      const actual = porArea.get(clave) ?? { area: f.area.name, departamento: f.departamento, autorizados: 0, respaldo: 0, ocupados: 0, puestos: 0 }
      actual.autorizados += f.autorizados
      actual.respaldo += f.respaldo
      actual.ocupados += f.ocupados
      actual.puestos++
      porArea.set(clave, actual)
    }
    // Diferencia contra autorizados + respaldo: negativo falta gente, positivo sobra.
    const areas = [...porArea.values()].map(a => ({ ...a, diferencia: a.ocupados - a.autorizados - a.respaldo }))
    const suma = (campo: "autorizados" | "respaldo" | "ocupados") => areas.reduce((total, a) => total + a[campo], 0)

    return {
      filtro: palabras.join(" ") || null,
      total: { autorizados: suma("autorizados"), respaldo: suma("respaldo"), ocupados: suma("ocupados"), diferencia: suma("ocupados") - suma("autorizados") - suma("respaldo") },
      areas_con_faltantes: areas.filter(a => a.diferencia < 0).sort((a, b) => a.diferencia - b.diferencia).slice(0, 10),
      areas_excedidas: areas.filter(a => a.diferencia > 0).sort((a, b) => b.diferencia - a.diferencia).slice(0, 10),
      areas_completas: areas.filter(a => a.diferencia === 0).length,
      nota: "diferencia = ocupados − (autorizados + respaldo): negativa es gente que falta, positiva gente de más. Los ocupados cuentan a los empleados de Plantilla con ese departamento, área y puesto base. La plantilla se edita en Catálogos › Plantilla autorizada (solo Desarrollador).",
    }
  },
}

const proponerCandidato: ToolDefinition = {
  declaration: {
    name: "proponer_candidato",
    description:
      "Propone registrar un candidato nuevo en Reclutamiento › Candidatos, en etapa Entrevista. NO lo guarda: muestra una tarjeta y el usuario pulsa Confirmar. Úsala cuando pidan \"registra / agenda / da de alta al candidato…\". Antes pide lo que falte: nombre y apellido, teléfono de 10 dígitos, puesto, fecha de entrevista, reclutador y fuente.",
    parameters: {
      type: "OBJECT",
      properties: {
        nombre: { type: "STRING", description: "Nombre y apellido." },
        telefono: { type: "STRING", description: "Teléfono de 10 dígitos." },
        puesto: { type: "STRING", description: "Puesto al que aplica (del catálogo, ej. \"Operador de máquina\")." },
        departamento: { type: "STRING", description: "Opcional: departamento, si el puesto existe en varios." },
        area: { type: "STRING", description: "Opcional: área del departamento." },
        fecha_cita: { type: "STRING", description: "Fecha de entrevista YYYY-MM-DD." },
        reclutador: { type: "STRING", description: "Nombre o nombre corto del reclutador." },
        fuente: { type: "STRING", description: "Por dónde llegó (de la lista de fuentes)." },
        email: { type: "STRING", description: "Opcional: correo." },
      },
      required: ["nombre", "telefono", "puesto", "fecha_cita"],
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_CANDIDATES_PATH),
  execute: async (args, ctx) => {
    const texto = (valor: unknown) => typeof valor === "string" ? valor.trim() : ""
    const [puestos, areas, departamentos, reclutadores, parametros, candidatos] = await Promise.all([
      leerTodas<{ name: string; department_id: string }>(ctx.supabase, "positions", "name, department_id"),
      leerTodas<{ name: string; department_id: string }>(ctx.supabase, "areas", "name, department_id"),
      leerTodas<{ id: string; name: string }>(ctx.supabase, "departments", "id, name"),
      ctx.supabase.from("reclutadores").select("id, nombre, nombre_corto, activo"),
      ctx.supabase.from("parametros_reclutamiento").select("valor").eq("clave", "fuentes").maybeSingle(),
      leerTodas<Candidato>(ctx.supabase, "candidatos", COLUMNAS_CANDIDATO),
    ])
    const deptoDe = new Map(departamentos.map(d => [d.id, d.name]))

    // Puesto del catálogo; si existe en varios departamentos, se pide cuál.
    const buscado = normalizar(texto(args.puesto))
    const enDepto = normalizar(texto(args.departamento))
    let opciones = puestos.filter(p => normalizar(p.name) === buscado)
    if (!opciones.length) opciones = puestos.filter(p => normalizar(p.name).includes(buscado))
    if (enDepto) opciones = opciones.filter(p => normalizar(deptoDe.get(p.department_id) ?? "").includes(enDepto))
    const distintos = [...new Map(opciones.map(p => [`${p.name}|${p.department_id}`, p])).values()]
    if (!distintos.length) return { error: `No encontré el puesto "${texto(args.puesto)}" en el catálogo.` }
    if (distintos.length > 1) return { error: "Ese puesto coincide con varios; pide al usuario cuál.", opciones: distintos.slice(0, 8).map(p => `${p.name} (${deptoDe.get(p.department_id)})`) }
    const puesto = distintos[0]
    const departamento = deptoDe.get(puesto.department_id) ?? ""

    const areasDepto = areas.filter(a => a.department_id === puesto.department_id)
    const enArea = normalizar(texto(args.area))
    const area = enArea ? areasDepto.find(a => normalizar(a.name).includes(enArea)) : areasDepto.length === 1 ? areasDepto[0] : undefined
    if (!area) return { error: `Falta el área de ${departamento}; pide al usuario cuál.`, opciones: areasDepto.map(a => a.name) }

    const activos = (reclutadores.data ?? []).filter(r => r.activo)
    const enReclutador = normalizar(texto(args.reclutador))
    const reclutador = enReclutador ? activos.find(r => normalizar(`${r.nombre} ${r.nombre_corto}`).includes(enReclutador)) : undefined
    if (!reclutador) return { error: "Falta el reclutador o no lo encontré; pide al usuario cuál.", opciones: activos.map(r => r.nombre_corto) }

    const fuentes = Array.isArray(parametros.data?.valor) ? (parametros.data.valor as unknown[]).filter((f): f is string => typeof f === "string") : []
    const fuente = fuentes.find(f => normalizar(f) === normalizar(texto(args.fuente))) ?? fuentes.find(f => texto(args.fuente) && normalizar(f).includes(normalizar(texto(args.fuente))))
    if (!fuente) return { error: "Falta la fuente o no está en la lista; pide al usuario cuál.", opciones: fuentes }

    const datos = {
      nombre: texto(args.nombre).replace(/\s+/g, " ").toLocaleUpperCase("es-MX"),
      telefono: texto(args.telefono).replace(/\D/g, ""),
      email: texto(args.email) || null,
      fuente, departamento, area: area.name, puesto: puesto.name,
      etapa: "entrevista" as const,
      reclutador_id: reclutador.id as string,
      fecha_aplicacion: fechaHoyIso(),
      fecha_cita: texto(args.fecha_cita),
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha_cita)) return { error: "La fecha de entrevista debe ser YYYY-MM-DD." }
    const problema = validarCandidato(datos, candidatos, fechaHoyIso())
    if (problema) return { error: problema }

    const propuestas = ctx.widgets.candidatos ?? []
    if (propuestas.length >= 3) return { error: "Ya hay 3 candidatos por confirmar en esta respuesta." }
    ctx.widgets.candidatos = [...propuestas, { id: `cand_${Date.now()}_${propuestas.length + 1}`, datos, reclutador_nombre: reclutador.nombre_corto as string }]
    return {
      propuesto: { nombre: datos.nombre, puesto: datos.puesto, area: datos.area, entrevista: datos.fecha_cita, reclutador: reclutador.nombre_corto },
      nota: "Aún no se guarda: responde en una línea que revise la tarjeta y pulse Confirmar. Nunca digas que ya quedó registrado.",
    }
  },
}

const proponerAusencia: ToolDefinition = {
  declaration: {
    name: "proponer_ausencia",
    description:
      "Propone que la persona solicite vacaciones o un permiso para sí misma. NO lo envía: muestra una tarjeta y pulsa Confirmar. Úsala cuando pidan \"pide / solicita mis vacaciones…\" o \"necesito permiso el…\". Convierte fechas como \"el viernes\" a YYYY-MM-DD.",
    parameters: {
      type: "OBJECT",
      properties: {
        tipo: { type: "STRING", description: "\"vacaciones\" o \"permiso\"." },
        inicio: { type: "STRING", description: "Primer día YYYY-MM-DD." },
        fin: { type: "STRING", description: "Último día YYYY-MM-DD (igual a inicio si es un día)." },
      },
      required: ["tipo", "inicio"],
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_LEAVE_PATH),
  execute: async (args, ctx) => {
    const tipo = args.tipo === "permiso" ? "permiso" : args.tipo === "vacaciones" ? "vacaciones" : ""
    const inicio = typeof args.inicio === "string" ? args.inicio.trim() : ""
    const fin = typeof args.fin === "string" && args.fin.trim() ? args.fin.trim() : inicio
    const hoy = fechaHoyIso()
    const problema = validarAusencia({ tipo, inicio, fin }, hoy)
    if (problema) return { error: problema }
    const { data } = await ctx.supabase.from("parametros_reclutamiento").select("valor").eq("clave", "dias_anticipacion").maybeSingle()
    const dias = Number(data?.valor ?? 0)
    const sinAnticipacion = requiereExcepcion({ tipo, inicio, fin }, hoy, Number.isFinite(dias) ? dias : 0)

    const propuestas = ctx.widgets.ausencias ?? []
    if (propuestas.length >= 3) return { error: "Ya hay 3 ausencias por confirmar en esta respuesta." }
    // El id es el de la solicitud: confirmar dos veces la misma tarjeta no crea dos.
    ctx.widgets.ausencias = [...propuestas, { id: crypto.randomUUID(), accion: "solicitar", tipo: tipo as "vacaciones" | "permiso", inicio, fin, persona: null, sin_anticipacion: sinAnticipacion }]
    return {
      propuesta: { tipo, del: inicio, al: fin },
      ...(sinAnticipacion ? { aviso: `Son vacaciones con menos de ${dias} días de anticipación: se pueden pedir, pero quedan marcadas para que Desarrollador las revise.` } : {}),
      nota: "Aún no se envía: responde en una línea que revise la tarjeta y pulse Confirmar. Si al confirmar las fechas se cruzan con otra solicitud, la tarjeta lo dirá.",
    }
  },
}

const revisarAusencia: ToolDefinition = {
  declaration: {
    name: "revisar_ausencia",
    description:
      "Solo Desarrollador: propone autorizar o rechazar una solicitud pendiente de vacaciones o permiso. NO lo hace: muestra una tarjeta y pulsa Confirmar. Úsala cuando digan \"autoriza / rechaza las vacaciones de…\".",
    parameters: {
      type: "OBJECT",
      properties: {
        persona: { type: "STRING", description: "Nombre de quien la pidió." },
        accion: { type: "STRING", description: "\"autorizar\" o \"rechazar\"." },
        inicio: { type: "STRING", description: "Opcional: primer día YYYY-MM-DD, si tiene varias pendientes." },
      },
      required: ["persona", "accion"],
    },
  },
  allowed: role => role === "dev",
  execute: async (args, ctx) => {
    const accion = args.accion === "rechazar" ? "rechazar" : args.accion === "autorizar" ? "autorizar" : null
    if (!accion) return { error: "Indica si es autorizar o rechazar." }
    const { data, error } = await ctx.supabase.from("ausencias").select("id, solicitante_nombre, tipo, inicio, fin, requiere_excepcion").eq("estado", "pendiente").order("inicio")
    if (error) return { error: "No se pudieron leer las solicitudes pendientes." }
    const buscado = normalizar(typeof args.persona === "string" ? args.persona : "")
    let pendientes = (data ?? []).filter(a => normalizar(a.solicitante_nombre).includes(buscado))
    if (typeof args.inicio === "string" && args.inicio) pendientes = pendientes.filter(a => a.inicio === args.inicio)
    if (!pendientes.length) return { error: "No encontré una solicitud pendiente de esa persona.", pendientes: (data ?? []).map(a => `${a.solicitante_nombre} (${a.inicio} a ${a.fin})`) }
    if (pendientes.length > 1) return { error: "Esa persona tiene varias pendientes; pide al usuario cuál.", opciones: pendientes.map(a => `${a.tipo} del ${a.inicio} al ${a.fin}`) }
    const ausencia = pendientes[0]

    const propuestas = ctx.widgets.ausencias ?? []
    if (propuestas.length >= 3) return { error: "Ya hay 3 ausencias por confirmar en esta respuesta." }
    ctx.widgets.ausencias = [...propuestas, {
      id: ausencia.id as string, accion, tipo: ausencia.tipo as "vacaciones" | "permiso", inicio: ausencia.inicio as string, fin: ausencia.fin as string,
      persona: ausencia.solicitante_nombre as string, sin_anticipacion: Boolean(ausencia.requiere_excepcion),
    }]
    return { propuesta: { accion, persona: ausencia.solicitante_nombre, del: ausencia.inicio, al: ausencia.fin }, nota: "Aún no se aplica: responde en una línea que revise la tarjeta y pulse Confirmar." }
  },
}

const ETAPAS_ASISTENTE = ETAPAS.filter(e => e.value !== "contratado")

const proponerEtapa: ToolDefinition = {
  declaration: {
    name: "proponer_etapa",
    description:
      "Propone mover a un candidato a otra etapa (Entrevista, Entrega de documentos, Faltan documentos, Feedback pendiente, Rechazado, No asistió). NO lo cambia: muestra una tarjeta y pulsa Confirmar. Úsala cuando digan \"Hugo ya entregó documentos\", \"no se presentó\", \"rechaza a…\". Contratar no va aquí: se hace con Contratar en su expediente.",
    parameters: {
      type: "OBJECT",
      properties: {
        candidato: { type: "STRING", description: "Nombre o teléfono del candidato." },
        etapa: { type: "STRING", description: `Etapa nueva: ${ETAPAS_ASISTENTE.map(e => e.value).join(", ")}.` },
      },
      required: ["candidato", "etapa"],
    },
  },
  allowed: role => canAccessRoute(role, RECRUITMENT_CANDIDATES_PATH),
  execute: async (args, ctx) => {
    const etapa = ETAPAS_ASISTENTE.find(e => e.value === args.etapa || normalizar(e.label) === normalizar(String(args.etapa ?? "")))
    if (!etapa) {
      return args.etapa === "contratado"
        ? { error: "Contratar se hace con Contratar en el expediente del candidato, porque lo liga a su número de empleado." }
        : { error: "Etapa no válida.", opciones: ETAPAS_ASISTENTE.map(e => e.label) }
    }
    const candidatos = await leerTodas<Candidato>(ctx.supabase, "candidatos", COLUMNAS_CANDIDATO)
    const encontrados = buscarCandidatos(candidatos, typeof args.candidato === "string" ? args.candidato : "")
    const enProceso = encontrados.filter(c => ETAPAS_ACTIVAS.has(c.etapa))
    const lista = enProceso.length ? enProceso : encontrados
    if (!lista.length) return { error: "No encontré a ese candidato." }
    if (lista.length > 1) return { error: "Hay varios candidatos con ese nombre; pide al usuario cuál.", opciones: lista.slice(0, 6).map(c => `${c.nombre} · ${c.puesto} (${etapaDe(c.etapa).label})`) }
    const candidato = lista[0]
    if (candidato.etapa === etapa.value) return { aviso: `${candidato.nombre} ya está en ${etapa.label}.` }

    const propuestas = ctx.widgets.etapas ?? []
    if (propuestas.length >= 3) return { error: "Ya hay 3 cambios de etapa por confirmar en esta respuesta." }
    ctx.widgets.etapas = [...propuestas, {
      id: `etp_${Date.now()}_${propuestas.length + 1}`, candidato_id: candidato.id, nombre: candidato.nombre, puesto: candidato.puesto,
      etapa_actual: etapaDe(candidato.etapa).label, etapa: etapa.value, etapa_label: etapa.label,
    }]
    return { propuesta: { candidato: candidato.nombre, de: etapaDe(candidato.etapa).label, a: etapa.label }, nota: "Aún no se cambia: responde en una línea que revise la tarjeta y pulse Confirmar." }
  },
}

export const herramientasReclutamiento: readonly ToolDefinition[] = [consultarVacantes, consultarTabulador, coberturaPuesto, consultarIngresosRuta, consultarCandidatos, consultarAusentismo, consultarAusencias, indicadoresReclutador, motivosBaja, plantillaAutorizada, proponerCandidato, proponerAusencia, revisarAusencia, proponerEtapa]
