/**
 * Candidatos (Reclutamiento), como /candidates de rys: etapas, validación de la captura, búsqueda
 * y el resumen de candidatos activos para WhatsApp. Sin React ni Supabase.
 */
import { deISO, semanaIso, inicioSemana, sumarDias } from "@/lib/fechas"
import { nombrePropio } from "@/lib/texto/nombre-propio"

export const ETAPAS = [
  { value: "entrevista", label: "Entrevista", variant: "info" },
  { value: "entrega_documentos", label: "Entrega de documentos", variant: "info" },
  { value: "faltan_documentos", label: "Faltan documentos", variant: "warning" },
  { value: "feedback_pendiente", label: "Feedback pendiente", variant: "warning" },
  { value: "contratado", label: "Contratado", variant: "success" },
  { value: "rechazado", label: "Rechazado", variant: "destructive" },
  { value: "no_asistio", label: "No asistió", variant: "secondary" },
] as const

/** 'baja' solo llega de rys (contratados que ya salieron); no se elige en cp. */
export type Etapa = (typeof ETAPAS)[number]["value"] | "baja"

export const etapaDe = (etapa: Etapa) =>
  ETAPAS.find(e => e.value === etapa) ?? { value: etapa, label: "Baja", variant: "outline" as const }

/** En proceso: citados que aún no se contratan ni se descartan. */
export const ETAPAS_ACTIVAS: ReadonlySet<Etapa> = new Set<Etapa>(["entrevista", "entrega_documentos", "faltan_documentos", "feedback_pendiente"])

export const FUENTES = ["LinkedIn", "Indeed", "OCC", "Computrabajo", "Referido", "Facebook", "Pauta", "Volanteo", "Lona"] as const
export const FUENTE_PAUTA = "Pauta"

export interface Candidato {
  id: string
  nombre: string
  telefono: string | null
  email: string | null
  fuente: string | null
  departamento: string | null
  area: string | null
  puesto: string
  etapa: Etapa
  reclutador_id: string | null
  /** AAAA-MM-DD: cuándo se le contactó. */
  fecha_aplicacion: string
  /** AAAA-MM-DD: cita de entrevista. */
  fecha_cita: string | null
  fecha_contratacion: string | null
  numero_empleado: string | null
}

export const COLUMNAS_CANDIDATO =
  "id, nombre, telefono, email, fuente, departamento, area, puesto, etapa, reclutador_id, fecha_aplicacion, fecha_cita, fecha_contratacion, numero_empleado"

/** Lo que se captura; la contratación se registra aparte al vincular con el empleado. */
export type DatosCandidato = Omit<Candidato, "id" | "fecha_contratacion" | "numero_empleado">

export type Grupo = "activos" | "contratados" | "todos"

export function enGrupo(candidato: Candidato, grupo: Grupo): boolean {
  if (grupo === "activos") return ETAPAS_ACTIVAS.has(candidato.etapa)
  if (grupo === "contratados") return candidato.etapa === "contratado"
  return true
}

const soloDigitos = (texto: string | null | undefined) => (texto ?? "").replace(/\D/g, "")

/** "4421234567" → "442 123 4567". */
export const formatoTelefono = (texto: string | null) => {
  const d = soloDigitos(texto)
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : texto ?? ""
}

/** Primer error de la captura, con los mismos criterios que rys, o null si está completa. */
export function validarCandidato(datos: DatosCandidato, otros: readonly Candidato[], hoy: string, id?: string): string | null {
  const nombre = datos.nombre.trim()
  if (!nombre) return "El nombre completo es obligatorio."
  if (!/^[a-zA-ZáéíóúÁÉÍÓÚüÜñÑ\s]+$/.test(nombre) || nombre.split(/\s+/).length < 2) return "Debe contener al menos nombre y apellido (solo letras)."
  const tel = soloDigitos(datos.telefono)
  if (!tel) return "El teléfono es obligatorio."
  if (tel.length !== 10) return "El teléfono debe tener exactamente 10 dígitos."
  if (/^(\d)\1+$/.test(tel) || tel === "1234567890" || tel === "0987654321") return "El número de teléfono parece ser falso o incorrecto."
  const duplicado = otros.find(c => c.id !== id && soloDigitos(c.telefono) === tel)
  if (duplicado) return `Teléfono duplicado: ya lo tiene ${nombrePropio(duplicado.nombre)}.`
  if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) return "El formato del correo electrónico no es válido."
  if (!datos.departamento) return "Selecciona un departamento."
  if (!datos.area) return "Selecciona un área."
  if (!datos.puesto) return "Selecciona un puesto."
  if (!datos.reclutador_id) return "Debes asignar un reclutador."
  if (!datos.fuente) return "Selecciona la fuente del candidato."
  if (!datos.fecha_aplicacion) return "La fecha de contacto es obligatoria."
  if (datos.fecha_aplicacion > hoy) return "La fecha de contacto no puede ser futura."
  if (!datos.fecha_cita) return "La fecha de entrevista es obligatoria."
  return null
}

/** Por nombre, puesto, área o teléfono (con o sin espacios). */
export function buscarCandidatos(candidatos: readonly Candidato[], consulta: string): Candidato[] {
  const q = consulta.trim().toLowerCase()
  if (!q) return [...candidatos]
  const digitos = soloDigitos(q)
  return candidatos.filter(c => {
    if (digitos.length >= 4 && soloDigitos(c.telefono).includes(digitos)) return true
    return [c.nombre, c.puesto, c.area, c.departamento, c.fuente, c.email].some(t => t?.toLowerCase().includes(q))
  })
}

const cuantos = (n: number) => `${n} ${n === 1 ? "candidato" : "candidatos"}`

/**
 * Resumen de candidatos activos para WhatsApp, como el de rys: por departamento, cada puesto y área
 * con cuántos hay en cada etapa, y al final cuántos lleva cada reclutador.
 */
export function resumenCandidatos(candidatos: readonly Candidato[], nombreReclutador: (id: string | null) => string, hoy: string): string {
  const activos = candidatos.filter(c => ETAPAS_ACTIVAS.has(c.etapa))
  const fecha = deISO(hoy).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
  const encabezado = [`*Candidatos activos · ${cuantos(activos.length)}*`, `_Corte: ${fecha}_`]
  if (activos.length === 0) return [...encabezado, "", "Sin candidatos activos."].join("\n")

  const porDepartamento = new Map<string, Map<string, Candidato[]>>()
  for (const c of activos) {
    const departamento = c.departamento ?? "Sin departamento"
    const filas = porDepartamento.get(departamento) ?? new Map<string, Candidato[]>()
    const fila = [nombrePropio(c.puesto), c.area ? nombrePropio(c.area) : ""].filter(Boolean).join(" · ")
    filas.set(fila, [...(filas.get(fila) ?? []), c])
    porDepartamento.set(departamento, filas)
  }
  const bloques = [...porDepartamento].sort(([a], [b]) => a.localeCompare(b, "es")).map(([departamento, filas]) => [
    `*${nombrePropio(departamento)}*`,
    ...[...filas].sort(([a], [b]) => a.localeCompare(b, "es")).map(([fila, lista]) => {
      const etapas = ETAPAS.filter(e => ETAPAS_ACTIVAS.has(e.value))
        .map(e => [e.label, lista.filter(c => c.etapa === e.value).length] as const)
        .filter(([, n]) => n > 0).map(([label, n]) => `${label}: ${n}`)
      return `• ${fila} — ${etapas.join(" · ")}`
    }),
  ].join("\n"))

  const porReclutador = new Map<string, number>()
  for (const c of activos) {
    const nombre = nombreReclutador(c.reclutador_id)
    porReclutador.set(nombre, (porReclutador.get(nombre) ?? 0) + 1)
  }
  const reclutadores = [...porReclutador].sort(([a], [b]) => a.localeCompare(b, "es")).map(([nombre, n]) => `${nombre}: ${cuantos(n)}`).join(" · ")
  return [...encabezado, "", bloques.join("\n\n"), "", `Distribución por reclutador: ${reclutadores}`].join("\n")
}

// ─── Métricas (Indicadores) ───────────────────────────────────────

/** Contrataciones por semana de Pauta que se esperan, como en rys: 14 en total y 7 por reclutador. */
export const META_PAUTA = 14
export const META_PAUTA_RECLUTADOR = 7

/** Fecha que cuenta para el mes: la de la entrevista (o la de contacto si no tiene). */
const fechaDe = (c: Candidato) => c.fecha_cita ?? c.fecha_aplicacion

export interface ResumenReclutador {
  id: string
  nombre: string
  total: number
  /** En proceso. */
  citados: number
  contratados: number
  rechazados: number
  no_asistio: number
  /** % de los citados que sí llegó a la entrevista. */
  asistencia: number
}

/** Candidatos del mes por reclutador (los que cuentan en métricas), como el Resumen General de rys. */
export function resumenPorReclutador(candidatos: readonly Candidato[], reclutadores: readonly { id: string; nombre: string; en_metricas: boolean }[], mes: string): ResumenReclutador[] {
  return reclutadores.filter(r => r.en_metricas).map(r => {
    const suyos = candidatos.filter(c => c.reclutador_id === r.id && fechaDe(c).startsWith(mes))
    const cuenta = (etapa: Etapa) => suyos.filter(c => c.etapa === etapa).length
    const no_asistio = cuenta("no_asistio")
    return {
      id: r.id, nombre: r.nombre, total: suyos.length,
      citados: suyos.filter(c => ETAPAS_ACTIVAS.has(c.etapa)).length,
      contratados: cuenta("contratado"), rechazados: cuenta("rechazado"), no_asistio,
      asistencia: suyos.length ? Math.round(((suyos.length - no_asistio) / suyos.length) * 100) : 0,
    }
  }).filter(r => r.total > 0)
}

/** Miércoles que abre la semana de Pauta (miércoles a martes) que contiene la fecha. */
export const inicioSemanaPauta = (iso: string) => sumarDias(iso, -((deISO(iso).getDay() + 4) % 7))

export interface SemanaPauta {
  /** Miércoles. */
  inicio: string
  /** Martes. */
  fin: string
  /** Semana ISO del martes, como la numeraba rys. */
  semana: number
  candidatos: number
  contratados: number
  /** % de la meta de contrataciones. */
  cumplimiento: number
}

/**
 * Semanas de Pauta que empiezan en el mes, con candidatos de Pauta citados esa semana y cuántos se
 * contrataron. Con reclutador, solo los suyos y su meta individual.
 */
export function semanasPauta(candidatos: readonly Candidato[], mes: string, reclutadorId: string | null): SemanaPauta[] {
  const meta = reclutadorId ? META_PAUTA_RECLUTADOR : META_PAUTA
  const dePauta = candidatos.filter(c => c.fuente?.toLocaleUpperCase("es-MX") === FUENTE_PAUTA.toLocaleUpperCase("es-MX")
    && c.fecha_cita && (!reclutadorId || c.reclutador_id === reclutadorId))
  const semanas: SemanaPauta[] = []
  // Del 1 al 7 siempre hay un miércoles: el primero del mes.
  for (let inicio = inicioSemanaPauta(`${mes}-07`); inicio.startsWith(mes); inicio = sumarDias(inicio, 7)) {
    const fin = sumarDias(inicio, 6)
    const delaSemana = dePauta.filter(c => c.fecha_cita! >= inicio && c.fecha_cita! <= fin)
    const contratados = delaSemana.filter(c => c.etapa === "contratado").length
    semanas.push({
      inicio, fin, semana: semanaIso(inicioSemana(fin)).semana,
      candidatos: delaSemana.length, contratados, cumplimiento: Math.round((contratados / meta) * 100),
    })
  }
  return semanas
}
