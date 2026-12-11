/**
 * Reporte diario de asistencia (Reclutamiento), traído de rys. Sin React ni Supabase:
 * validación del JSON pegado, totales del mes, resumen por día y comparativa.
 */

import type { ReglaFestivo } from "@/lib/reclutamiento/parametros"
import { CATEGORY_META } from "@/lib/constants/incidencias"
import type { IncidenciaCategory } from "@/lib/hooks/useIncidencias"

export interface ReporteFila {
  mes: string
  numero_empleado: string
  nombre: string
  departamento: string
  area: string
  puesto?: string
  turno?: string
  /** Código del día por "01"…"31". */
  days: Record<string, string>
}

export interface ReporteResumen {
  id: string
  mes: string
  total_empleados: number
  total_incidencias: number
  tasa_asistencia: number
  dias_disponibles: number
  total_ausentismo: number
  pct_ausentismo: number
  created_at: string
}

export type ReporteTotales = Omit<ReporteResumen, "id" | "created_at">


const SIN_INCIDENCIA = new Set(["-", "X", "A", "D", "DF", "B"])
/** Ausencias que cuentan para el % diario del calendario. */
const AUSENCIA_DEL_DIA = new Set(["F", "P", "I"])
/** Ausencias que cuentan para el ausentismo del mes. */
const AUSENTISMO_MES = new Set(["F", "FJ", "S", "P", "I"])

export const esIncidencia = (codigo: string | undefined) => !!codigo && !SIN_INCIDENCIA.has(codigo)

export type TonoAusentismo = "success" | "warning" | "destructive"
/** Ausentismo contra la meta (parametros_reclutamiento.meta_ausentismo): arriba alerta, arriba del doble crítico. */
export function tonoAusentismo(pct: number, meta: number): TonoAusentismo {
  if (pct > meta * 2) return "destructive"
  if (pct > meta) return "warning"
  return "success"
}

/** Tono del % de incidencias de un área en un día (area_alerta y area_critica). */
export function tonoArea(pct: number, umbrales: { area_alerta: number; area_critica: number }): TonoAusentismo {
  if (pct > umbrales.area_critica) return "destructive"
  if (pct > umbrales.area_alerta) return "warning"
  return "success"
}

const redondear = (valor: number) => Math.round(valor * 100) / 100

export function diasDelMes(mes: string): string[] {
  const [anio, numero] = mes.split("-").map(Number)
  const total = new Date(anio, numero, 0).getDate()
  return Array.from({ length: total }, (_, index) => String(index + 1).padStart(2, "0"))
}

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
export function formatMes(mes: string) {
  const [anio, numero] = mes.split("-")
  return `${MESES[Number(numero) - 1] ?? numero} ${anio}`
}


/** Festivos del año por "MM-DD", con las reglas de parametros_reclutamiento.festivos (mes 1-12). */
export function festivosDelAnio(anio: number, reglas: readonly ReglaFestivo[]): Record<string, string> {
  const festivos: Record<string, string> = {}
  for (const regla of reglas) {
    let dia: number
    if ("dia" in regla) dia = regla.dia
    else {
      const primero = new Date(anio, regla.mes - 1, 1).getDay()
      dia = 1 + ((regla.dia_semana - primero + 7) % 7) + (regla.ocurrencia - 1) * 7
    }
    festivos[`${String(regla.mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`] = regla.label
  }
  return festivos
}

const texto = (valor: unknown) => (typeof valor === "string" ? valor.trim() : "")

/**
 * Valida el JSON del reporte (lista de filas). Acepta los días planos ("01": "A") o en `days`.
 * Las filas del mismo empleado, área y turno se combinan; con `rechazarDuplicados` se reportan.
 */
export function leerReporte(lista: unknown[], { rechazarDuplicados = false } = {}): { filas: ReporteFila[]; errores: string[] } {
  const filas: ReporteFila[] = []
  const errores: string[] = []
  const vistas = new Map<string, { fila: ReporteFila; indice: number }>()

  lista.forEach((item, index) => {
    const numeroFila = index + 1
    if (typeof item !== "object" || item === null) {
      errores.push(`Fila ${numeroFila}: no es un registro válido`)
      return
    }
    // Excel suele exportar llaves con espacios ("mes ", "área ").
    const fila: Record<string, unknown> = {}
    for (const [llave, valor] of Object.entries(item)) fila[llave.trim()] = valor

    const mes = texto(fila.mes)
    const numero_empleado = texto(fila.numero_empleado)
    if (mes.toLowerCase() === "mes" && numero_empleado.toLowerCase() === "numero_empleado") return

    const nombre = texto(fila.nombre)
    const departamento = texto(fila.departamento)
    const area = texto(fila.area ?? fila["área"])
    const faltante = !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? "mes inválido, usa AAAA-MM"
      : !numero_empleado ? "falta numero_empleado"
      : !nombre ? "falta nombre"
      : !departamento ? "falta departamento"
      : !area ? "falta área"
      : null
    if (faltante) {
      errores.push(`Fila ${numeroFila}: ${faltante}`)
      return
    }

    const origen = typeof fila.days === "object" && fila.days !== null && !Array.isArray(fila.days)
      ? fila.days as Record<string, unknown>
      : fila
    const days: Record<string, string> = {}
    for (const [dia, valor] of Object.entries(origen)) if (/^\d{2}$/.test(dia)) days[dia] = texto(valor)

    const turno = texto(fila.turno)
    const clave = `${numero_empleado}||${area}||${turno}`
    const previa = vistas.get(clave)
    if (previa) {
      if (rechazarDuplicados) {
        errores.push(`Fila ${numeroFila}: registro duplicado de la fila ${previa.indice + 1}`)
        for (const [dia, valor] of Object.entries(days)) {
          const anterior = previa.fila.days[dia]
          if (valor && anterior && valor !== anterior) errores.push(`Fila ${numeroFila}: el día ${dia} no coincide con la fila ${previa.indice + 1}`)
        }
      }
      for (const [dia, valor] of Object.entries(days)) if (valor && !previa.fila.days[dia]) previa.fila.days[dia] = valor
      return
    }

    const nueva: ReporteFila = { mes, numero_empleado, nombre, departamento, area, puesto: texto(fila.puesto), turno, days }
    vistas.set(clave, { fila: nueva, indice: index })
    filas.push(nueva)
  })

  return { filas, errores }
}

/** Totales que se guardan con el mes (los mismos cálculos de rys, sobre todas las filas del mes). */
export function totalesDelMes(filas: ReporteFila[], mes: string): ReporteTotales {
  const dias = diasDelMes(mes)
  let incidencias = 0
  let asistencias = 0
  let registrados = 0
  let ausentismo = 0
  for (const fila of filas) {
    for (const dia of dias) {
      const codigo = fila.days[dia]
      if (AUSENTISMO_MES.has(codigo)) ausentismo++
      if (!codigo || codigo === "-" || codigo === "X") continue
      registrados++
      if (codigo === "A") asistencias++
      else if (esIncidencia(codigo)) incidencias++
    }
  }
  const disponibles = filas.length * dias.length
  return {
    mes,
    total_empleados: filas.length,
    total_incidencias: incidencias,
    tasa_asistencia: registrados ? redondear((asistencias / registrados) * 100) : 0,
    dias_disponibles: disponibles,
    total_ausentismo: ausentismo,
    pct_ausentismo: disponibles ? redondear((ausentismo / disponibles) * 100) : 0,
  }
}

export interface DiaDelReporte {
  dia: string
  incidencias: number
  /** % de ausencias (F, P, I) del día; undefined si el día no tiene registros. */
  pctAusentismo?: number
}

export function resumenPorDia(filas: ReporteFila[], mes: string): DiaDelReporte[] {
  return diasDelMes(mes).map(dia => {
    const conRegistro = filas.some(fila => fila.days[dia])
    const incidencias = filas.filter(fila => esIncidencia(fila.days[dia])).length
    const ausentes = filas.filter(fila => AUSENCIA_DEL_DIA.has(fila.days[dia])).length
    return { dia, incidencias, pctAusentismo: conRegistro && filas.length ? redondear((ausentes / filas.length) * 100) : undefined }
  })
}

/**
 * Día y área con más incidencias del mes. El área es la que cada empleado tiene en Plantilla de cp
 * (clave "DEPARTAMENTO|ÁREA" de areaPorEmpleado); sin ella, "Sin área en Plantilla".
 */
export function picosDelMes(filas: ReporteFila[], mes: string, areaPorEmpleado: Map<string, string>) {
  const porDia = new Map<string, number>()
  const porArea = new Map<string, number>()
  for (const fila of filas) {
    for (const dia of diasDelMes(mes)) {
      if (!esIncidencia(fila.days[dia])) continue
      porDia.set(dia, (porDia.get(dia) ?? 0) + 1)
      const area = areaPorEmpleado.get(fila.numero_empleado) ?? SIN_AREA
      porArea.set(area, (porArea.get(area) ?? 0) + 1)
    }
  }
  const mayor = (mapa: Map<string, number>) => [...mapa].sort((a, b) => b[1] - a[1])[0]
  const [dia, incidenciasDia] = mayor(porDia) ?? ["", 0]
  const [clave, incidenciasArea] = mayor(porArea) ?? ["", 0]
  // La clave lleva el departamento antes de "|"; se muestra solo el área.
  return { dia, incidenciasDia, area: clave.split("|").at(-1) ?? "", incidenciasArea }
}

export interface AreaDelDia {
  /** Nombre del área en cp (el de la plantilla autorizada). */
  area: string
  departamento: string | null
  autorizados: number
  respaldo: number
  activos: number
  /** Empleados con incidencia ese día, uno por número de empleado. */
  conIncidencia: (ReporteFila & { codigo: string })[]
}

/** Plantilla autorizada por área de cp y el área que tiene hoy cada empleado en Plantilla. */
export interface PlantillaDelReporte {
  areas: { clave: string; area: string; departamento: string; autorizados: number; respaldo: number }[]
  /** Número de empleado → clave del área (departamento|área). */
  areaPorEmpleado: Map<string, string>
}

export const SIN_AREA = "Sin área en Plantilla"

/** Áreas (o departamentos) que no van en el reporte del día; se comparan sin acentos ni mayúsculas. */
const AREAS_OCULTAS = new Set([
  "sistemas", "sgi", "residentes de calidad", "recursos humanos", "proyectos", "gerencia de planta", "logistica",
])
const normalizar = (texto: string | null) => (texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase()
const estaOculta = (area: AreaDelDia) => AREAS_OCULTAS.has(normalizar(area.area)) || AREAS_OCULTAS.has(normalizar(area.departamento))

/**
 * Áreas del día con los nombres de cp: cada fila del reporte va al área que su empleado tiene en
 * Plantilla (por número). Aparecen todas las áreas con plantilla autorizada, aunque no tengan
 * activos, salvo AREAS_OCULTAS; quien no está en Plantilla no se muestra.
 */
export function areasDelDia(filas: ReporteFila[], dia: string, plantilla: PlantillaDelReporte): AreaDelDia[] {
  const porArea = new Map<string, AreaDelDia>(plantilla.areas.map(a => [a.clave, {
    area: a.area, departamento: a.departamento, autorizados: a.autorizados, respaldo: a.respaldo, activos: 0, conIncidencia: [],
  }]))
  for (const fila of filas) {
    const clave = plantilla.areaPorEmpleado.get(fila.numero_empleado) ?? SIN_AREA
    if (!porArea.has(clave)) {
      const [departamento, area] = clave === SIN_AREA ? [null, SIN_AREA] : clave.split("|")
      porArea.set(clave, { area, departamento, autorizados: 0, respaldo: 0, activos: 0, conIncidencia: [] })
    }
    const area = porArea.get(clave)!
    area.activos++
    const codigo = fila.days[dia]
    if (esIncidencia(codigo) && !area.conIncidencia.some(otra => otra.numero_empleado === fila.numero_empleado)) {
      area.conIncidencia.push({ ...fila, codigo })
    }
  }
  return [...porArea.values()]
    .filter(area => area.area !== SIN_AREA && !estaOculta(area))
    // Por departamento y luego por área: la vista del día las agrupa por departamento.
    .sort((a, b) => (a.departamento ?? "").localeCompare(b.departamento ?? "", "es", { sensitivity: "base" })
      || a.area.localeCompare(b.area, "es", { sensitivity: "base" }))
}

export interface Trimestre {
  anio: number
  trimestre: number
  pctAusentismo: number
}

/** Ausentismo por trimestre (más reciente primero), ponderado por días disponibles. */
export function trimestres(resumenes: ReporteResumen[]): Trimestre[] {
  const grupos = new Map<string, { anio: number; trimestre: number; ausentismo: number; disponibles: number }>()
  for (const resumen of resumenes) {
    const [anio, mes] = resumen.mes.split("-").map(Number)
    const trimestre = Math.ceil(mes / 3)
    const clave = `${anio}-${trimestre}`
    const grupo = grupos.get(clave) ?? { anio, trimestre, ausentismo: 0, disponibles: 0 }
    grupo.ausentismo += resumen.total_ausentismo
    grupo.disponibles += resumen.dias_disponibles
    grupos.set(clave, grupo)
  }
  return [...grupos.values()]
    .sort((a, b) => b.anio - a.anio || b.trimestre - a.trimestre)
    .map(({ anio, trimestre, ausentismo, disponibles }) => ({
      anio, trimestre, pctAusentismo: disponibles ? redondear((ausentismo / disponibles) * 100) : 0,
    }))
}

/**
 * Totales del mes por empleado y categoría de Incidencias (lib/constants/incidencias, por su
 * código), para llenar la tabla incidencias al guardar el reporte. Solo códigos del catálogo.
 */
export function incidenciasDelMes(filas: ReporteFila[]): Map<string, Map<IncidenciaCategory, number>> {
  const porCodigo = new Map(Object.entries(CATEGORY_META).map(([categoria, meta]) => [meta.codigo, categoria as IncidenciaCategory]))
  const porEmpleado = new Map<string, Map<IncidenciaCategory, number>>()
  for (const fila of filas) {
    const totales = porEmpleado.get(fila.numero_empleado) ?? new Map<IncidenciaCategory, number>()
    for (const codigo of Object.values(fila.days)) {
      const categoria = porCodigo.get(codigo)
      if (categoria) totales.set(categoria, (totales.get(categoria) ?? 0) + 1)
    }
    porEmpleado.set(fila.numero_empleado, totales)
  }
  return porEmpleado
}
