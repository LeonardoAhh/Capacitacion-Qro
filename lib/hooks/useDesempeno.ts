"use client"

import { useState, useCallback, useRef, useEffect } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { notify } from "@/lib/notify"
import { useRole } from "@/lib/hooks/useRole"
import {

  DEFAULT_CUMPLIMIENTO,
  CumplimientoOperativoIndex,
  DEFAULT_CUMPLIMIENTO_POR_TIPO,
  DEFAULT_COMPETENCIAS_POR_TIPO,
  calcularPonderacion,
  validarEvaluacion,
  type DesempenoData,
  type CumplimientoItem,
  type Competencia,
} from "@/lib/types/desempeno"
import { getTipoDesempenoByPuesto, normalizarPeriodoDesempeno, type PeriodoModo } from "@/lib/catalogo"
import { cargarCatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import { cargarCatalogoObjetivos } from "@/lib/desempeno/objetivos-base"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { periodoVigenteParaEmpleado, type OrigenEmpleado } from "@/lib/desempeno/periodo-empleado"
import { getVentanaEntrega } from "@/lib/desempeno/ventana-entrega"
import { cargarRecepcionFisicos } from "@/lib/hooks/useRecepcionFisicos"
import { periodoMensualDeFecha } from "@/lib/desempeno/evaluaciones-guardadas"
import {
  aplicarActasDelPeriodo,
  aplicarIncumplimientosReglamentoDelPeriodo,
} from "@/lib/desempeno/actas-evaluacion"
import { calcularAsistenciaPorcentaje, calcularPermisosPorcentaje, crearBorradorEvaluacion } from "@/lib/desempeno/crear-borrador"
import { aplicarRetardosDelPeriodo } from "@/lib/desempeno/retardos-evaluacion"
import { resolverHitoNuevoIngreso, type SeguimientoNuevoIngreso } from "@/lib/desempeno/hitos-nuevo-ingreso"

/** Origen del empleado: planta (`employees`) o nuevo ingreso (`nuevo_ingreso`). */
export type { OrigenEmpleado } from "@/lib/desempeno/periodo-empleado"

interface EmpleadoOrigenData {
  numero: string
  nombre: string
  puesto: string | null
  departamento?: string | null
  fecha_ingreso?: string | null
}

interface NuevoIngresoOrigenData extends EmpleadoOrigenData {
  tipo_contrato: string | null
  eval_1_fecha: string | null
  eval_1_calificacion: number | null
  eval_2_fecha: string | null
  eval_2_calificacion: number | null
  eval_3_fecha: string | null
  eval_3_calificacion: number | null
}

const CONTRATO_INDETERMINADO = "Indeterminado"

class EvaluationMessageError extends Error {
  constructor(readonly title: string, message: string) {
    super(message)
  }
}

interface EvaluationUiError {
  title: string
  description: string
}

// Corta ("1 dic"): cabe en la línea de descripción del toast.
const fechaRecepcion = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" })

function formatFechaProgramada(fecha: string | null | undefined): string {
  const coincidencia = fecha?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!coincidencia) return "fecha pendiente"

  const [, anio, mes, dia] = coincidencia
  const date = new Date(Date.UTC(Number(anio), Number(mes) - 1, Number(dia)))
  if (
    date.getUTCFullYear() !== Number(anio) ||
    date.getUTCMonth() !== Number(mes) - 1 ||
    date.getUTCDate() !== Number(dia)
  ) {
    return "fecha pendiente"
  }

  const parts = new Intl.DateTimeFormat("es-MX", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((value) => value.type === type)?.value ?? ""
  const capitalize = (value: string) => value.charAt(0).toLocaleUpperCase("es-MX") + value.slice(1)

  return `${capitalize(part("weekday"))} ${part("day")} ${capitalize(part("month"))} ${part("year")}`
}

/**
 * Un contrato de prueba vigente es la fuente autoritativa aunque el número ya
 * exista en employees. Cuando pasa a indeterminado, employees recupera prioridad.
 */
function resolverOrigenEmpleado(
  empleado: EmpleadoOrigenData | null,
  nuevoIngreso: NuevoIngresoOrigenData | null,
): { origen: OrigenEmpleado; registro: EmpleadoOrigenData } | null {
  const nuevoIngresoActivo = nuevoIngreso && nuevoIngreso.tipo_contrato !== CONTRATO_INDETERMINADO
  if (nuevoIngresoActivo) return { origen: "nuevo_ingreso", registro: nuevoIngreso }
  if (empleado) return { origen: "planta", registro: empleado }
  if (nuevoIngreso) return { origen: "planta", registro: nuevoIngreso }
  return null
}

export type { PeriodoModo } from "@/lib/catalogo"

/** Resultado de `buscarEmpleado`: origen + modo/periodo recomendado para el selector. */
export interface BusquedaResultado {
  origen: OrigenEmpleado
  modo: PeriodoModo
  periodo: string
  /** true si es planta Y elegible para el semestre activo → debe evaluarse semestral. */
  requiereSemestral: boolean
  /** Semestre vigente usado para determinar la modalidad. */
  semestreObjetivo: string
}

/** Campos necesarios para detectar si el periodo actual del empleado ya está guardado. */
interface EvalPeriodRow {
  periodo: string | null
  calificacion_final: number | null
}

export interface EvaluacionHistorial {
  id: string
  numero_empleado: string
  nombre?: string
  puesto?: string
  evaluador_nombre: string | null
  tipo: string
  periodo: string | null
  hito_nuevo_ingreso: 1 | 2 | 3 | null
  calificacion_final: number
  created_at: string
  origen?: "planta" | "nuevo_ingreso"
}

export function useDesempeno() {
  const { isEvaluador } = useRole()
  const { catalogo } = useCatalogoOrganizacional()
  const [data, setData] = useState<DesempenoData | null>(null)
  /** Evaluación guardada o abierta para editar (para sus firmas en pantalla). */
  const [evaluacionId, setEvaluacionId] = useState<string | null>(null)
  const [existingEvaluation, setExistingEvaluation] = useState<{
    periodo: string
    numero: string
    nombre: string
    calificacion: number | null
  } | null>(null)
  const [origen, setOrigen] = useState<OrigenEmpleado | null>(null)
  const [requiereSemestral, setRequiereSemestral] = useState(false)
  const [semestreObjetivo, setSemestreObjetivo] = useState<string | null>(null)
  const [fechaIngreso, setFechaIngreso] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [error, setError] = useState<EvaluationUiError | null>(null)
  const [historial, setHistorial] = useState<EvaluacionHistorial[]>([])
  const [historialLoading, setHistorialLoading] = useState(false)
  const lastEvalId = useRef<string | null>(null)
  const lastEvalKey = useRef<string | null>(null)
  const searchRequest = useRef(0)
  const savingRef = useRef(false)
  const dataRef = useRef<DesempenoData | null>(null)

  // Mantén dataRef sincronizado con data
  useEffect(() => {
    dataRef.current = data
  }, [data])

  // Sugerencias para typeahead: busca por número o nombre (ILIKE) en
  // employees y nuevo_ingreso. Devuelve hasta 8 resultados, sin duplicar números.
  const buscarSugerencias = useCallback(
    async (q: string): Promise<Array<{ numero: string; nombre: string; puesto: string }>> => {
      const term = q.trim()
      if (term.length < 2) return []
      const like = `%${term.replace(/[%_]/g, "")}%`

      const [
        { data: emps, error: employeesError },
        { data: nuevos, error: newHiresError },
      ] = await Promise.all([
        supabase
          .from("employees")
          .select("numero, nombre, puesto")
          .or(`numero.ilike.${like},nombre.ilike.${like}`)
          .limit(8),
        supabase
          .from("nuevo_ingreso")
          .select("numero, nombre, puesto, tipo_contrato")
          .or(`numero.ilike.${like},nombre.ilike.${like}`)
          .limit(8),
      ])

      if (employeesError) throw employeesError
      if (newHiresError) throw newHiresError

      const empleadosPorNumero = new Map(
        (emps ?? []).filter(e => e.numero).map(e => [e.numero!, e as EmpleadoOrigenData]),
      )
      const nuevosPorNumero = new Map(
        (nuevos ?? []).filter(e => e.numero).map(e => [e.numero!, e as NuevoIngresoOrigenData]),
      )
      const numeros = [...new Set([...nuevosPorNumero.keys(), ...empleadosPorNumero.keys()])]

      return numeros.slice(0, 8).flatMap(numero => {
        const resolved = resolverOrigenEmpleado(
          empleadosPorNumero.get(numero) ?? null,
          nuevosPorNumero.get(numero) ?? null,
        )
        return resolved
          ? [{ numero, nombre: resolved.registro.nombre ?? "", puesto: resolved.registro.puesto ?? "" }]
          : []
      })
    },
    [],
  )

  const buscarEmpleado = useCallback(async (numero: string) => {
    const requestId = ++searchRequest.current
    setLoading(true)
    setError(null)
    setData(null)
    setExistingEvaluation(null)
    setSaveSuccess(false)

    try {
      // Consulta ambas fuentes: un contrato de prueba activo debe prevalecer
      // sobre una copia del mismo número que ya exista en employees.
      const [
        { data: emp, error: employeeError },
        { data: ni, error: newHireError },
      ] = await Promise.all([
        supabase
          .from("employees")
          .select("numero, nombre, puesto, departamento, fecha_ingreso")
          .eq("numero", numero)
          .maybeSingle(),
        supabase
          .from("nuevo_ingreso")
          .select("numero, nombre, puesto, departamento, fecha_ingreso, tipo_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion")
          .eq("numero", numero)
          .maybeSingle(),
      ])

      if (employeeError) throw employeeError
      if (newHireError) throw newHireError

      let empleadoData: { numero: string; nombre: string; puesto: string; departamento: string | null; fechaIngreso: string | null } | null = null
      let origenEmpleado: OrigenEmpleado | null = null

      const empleadoResuelto = resolverOrigenEmpleado(
        emp as EmpleadoOrigenData | null,
        ni as NuevoIngresoOrigenData | null,
      )

      if (empleadoResuelto) {
        const registro = empleadoResuelto.registro
        origenEmpleado = empleadoResuelto.origen
        empleadoData = {
          numero: registro.numero,
          nombre: registro.nombre,
          puesto: registro.puesto || "",
          departamento: registro.departamento ?? null,
          fechaIngreso: registro.fecha_ingreso ?? null,
        }
      }

      if (!empleadoData || !origenEmpleado) throw new EvaluationMessageError("Empleado no encontrado", "Revisa el número o el nombre")

      // Trae TODAS las evaluaciones del empleado (más reciente primero) para
      // poder resolver el periodo correcto y cargar la fila de ESE periodo.
      const { data: evalsRaw, error: evalsError } = await supabase
        .from("evaluaciones_desempeno")
        .select("periodo, calificacion_final")
        .eq("numero_empleado", numero)
        .order("created_at", { ascending: false })

      if (evalsError) throw evalsError
      const evals = (evalsRaw ?? []) as EvalPeriodRow[]
      const recepcion = await cargarRecepcionFisicos()
      // La modalidad y el periodo se asignan al buscar; no se elige un año anterior.
      const { modo, periodo: periodoResuelto, semestreActual: semestreActivo, requiereSemestral: requiereSemestralEmp, capturaAbierta } =
        periodoVigenteParaEmpleado(origenEmpleado, empleadoData.fechaIngreso, recepcion)
      const estadoHito = origenEmpleado === "nuevo_ingreso" && ni
        ? resolverHitoNuevoIngreso(ni as SeguimientoNuevoIngreso)
        : null
      const hitoPendiente = estadoHito?.estado === "disponible" ? estadoHito.hito : null
      const periodoProgramado = hitoPendiente && ni
        ? periodoMensualDeFecha(ni[hitoPendiente.fecha])
        : null
      const periodoEvaluacion = periodoProgramado ?? periodoResuelto

      // Buscar solo detecta las evaluaciones guardadas; no carga el formulario para editarlas.
      const periodoNormalizado = normalizarPeriodoDesempeno(periodoResuelto)
      const evalData = estadoHito && estadoHito.estado !== "sin_pendientes"
        ? null
        : (evals.find((e) => e.periodo && normalizarPeriodoDesempeno(e.periodo) === periodoNormalizado) ?? null)
      if (evalData) {
        if (requestId !== searchRequest.current) return null
        lastEvalId.current = null
        lastEvalKey.current = null
        setEvaluacionId(null)
        setExistingEvaluation({
          periodo: periodoResuelto,
          numero,
          nombre: empleadoData.nombre,
          calificacion: evalData.calificacion_final,
        })
        setFechaIngreso(empleadoData.fechaIngreso)
        setOrigen(origenEmpleado)
        setRequiereSemestral(requiereSemestralEmp)
        setSemestreObjetivo(semestreActivo)
        return { origen: origenEmpleado, modo, periodo: periodoResuelto, requiereSemestral: requiereSemestralEmp, semestreObjetivo: semestreActivo }
      }

      // Candado semestral: solo durante la recepción de físicos; después, Regularización.
      if (!capturaAbierta) {
        const ventana = getVentanaEntrega(periodoResuelto, recepcion)
        throw new EvaluationMessageError(
          "Semestral fuera de fechas",
          ventana
            ? `Se captura del ${fechaRecepcion.format(ventana.inicio)} al ${fechaRecepcion.format(ventana.fin)}`
            : "Solo durante la recepción de físicos",
        )
      }

      if (estadoHito?.estado === "vencido") {
        throw new EvaluationMessageError(
          "Regularización requerida",
          `El ${estadoHito.hito.etiqueta} venció el ${formatFechaProgramada(ni?.[estadoHito.hito.fecha])}`,
        )
      }

      if (estadoHito?.estado === "proximo") {
        throw new EvaluationMessageError(
          "Evaluación aún no disponible",
          `Programada para el ${formatFechaProgramada(ni?.[estadoHito.hito.fecha])}`,
        )
      }

      if (origenEmpleado === "nuevo_ingreso" && !hitoPendiente) {
        throw new EvaluationMessageError("Sin evaluación programada", "No tiene evaluación pendiente en este periodo")
      }

      const { data: incidenciaData, error: incidenciaError } = await supabase
        .from("incidencias")
        .select("categoria, valor, notas, mes")
        .eq("numero_empleado", numero)
        .order("mes", { ascending: false })

      if (incidenciaError) throw incidenciaError

      const [catalogoOrg, catalogoObjetivos] = await Promise.all([
        cargarCatalogoOrganizacional(),
        cargarCatalogoObjetivos().catch(() => null),
      ])

      let result = crearBorradorEvaluacion(
        empleadoData,
        periodoEvaluacion,
        incidenciaData ?? [],
        hitoPendiente?.numero,
        catalogoOrg,
        catalogoObjetivos,
      )
      try {
        result = await aplicarActasDelPeriodo(result)
        result = await aplicarIncumplimientosReglamentoDelPeriodo(result)
        result = await aplicarRetardosDelPeriodo(result)
      } catch (error) {
        console.error("[buscarEmpleado] No se pudieron consultar los datos automáticos del periodo:", error)
        throw new EvaluationMessageError(
          "No se pudieron revisar actas y retardos",
          "Inténtalo de nuevo antes de continuar",
        )
      }

      if (requestId !== searchRequest.current) return null
      lastEvalId.current = null
      lastEvalKey.current = null
      setEvaluacionId(null)
      setFechaIngreso(empleadoData.fechaIngreso)
      setData(result)
      setOrigen(origenEmpleado)
      setRequiereSemestral(requiereSemestralEmp)
      setSemestreObjetivo(semestreActivo)
      return {
        origen: origenEmpleado,
        modo,
        periodo: periodoEvaluacion,
        requiereSemestral: requiereSemestralEmp,
        semestreObjetivo: semestreActivo,
      } satisfies BusquedaResultado
    } catch (e) {
      if (requestId !== searchRequest.current) return null
      setError(e instanceof EvaluationMessageError
        ? { title: e.title, description: e.message }
        : { title: "No se pudo buscar al empleado", description: "Inténtalo de nuevo" })
      return null
    } finally {
      if (requestId === searchRequest.current) setLoading(false)
    }
  }, [])

  const clearEvaluation = useCallback(() => {
    ++searchRequest.current
    lastEvalId.current = null
    lastEvalKey.current = null
    setEvaluacionId(null)
    setData(null)
    setExistingEvaluation(null)
    setSaveSuccess(false)
    setError(null)
    setLoading(false)
  }, [])

  const resetSaveSuccess = useCallback(() => setSaveSuccess(false), [])

  const guardar = useCallback(async (evalData: DesempenoData) => {
    if (savingRef.current) return false
    const validacion = validarEvaluacion(evalData)
    if (!validacion.valida) {
      notify.error(validacion.errores[0] ?? "Completa la evaluación antes de guardar")
      return false
    }
    savingRef.current = true
    setSaving(true)
    setSaveSuccess(false)
    try {
      const ponderacion = calcularPonderacion(evalData)
      const row = {
        numero_empleado: evalData.numero_empleado,
        evaluador_nombre: evalData.evaluador_nombre || null,
        evaluador_puesto: evalData.evaluador_puesto || null,
        tipo: evalData.tipo,
        periodo: evalData.periodo || null,
        hito_nuevo_ingreso: evalData.hito_nuevo_ingreso ?? null,
        objetivos: evalData.objetivos,
        cumplimiento_responsabilidades: evalData.cumplimiento_responsabilidades,
        competencias: evalData.competencias,
        compromisos: evalData.compromisos || null,
        fecha_revision: evalData.fecha_revision || null,
        observaciones: evalData.observaciones || null,
        calificacion_final: ponderacion.calificacionFinal,
      }

      const evalKey = `${evalData.numero_empleado}:${normalizarPeriodoDesempeno(evalData.periodo)}:${evalData.hito_nuevo_ingreso ?? ""}`
      if (isEvaluador && lastEvalId.current) {
        throw new EvaluationMessageError("Evaluación cerrada", "Ya está guardada y no se puede cambiar")
      }
      if (lastEvalId.current && lastEvalKey.current === evalKey) {
        const { error: err } = await supabase
          .from("evaluaciones_desempeno")
          .update(row)
          .eq("id", lastEvalId.current)
        if (err) throw err
      } else {
        if (!origen || (origen !== "nuevo_ingreso" && normalizarPeriodoDesempeno(evalData.periodo) !== normalizarPeriodoDesempeno(periodoVigenteParaEmpleado(origen, fechaIngreso, await cargarRecepcionFisicos()).periodo))) {
          throw new EvaluationMessageError("Periodo fuera de vigencia", "Vuelve a buscar al empleado")
        }
        if (origen === "nuevo_ingreso") {
          const { data: seguimiento, error: seguimientoError } = await supabase
            .from("nuevo_ingreso")
            .select("eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion")
            .eq("numero", evalData.numero_empleado)
            .maybeSingle()
          if (seguimientoError) throw seguimientoError
          const estadoHito = seguimiento ? resolverHitoNuevoIngreso(seguimiento) : null
          const fechaProgramada = estadoHito?.estado === "disponible"
            ? seguimiento?.[estadoHito.hito.fecha] ?? null
            : null
          const periodoProgramado = periodoMensualDeFecha(fechaProgramada)
          if (!estadoHito || estadoHito.estado !== "disponible" || estadoHito.hito.numero !== evalData.hito_nuevo_ingreso
            || !periodoProgramado || normalizarPeriodoDesempeno(evalData.periodo) !== normalizarPeriodoDesempeno(periodoProgramado)) {
            throw new EvaluationMessageError("Evaluación no disponible", "Ya se registró o cambió de fecha")
          }
        }
        const { data: existingRows, error: existingError } = await supabase
          .from("evaluaciones_desempeno")
          .select("periodo, hito_nuevo_ingreso")
          .eq("numero_empleado", evalData.numero_empleado)
        if (existingError) throw existingError
        if (existingRows?.some((row) => origen === "nuevo_ingreso"
          ? row.hito_nuevo_ingreso === evalData.hito_nuevo_ingreso
          : row.periodo && normalizarPeriodoDesempeno(row.periodo) === normalizarPeriodoDesempeno(evalData.periodo))) {
          throw new EvaluationMessageError("Evaluación ya guardada", "Ya hay una para esta fecha")
        }
        const { data: inserted, error: err } = await supabase
          .from("evaluaciones_desempeno")
          .insert(row)
          .select("id")
          .single()
        if (err) throw err
        lastEvalId.current = inserted.id
        lastEvalKey.current = evalKey
      }

      setData({ ...evalData, calificacion_final: ponderacion.calificacionFinal })
      setEvaluacionId(lastEvalId.current)
      setSaveSuccess(true)
      return true
      // notify.success ya no es necesario — el modal DesempenoSaveSuccess lo muestra
    } catch (e: unknown) {
      console.error("[guardar]", e)
      if (e instanceof EvaluationMessageError) notify.error(e.title, { description: e.message })
      // Candado de la base de datos (desempeno_firmas): ya tiene las firmas de evaluador y colaborador.
      else if ((e as { message?: string })?.message?.includes("Evaluación firmada")) notify.error("Evaluación firmada", { description: "Quita las firmas para corregirla" })
      else notify.error("No se pudo guardar la evaluación", { description: "Inténtalo de nuevo" })
      return false
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [origen, fechaIngreso, isEvaluador])

  const fetchHistorial = useCallback(async () => {
    setHistorialLoading(true)
    try {
      // Pagina el query hasta traer TODAS las evaluaciones (sin cap fijo).
      interface EvalRow {
        id: string
        numero_empleado: string
        evaluador_nombre: string | null
        tipo: string
        periodo: string | null
        hito_nuevo_ingreso: 1 | 2 | 3 | null
        calificacion_final: number
        created_at: string
      }
      const PAGE = 1000
      const evals: EvalRow[] = []
      for (let from = 0; ; from += PAGE) {
        const { data: page, error: err } = await supabase
          .from("evaluaciones_desempeno")
          .select("id, numero_empleado, evaluador_nombre, tipo, periodo, hito_nuevo_ingreso, calificacion_final, created_at")
          .order("created_at", { ascending: false })
          .range(from, from + PAGE - 1)

        if (err) throw err
        if (!page || page.length === 0) break
        evals.push(...(page as EvalRow[]))
        if (page.length < PAGE) break
      }

      // Fetch employee names for each unique numero_empleado
      const numeros = [...new Set((evals ?? []).map((e) => e.numero_empleado))]
      const empleadoMap: Record<string, { nombre: string; puesto: string; origen: "planta" | "nuevo_ingreso" }> = {}

      if (numeros.length > 0) {
        const [{ data: emps }, { data: niEmps }] = await Promise.all([
          supabase
            .from("employees")
            .select("numero, nombre, puesto")
            .in("numero", numeros),
          supabase
            .from("nuevo_ingreso")
            .select("numero, nombre, puesto, tipo_contrato")
            .in("numero", numeros),
        ])
        const empleadosPorNumero = new Map(
          (emps ?? []).filter(e => e.numero).map(e => [e.numero!, e as EmpleadoOrigenData]),
        )
        const nuevosPorNumero = new Map(
          (niEmps ?? []).filter(e => e.numero).map(e => [e.numero!, e as NuevoIngresoOrigenData]),
        )

        for (const numero of numeros) {
          const resolved = resolverOrigenEmpleado(
            empleadosPorNumero.get(numero) ?? null,
            nuevosPorNumero.get(numero) ?? null,
          )
          if (resolved) {
            empleadoMap[numero] = {
              nombre: resolved.registro.nombre,
              puesto: resolved.registro.puesto || "",
              origen: resolved.origen,
            }
          }
        }
      }

      setHistorial(
        (evals ?? []).map((e) => ({
          id: e.id,
          numero_empleado: e.numero_empleado,
          nombre: empleadoMap[e.numero_empleado]?.nombre,
          puesto: empleadoMap[e.numero_empleado]?.puesto,
          evaluador_nombre: e.evaluador_nombre,
          tipo: e.tipo,
          periodo: e.periodo,
          hito_nuevo_ingreso: e.hito_nuevo_ingreso,
          calificacion_final: e.calificacion_final,
          created_at: e.created_at,
          origen: empleadoMap[e.numero_empleado]?.origen,
        }))
      )
    } catch (e) {
      notify.error(describeSupabaseError(e, "No se pudo cargar el historial"))
    } finally {
      setHistorialLoading(false)
    }
  }, [])

  const cargarEvaluacion = useCallback(async (evalId: string) => {
    if (isEvaluador) {
      setError({ title: "Evaluación cerrada", description: "Ya está guardada y no se puede cambiar" })
      return null
    }
    const requestId = ++searchRequest.current
    setLoading(true)
    setError(null)
    setData(null)
    setExistingEvaluation(null)
    setSaveSuccess(false)
    try {
      const { data: evalRow, error: err } = await supabase
        .from("evaluaciones_desempeno")
        .select("*")
        .eq("id", evalId)
        .single()

      if (err || !evalRow) throw err ?? new EvaluationMessageError("Evaluación no encontrada", "Vuelve a buscar al empleado")

      // Find employee info
      let nombre = ""
      let puesto = ""
      let fechaIngresoEmp: string | null = null
      let origenEmpleado: OrigenEmpleado = "planta"
      
      const [{ data: emp }, { data: ni }] = await Promise.all([
        supabase
          .from("employees")
          .select("numero, nombre, puesto, fecha_ingreso")
          .eq("numero", evalRow.numero_empleado)
          .maybeSingle(),
        supabase
          .from("nuevo_ingreso")
          .select("numero, nombre, puesto, fecha_ingreso, tipo_contrato")
          .eq("numero", evalRow.numero_empleado)
          .maybeSingle(),
      ])
      const empleadoResuelto = resolverOrigenEmpleado(
        emp as EmpleadoOrigenData | null,
        ni as NuevoIngresoOrigenData | null,
      )
      if (empleadoResuelto) {
        nombre = empleadoResuelto.registro.nombre
        puesto = empleadoResuelto.registro.puesto || ""
        fechaIngresoEmp = empleadoResuelto.registro.fecha_ingreso ?? null
        origenEmpleado = empleadoResuelto.origen
      }

      // Fetch incidencias para recalcular asistencia si es necesario
      const { data: incidenciaData } = await supabase
        .from("incidencias")
        .select("categoria, valor, notas, mes")
        .eq("numero_empleado", evalRow.numero_empleado)
        .order("mes", { ascending: false })

      const result: DesempenoData = {
        numero_empleado: evalRow.numero_empleado,
        nombre,
        puesto,
        evaluador_nombre: evalRow.evaluador_nombre || "",
        evaluador_puesto: evalRow.evaluador_puesto || "",
        tipo: (evalRow.tipo as DesempenoData["tipo"]) || "operativo",
        periodo: evalRow.periodo || "",
        hito_nuevo_ingreso: evalRow.hito_nuevo_ingreso ?? null,
        objetivos: evalRow.objetivos?.length ? evalRow.objetivos : [],
        cumplimiento_responsabilidades: evalRow.cumplimiento_responsabilidades?.length
          ? (evalRow.cumplimiento_responsabilidades as CumplimientoItem[])
          : (DEFAULT_CUMPLIMIENTO_POR_TIPO[(evalRow.tipo as DesempenoData["tipo"]) || "operativo"] ?? DEFAULT_CUMPLIMIENTO).map((c) => ({ ...c })),
        competencias: evalRow.competencias?.length
          ? (evalRow.competencias as Competencia[]).map(item => ({ ...item, evaluada: item.evaluada ?? item.calificacion > 0 }))
          : (DEFAULT_COMPETENCIAS_POR_TIPO[(evalRow.tipo as DesempenoData["tipo"]) || "operativo"] ?? DEFAULT_COMPETENCIAS_POR_TIPO.operativo).map((c) => ({ ...c })),
        compromisos: evalRow.compromisos || "",
        fecha_revision: evalRow.fecha_revision || "",
        observaciones: evalRow.observaciones || "",
        calificacion_final: evalRow.calificacion_final || 0,
        incidencias: (incidenciaData ?? []).map((item: Record<string, unknown>) => ({
          categoria: (item.categoria as string) ?? "",
          valor: (item.valor as number) ?? null,
          notas: (item.notas as string) ?? null,
          mes: (item.mes as string) ?? null,
        })),
      }

      if (requestId !== searchRequest.current) return null
      lastEvalId.current = evalRow.id
      setEvaluacionId(evalRow.id)
      lastEvalKey.current = `${evalRow.numero_empleado}:${normalizarPeriodoDesempeno(evalRow.periodo || "")}:${evalRow.hito_nuevo_ingreso ?? ""}`
      setFechaIngreso(fechaIngresoEmp)
      setOrigen(origenEmpleado)
      setData(result)
      
      // Retornar información del periodo para que el componente pueda actualizar el selector
      const periodoStr = evalRow.periodo || ""
      return { periodo: periodoStr, origen: origenEmpleado }
    } catch (e) {
      if (requestId !== searchRequest.current) return null
      setError(e instanceof EvaluationMessageError
        ? { title: e.title, description: e.message }
        : { title: "No se pudo abrir la evaluación", description: "Inténtalo de nuevo" })
      return null
    } finally {
      if (requestId === searchRequest.current) setLoading(false)
    }
  }, [isEvaluador])

  const eliminarEvaluacion = useCallback(async (evalId: string) => {
    try {
      const { data: deleted, error: err } = await supabase
        .from("evaluaciones_desempeno")
        .delete()
        .eq("id", evalId)
        .select("id")
        .maybeSingle()
      if (err) {
        console.error("[eliminarEvaluacion]", {
          code: err.code,
          message: err.message,
          details: err.details,
          hint: err.hint,
        })
        notify.error(describeSupabaseError(err, "No se pudo eliminar la evaluación"))
        return false
      }
      if (!deleted) {
        notify.error("No se pudo eliminar la evaluación", { description: "Revisa tus permisos o actualiza el historial" })
        return false
      }

      if (lastEvalId.current === evalId) {
        lastEvalId.current = null
        setEvaluacionId(null)
        lastEvalKey.current = null
        setData(null)
        setOrigen(null)
        setRequiereSemestral(false)
        setSemestreObjetivo(null)
      }
      setHistorial((prev) => prev.filter((e) => e.id !== evalId))
      notify.success("Evaluación eliminada")
      return true
    } catch (e) {
      console.error("[eliminarEvaluacion]", e instanceof Error ? e.message : e)
      notify.error(describeSupabaseError(e, "No se pudo eliminar"))
      return false
    }
  }, [])

  const recalcularAsistencia = useCallback((nuevoPeriodo: string) => {
    const currentData = dataRef.current
    if (!currentData) return

    const incidencias = currentData.incidencias ?? []
    const asistenciaPorcentaje = calcularAsistenciaPorcentaje(incidencias, nuevoPeriodo)

    const tipoPuesto = getTipoDesempenoByPuesto(currentData.puesto, catalogo)
    const cumplimiento = [...(currentData.cumplimiento_responsabilidades ?? [])]

    // Los datos de incidencias dependen del periodo seleccionado.
    if (tipoPuesto !== "jefe") {
      const asistencia = cumplimiento[CumplimientoOperativoIndex.Asistencia]
      const permisos = cumplimiento[CumplimientoOperativoIndex.Permisos]
      if (asistencia) {
        cumplimiento[CumplimientoOperativoIndex.Asistencia] = { ...asistencia, porcentaje: String(asistenciaPorcentaje) }
      }
      if (permisos) {
        cumplimiento[CumplimientoOperativoIndex.Permisos] = { ...permisos, porcentaje: String(calcularPermisosPorcentaje(incidencias, nuevoPeriodo)), no_aplica: false }
      }
    }

    setData({ ...currentData, periodo: nuevoPeriodo, cumplimiento_responsabilidades: cumplimiento })
  }, [catalogo])

  return {
    data, setData, evaluacionId, existingEvaluation, clearEvaluation, origen, requiereSemestral, semestreObjetivo, fechaIngreso, loading, saving, saveSuccess, resetSaveSuccess, error,
    buscarEmpleado, buscarSugerencias, guardar, recalcularAsistencia,
    historial, historialLoading, fetchHistorial,
    cargarEvaluacion, eliminarEvaluacion,
  }
}
