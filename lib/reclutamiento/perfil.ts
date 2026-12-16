import { deISO, hoyISO } from "@/lib/fechas"

export type NivelIluo = "I" | "L" | "U" | "O"
export type AlcanceProceso = "ambos" | "analista_a" | "analista_b"
export type BloqueProceso = "normatividad" | "atraccion" | "seleccion" | "contratacion" | "seguimiento"
export type EtapaCorte = 30 | 60 | 90
export type EtapaActual = 30 | 60 | 90 | "consolidado"

export interface UsuarioPerfil {
  user_id: string
  role: string
  display_name: string | null
  email: string | null
  numero_empleado: string | null
  nombre_empleado: string | null
  puesto: string | null
  fecha_ingreso: string | null
  departamento: string | null
}

export interface IluoProceso {
  id: string
  clave: string | null
  bloque: BloqueProceso
  orden: number
  nombre: string
  descripcion: string | null
  alcance: AlcanceProceso
  meta_30: NivelIluo
  meta_60: NivelIluo
  meta_90: NivelIluo
  requiere_autorizacion_siempre: boolean
  activo: boolean
}

export interface IluoLineaRoja {
  id: string
  clave: string | null
  orden: number
  titulo: string
  detalle: string
  activo: boolean
}

export interface IluoPrueba {
  id: string
  clave: string | null
  orden: number
  nombre: string
  codigo: string
  enfoque: string
  aplica_operativos: boolean
  aplica_administrativos: boolean
  activo: boolean
}

export interface IluoReglaOperativa {
  id: string
  clave: string | null
  orden: number
  titulo: string
  valor: string
  activo: boolean
}

export interface IluoEvaluacion {
  user_id: string
  proceso_id: string
  nivel: NivelIluo | null
  comentario: string | null
  evaluado_en: string | null
  evaluado_por: string | null
  solicitud_revision: boolean
  solicitud_nota: string | null
  solicitud_en: string | null
}

export interface IluoCorte {
  user_id: string
  etapa: EtapaCorte
  completado: boolean
  fecha_revision: string | null
  porcentaje_avance: number | null
  acuerdos: string | null
  actualizado_en: string
}

export interface IluoPregunta {
  id: string
  clave: string | null
  bloque: BloqueProceso
  etapa: EtapaCorte
  orden: number
  pregunta: string
  opciones: string[]
  respuesta_correcta: number
  explicacion: string | null
  activo: boolean
}

export interface IluoRespuesta {
  user_id: string
  pregunta_id: string
  opcion_elegida: number
  es_correcta: boolean
  respondida_en: string
}

export const NIVELES_ILUO: readonly NivelIluo[] = ["I", "L", "U", "O"]

export const RANGO_NIVEL: Record<NivelIluo, number> = {
  I: 1,
  L: 2,
  U: 3,
  O: 4,
}

export const INFO_NIVEL: Record<NivelIluo, {
  nombre: string
  resumen: string
  permiso: string
  badgeVariant: "outline" | "warning" | "success" | "info"
}> = {
  I: {
    nombre: "Inducción",
    resumen: "Conoce el procedimiento y observa. Aún no ejecuta de forma independiente.",
    permiso: "No ejecuta solo",
    badgeVariant: "outline",
  },
  L: {
    nombre: "Con autorización",
    resumen: "Ejecuta el proceso, pero requiere visto bueno del Coordinador antes de avanzar o enviar.",
    permiso: "Con autorización",
    badgeVariant: "warning",
  },
  U: {
    nombre: "Autónomo",
    resumen: "Ejecuta de principio a fin sin pedir autorización, respetando tiempos compromiso y líneas rojas.",
    permiso: "Sin autorización",
    badgeVariant: "success",
  },
  O: {
    nombre: "Puede entrenar",
    resumen: "Domina el proceso, resuelve casos atípicos y puede capacitar al equipo.",
    permiso: "Autónomo y entrena",
    badgeVariant: "info",
  },
}

export const BLOQUES_ORDEN: readonly BloqueProceso[] = [
  "normatividad",
  "atraccion",
  "seleccion",
  "contratacion",
  "seguimiento",
]

export const ETIQUETA_BLOQUE: Record<BloqueProceso, string> = {
  normatividad: "Normatividad, SGI y ritmo del área",
  atraccion: "Atracción y fuentes",
  seleccion: "Evaluación y selección",
  contratacion: "Contratación, altas e integración",
  seguimiento: "Post-contratación, control y motivacional",
}

export const ETIQUETA_ALCANCE: Record<AlcanceProceso, string> = {
  ambos: "Analista A y B",
  analista_a: "Solo Analista A",
  analista_b: "Solo Analista B",
}

export const ETAPAS_CORTE: readonly EtapaCorte[] = [30, 60, 90]

export const ETIQUETA_ETAPA: Record<EtapaCorte, string> = {
  30: "Días 1 a 30",
  60: "Días 31 a 60",
  90: "Días 61 a 90",
}

export function nombreUsuarioPerfil(usuario: UsuarioPerfil): string {
  return usuario.nombre_empleado?.trim() || usuario.display_name?.trim() || usuario.email || "Usuario"
}

// Detecta si el puesto real en Plantilla corresponde a Analista A o B para filtrar procesos exclusivos.
export function alcanceDePuesto(puesto: string | null): AlcanceProceso {
  if (!puesto) return "ambos"
  const limpio = puesto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
  if (/\bB$/.test(limpio)) return "analista_b"
  if (/\bA$/.test(limpio)) return "analista_a"
  return "ambos"
}

export function procesosParaPuesto(procesos: readonly IluoProceso[], puesto: string | null): IluoProceso[] {
  const alcance = alcanceDePuesto(puesto)
  if (alcance === "ambos") return procesos.filter(p => p.activo)
  return procesos.filter(p => p.activo && (p.alcance === "ambos" || p.alcance === alcance))
}

export function diasDesdeIngreso(fechaIngreso: string | null, hoy: string = hoyISO()): number | null {
  if (!fechaIngreso) return null
  const ms = deISO(hoy).getTime() - deISO(fechaIngreso).getTime()
  return Math.max(0, Math.floor(ms / 86_400_000))
}

export function etapaActualDe(fechaIngreso: string | null, hoy: string = hoyISO()): EtapaActual {
  const dias = diasDesdeIngreso(fechaIngreso, hoy)
  if (dias === null) return 90
  if (dias <= 30) return 30
  if (dias <= 60) return 60
  if (dias <= 90) return 90
  return "consolidado"
}

export function etiquetaEtapaActual(etapa: EtapaActual, dias: number | null): string {
  if (dias === null) return "Sin fecha de ingreso"
  // Pasados los 90 días el conteo ya no dice nada.
  if (etapa === "consolidado") return "Consolidado"
  return `${ETIQUETA_ETAPA[etapa]} (día ${dias})`
}

// En consolidado se toma meta_90 como estándar operativo vigente.
export function metaParaEtapa(proceso: IluoProceso, etapa: EtapaActual): NivelIluo {
  if (etapa === 30) return proceso.meta_30
  if (etapa === 60) return proceso.meta_60
  return proceso.meta_90
}

export function cumpleMeta(nivel: NivelIluo | null | undefined, meta: NivelIluo): boolean {
  if (!nivel) return false
  return RANGO_NIVEL[nivel] >= RANGO_NIVEL[meta]
}

export type PermisoEfectivo = "sin_iniciar" | "observa" | "con_autorizacion" | "sin_autorizacion" | "entrena"

export function permisoDeProceso(
  proceso: IluoProceso,
  nivel: NivelIluo | null | undefined,
): { tipo: PermisoEfectivo; etiqueta: string; variant: "outline" | "warning" | "success" | "info" } {
  if (!nivel) {
    return { tipo: "sin_iniciar", etiqueta: "Sin evaluar", variant: "outline" }
  }
  if (proceso.requiere_autorizacion_siempre && (nivel === "U" || nivel === "O")) {
    return { tipo: "con_autorizacion", etiqueta: "Siempre con autorización", variant: "warning" }
  }
  if (nivel === "I") {
    return { tipo: "observa", etiqueta: INFO_NIVEL.I.permiso, variant: "outline" }
  }
  if (nivel === "L") {
    return { tipo: "con_autorizacion", etiqueta: INFO_NIVEL.L.permiso, variant: "warning" }
  }
  if (nivel === "O") {
    return { tipo: "entrena", etiqueta: INFO_NIVEL.O.permiso, variant: "info" }
  }
  return { tipo: "sin_autorizacion", etiqueta: INFO_NIVEL.U.permiso, variant: "success" }
}

export interface ResumenPerfil {
  total: number
  cumplidos: number
  porcentaje: number
  sinAutorizacion: number
  conAutorizacion: number
  enInduccionOSinEvaluar: number
  solicitudesPendientes: number
  etapa: EtapaActual
  dias: number | null
}

export function calcularResumenPerfil(
  procesos: readonly IluoProceso[],
  evaluaciones: ReadonlyMap<string, IluoEvaluacion>,
  fechaIngreso: string | null,
  hoy: string = hoyISO(),
): ResumenPerfil {
  const etapa = etapaActualDe(fechaIngreso, hoy)
  const dias = diasDesdeIngreso(fechaIngreso, hoy)
  const total = procesos.length
  let cumplidos = 0
  let sinAutorizacion = 0
  let conAutorizacion = 0
  let enInduccionOSinEvaluar = 0
  let solicitudesPendientes = 0

  for (const proceso of procesos) {
    const ev = evaluaciones.get(proceso.id)
    const nivel = ev?.nivel ?? null
    const meta = metaParaEtapa(proceso, etapa)
    if (cumpleMeta(nivel, meta)) cumplidos += 1
    if (ev?.solicitud_revision) solicitudesPendientes += 1

    const permiso = permisoDeProceso(proceso, nivel)
    if (permiso.tipo === "sin_autorizacion" || permiso.tipo === "entrena") sinAutorizacion += 1
    else if (permiso.tipo === "con_autorizacion") conAutorizacion += 1
    else enInduccionOSinEvaluar += 1
  }

  return {
    total,
    cumplidos,
    porcentaje: total > 0 ? Math.round((cumplidos / total) * 100) : 0,
    sinAutorizacion,
    conAutorizacion,
    enInduccionOSinEvaluar,
    solicitudesPendientes,
    etapa,
    dias,
  }
}

export function calcularAvanceEtapa(
  procesos: readonly IluoProceso[],
  evaluaciones: ReadonlyMap<string, IluoEvaluacion>,
  etapa: EtapaCorte,
): { total: number; cumplidos: number; porcentaje: number } {
  const total = procesos.length
  let cumplidos = 0
  for (const proceso of procesos) {
    const nivel = evaluaciones.get(proceso.id)?.nivel ?? null
    if (cumpleMeta(nivel, metaParaEtapa(proceso, etapa))) cumplidos += 1
  }
  return {
    total,
    cumplidos,
    porcentaje: total > 0 ? Math.round((cumplidos / total) * 100) : 0,
  }
}

export function calcularResumenExamen(
  preguntas: readonly IluoPregunta[],
  respuestas: ReadonlyMap<string, IluoRespuesta>,
): { total: number; respondidas: number; correctas: number; porcentaje: number } {
  const total = preguntas.length
  let respondidas = 0
  let correctas = 0
  for (const q of preguntas) {
    const r = respuestas.get(q.id)
    if (!r) continue
    respondidas += 1
    if (r.es_correcta) correctas += 1
  }
  return {
    total,
    respondidas,
    correctas,
    porcentaje: total > 0 ? Math.round((correctas / total) * 100) : 0,
  }
}
