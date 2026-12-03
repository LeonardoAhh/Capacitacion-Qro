import { getTipoDesempenoByPuesto, mesesDePeriodo } from "@/lib/catalogo"
import type { CatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import { anioDePeriodo, resolverObjetivosPorNombre, type CatalogoObjetivos } from "@/lib/desempeno/objetivos-base"
import { objetivosDePuesto } from "@/lib/desempeno/objetivos-catalogo"
import {
  DEFAULT_COMPETENCIAS_POR_TIPO,
  DEFAULT_CUMPLIMIENTO,
  DEFAULT_CUMPLIMIENTO_POR_TIPO,
  DEFAULT_OBJETIVOS_POR_TIPO,
  CumplimientoOperativoIndex,
  type Competencia,
  type CumplimientoItem,
  type DesempenoData,
} from "@/lib/types/desempeno"

export interface EmpleadoParaEvaluacion {
  numero: string
  nombre: string
  puesto: string
}

export interface IncidenciaParaEvaluacion {
  categoria: string | null
  valor: number | null
  notas: string | null
  mes: string | null
}

const ESCALA_GRADUADA: Record<number, number> = { 0: 100, 1: 66, 2: 33 }
const aplicarEscala = (count: number): number => ESCALA_GRADUADA[count] ?? 0
const MAX_PERMISOS_POR_MES = 2

export function calcularAsistenciaPorcentaje(incidencias: IncidenciaParaEvaluacion[], periodo: string): number {
  const meses = mesesDePeriodo(periodo)
  const faltasDeMes = (mes: string) => incidencias
    .filter((item) => item.mes === mes && item.categoria === "FALTA INJUSTIFICADA")
    .reduce((total, item) => total + (item.valor ?? 0), 0)

  if (meses.length) {
    const mesesConDatos = meses.filter((mes) => incidencias.some((item) => item.mes === mes))
    if (!mesesConDatos.length) return 100
    return Math.round(mesesConDatos.reduce((total, mes) => total + aplicarEscala(faltasDeMes(mes)), 0) / mesesConDatos.length)
  }

  return aplicarEscala(incidencias
    .filter((item) => item.categoria === "FALTA INJUSTIFICADA")
    .reduce((total, item) => total + (item.valor ?? 0), 0))
}

export function calcularPermisosPorcentaje(incidencias: IncidenciaParaEvaluacion[], periodo: string): number {
  const meses = mesesDePeriodo(periodo)
  if (meses.length === 0) {
    throw new Error(`No se puede determinar el rango de fechas del periodo "${periodo}".`)
  }

  return meses.every((mes) => incidencias
    .filter((item) => item.mes === mes && item.categoria === "PERMISO")
    .reduce((total, item) => total + (item.valor ?? 0), 0) <= MAX_PERMISOS_POR_MES)
    ? 100 : 0
}

export function crearBorradorEvaluacion(
  empleado: EmpleadoParaEvaluacion,
  periodo: string,
  incidencias: IncidenciaParaEvaluacion[],
  hitoNuevoIngreso: 1 | 2 | 3 | null | undefined,
  /** Catálogo leído de la base (cargarCatalogoOrganizacional): da el tipo de evaluación del puesto. */
  catalogo: CatalogoOrganizacional,
  /** Catálogo de objetivos leído de Supabase (cargarCatalogoObjetivos); sin él cae al respaldo estático. */
  catalogoObjetivos?: CatalogoObjetivos | null,
): DesempenoData {
  const tipo = getTipoDesempenoByPuesto(empleado.puesto, catalogo)
  const cumplimiento: CumplimientoItem[] = (DEFAULT_CUMPLIMIENTO_POR_TIPO[tipo] ?? DEFAULT_CUMPLIMIENTO).map((item) => ({ ...item }))
  if (tipo !== "jefe") {
    const asistencia = cumplimiento[CumplimientoOperativoIndex.Asistencia]
    const permisos = cumplimiento[CumplimientoOperativoIndex.Permisos]
    if (asistencia) asistencia.porcentaje = String(calcularAsistenciaPorcentaje(incidencias, periodo))
    if (permisos) {
      permisos.porcentaje = String(calcularPermisosPorcentaje(incidencias, periodo))
      permisos.no_aplica = false
    }
  }
  const competencias: Competencia[] = (DEFAULT_COMPETENCIAS_POR_TIPO[tipo] ?? DEFAULT_COMPETENCIAS_POR_TIPO.operativo).map((item) => ({ ...item }))

  const anio = anioDePeriodo(periodo)
  const resueltos = catalogoObjetivos ? resolverObjetivosPorNombre(catalogoObjetivos, empleado.puesto, anio) : null
  const objetivosBase = resueltos && resueltos.objetivos.length > 0
    ? resueltos.objetivos
    : catalogoObjetivos && catalogoObjetivos.anios.length > 0
      ? DEFAULT_OBJETIVOS_POR_TIPO[tipo]
      : (objetivosDePuesto(empleado.puesto) ?? DEFAULT_OBJETIVOS_POR_TIPO[tipo])

  return {
    numero_empleado: empleado.numero,
    nombre: empleado.nombre,
    puesto: empleado.puesto,
    evaluador_nombre: "",
    evaluador_puesto: "",
    tipo,
    periodo,
    hito_nuevo_ingreso: hitoNuevoIngreso ?? null,
    objetivos: objetivosBase.map((item) => ({ ...item })),
    cumplimiento_responsabilidades: cumplimiento,
    competencias,
    compromisos: "",
    fecha_revision: "",
    observaciones: "",
    calificacion_final: 0,
    incidencias: incidencias.map((item) => ({
      categoria: item.categoria ?? "",
      valor: item.valor,
      notas: item.notas,
      mes: item.mes,
    })),
  }
}
