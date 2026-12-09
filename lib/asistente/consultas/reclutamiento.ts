import "server-only"

import { canAccessRoute } from "@/lib/constants/roles"
import { leerPlantillaOcupada, llave, sinNivel } from "@/lib/catalogos/plantilla-autorizada"
import { calcularVacantes, coberturaDe, reporteVacantes } from "@/lib/reclutamiento/vacantes"
import { COLUMNAS_TABULADOR, coincide, PESOS, TIPOS_TABULADOR, type PuestoTabulador } from "@/lib/reclutamiento/tabulador"
import { COLUMNAS_INGRESO, reporteAsignacionRuta, turnoIngreso, usaTransporte, type EmpleadoIngreso } from "@/lib/reclutamiento/ingresos"
import { inicioSemana, sumarDias } from "@/lib/fechas"
import {
  buscarCandidatos, COLUMNAS_CANDIDATO, enGrupo, ETAPAS_ACTIVAS, etapaDe, resumenCandidatos, resumenPorReclutador, semanasPauta,
  type Candidato,
} from "@/lib/reclutamiento/candidatos"
import { RECRUITMENT_CANDIDATES_PATH, RECRUITMENT_METRICS_PATH, RECRUITMENT_PAY_SCALE_PATH, RECRUITMENT_TRANSPORT_PATH, RECRUITMENT_VACANCIES_PATH } from "@/lib/workspace-paths"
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

export const herramientasReclutamiento: readonly ToolDefinition[] = [consultarVacantes, consultarTabulador, coberturaPuesto, consultarIngresosRuta, consultarCandidatos]
