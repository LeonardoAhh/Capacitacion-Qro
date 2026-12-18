"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { diasDeSemana, inicioSemanaNomina, sumarDias, sumarMeses } from "@/lib/fechas"
import { textosRegistro, type RegistroPorDiaConfig } from "@/lib/plantilla/registros-por-dia"

export const SIN_DEPARTAMENTO = "Sin departamento"
/** Departamentos que caben en la gráfica. */
const TOP = 10
const CHUNK_SIZE = 200

/** Semana de nómina (jueves a miércoles) o mes calendario. */
export type TipoPeriodo = "semana" | "mes"

/** Punto de la gráfica: un día en vista Semana, una semana de nómina en vista Mes. */
export interface RegistrosPunto {
  /** El día, o el jueves que abre la semana de nómina. */
  clave: string
  /** Primer y último día del punto dentro del periodo ("YYYY-MM-DD"). */
  desde: string
  hasta: string
  /** Registros por departamento, en el orden de `departamentos`. */
  valores: number[]
}

export interface RegistrosEmpleado {
  /** Lugar por cantidad de registros; los empates comparten lugar y no se salta (1, 1, 2). */
  posicion: number
  numero: string
  nombre: string
  departamento: string
  cantidad: number
  /** Suma de minutos del periodo; 0 en los tipos sin minutos (config.conMinutos). */
  minutos: number
}

export type EstadoComparativo = "corrigio" | "bajo" | "igual" | "subio" | "nuevo"

export interface RegistrosComparativoEmpleado {
  posicion: number
  numero: string
  nombre: string
  departamento: string
  anterior: number
  actual: number
  diferencia: number
  estado: EstadoComparativo
}

export interface RegistrosSemana {
  puntos: RegistrosPunto[]
  /** Top de departamentos por registros del periodo, de mayor a menor (sin bajas). */
  departamentos: string[]
  /** Empleados activos con registros en el periodo, de más a menos (sin bajas). */
  empleados: RegistrosEmpleado[]
  /** Total del periodo inmediato anterior (solo cuando `comparar` está activo). */
  totalAnterior?: number
  /** Comparativo empleado por empleado vs periodo anterior, incluyendo quienes bajaron a 0. */
  comparativo?: RegistrosComparativoEmpleado[]
}

interface RegistroRow { numero_empleado: string; mes: string; dia: number; cantidad: number; minutos?: number }
interface EmpleadoRow { numero: string; nombre: string | null; departamento: string | null }

const fechaDe = (row: RegistroRow) => `${row.mes}-${String(row.dia).padStart(2, "0")}`

async function cargarEmpleados(numeros: string[]): Promise<Map<string, EmpleadoRow>> {
  const empleados = new Map<string, EmpleadoRow>()
  for (let offset = 0; offset < numeros.length; offset += CHUNK_SIZE) {
    const { data, error } = await supabase
      .from("employees")
      .select("numero, nombre, departamento")
      .in("numero", numeros.slice(offset, offset + CHUNK_SIZE))
    if (error) throw error
    for (const row of (data ?? []) as EmpleadoRow[]) empleados.set(row.numero, row)
  }
  return empleados
}

/** Días del periodo: 7 desde el jueves, o del 1 al último día del mes ("YYYY-MM-01"). */
function fechasDe(tipo: TipoPeriodo, inicio: string): string[] {
  if (tipo === "semana") return diasDeSemana(inicio)
  const fin = sumarMeses(inicio, 1)
  const fechas: string[] = []
  for (let fecha = inicio; fecha < fin; fecha = sumarDias(fecha, 1)) fechas.push(fecha)
  return fechas
}

/** Puntos de la gráfica en orden: cada día, o cada semana de nómina recortada al mes. */
function puntosDe(tipo: TipoPeriodo, fechas: string[], departamentos: number): { puntos: RegistrosPunto[]; puntoDe: Map<string, RegistrosPunto> } {
  const puntos: RegistrosPunto[] = []
  const puntoDe = new Map<string, RegistrosPunto>()
  for (const fecha of fechas) {
    const clave = tipo === "semana" ? fecha : inicioSemanaNomina(fecha)
    let punto = puntos.find(item => item.clave === clave)
    if (!punto) {
      punto = { clave, desde: fecha, hasta: fecha, valores: Array.from({ length: departamentos }, () => 0) }
      puntos.push(punto)
    }
    punto.hasta = fecha
    puntoDe.set(fecha, punto)
  }
  return { puntos, puntoDe }
}

function agrupar(tipo: TipoPeriodo, fechas: string[], todos: RegistroRow[], empleados: Map<string, EmpleadoRow>): RegistrosSemana {
  // Baja = ya no está en employees (al darse de baja se borra): no cuenta en la gráfica ni en Personal.
  const rows = todos.filter(row => empleados.has(row.numero_empleado))
  const porEmpleado = new Map<string, { cantidad: number; minutos: number }>()
  for (const row of rows) {
    const actual = porEmpleado.get(row.numero_empleado) ?? { cantidad: 0, minutos: 0 }
    porEmpleado.set(row.numero_empleado, { cantidad: actual.cantidad + row.cantidad, minutos: actual.minutos + (row.minutos ?? 0) })
  }

  const ordenados = [...porEmpleado].map(([numero, { cantidad, minutos }]) => {
    const empleado = empleados.get(numero)
    return {
      numero,
      nombre: empleado?.nombre?.trim() || "—",
      departamento: empleado?.departamento?.trim() || SIN_DEPARTAMENTO,
      cantidad,
      minutos,
    }
  }).sort((a, b) => b.cantidad - a.cantidad || a.nombre.localeCompare(b.nombre, "es-MX"))
  let posicion = 0
  const lista: RegistrosEmpleado[] = ordenados.map((empleado, index) => {
    if (index === 0 || empleado.cantidad !== ordenados[index - 1].cantidad) posicion++
    return { posicion, ...empleado }
  })

  const porDepartamento = new Map<string, number>()
  for (const empleado of lista) porDepartamento.set(empleado.departamento, (porDepartamento.get(empleado.departamento) ?? 0) + empleado.cantidad)
  const departamentos = [...porDepartamento]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es-MX"))
    .slice(0, TOP)
    .map(([nombre]) => nombre)

  const departamentoDe = new Map(lista.map(empleado => [empleado.numero, empleado.departamento]))
  const indice = new Map(departamentos.map((nombre, index) => [nombre, index]))
  const { puntos, puntoDe } = puntosDe(tipo, fechas, departamentos.length)
  for (const row of rows) {
    const index = indice.get(departamentoDe.get(row.numero_empleado) ?? "")
    const punto = puntoDe.get(fechaDe(row))
    if (index === undefined || !punto) continue
    punto.valores[index] += row.cantidad
  }

  return { puntos, departamentos, empleados: lista }
}

/** Primer mes ("YYYY-MM") con registros del tipo; null mientras carga o si no hay ninguno. */
export function usePrimerMesRegistros(config: RegistroPorDiaConfig): string | null {
  const [primerMes, setPrimerMes] = useState<string | null>(null)
  useEffect(() => {
    let activo = true
    supabase.from(config.tabla).select("mes").order("mes").limit(1).maybeSingle()
      .then(({ data, error }) => {
        if (!activo) return
        if (error) console.warn("No se pudo leer el primer mes con registros:", error)
        setPrimerMes((data as { mes: string } | null)?.mes ?? null)
      })
    return () => { activo = false }
  }, [config])
  return primerMes
}

/** Último día con registros (AAAA-MM-DD) que el usuario puede ver: undefined mientras se consulta, null sin datos. */
export function useUltimoDiaRegistros(config: RegistroPorDiaConfig): string | null | undefined {
  const [ultimo, setUltimo] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let activo = true
    supabase.from(config.tabla).select("mes, dia").order("mes", { ascending: false }).order("dia", { ascending: false }).limit(1).maybeSingle()
      .then(({ data, error }) => {
        if (!activo) return
        if (error) console.warn("No se pudo leer el último día con registros:", error)
        const fila = data as { mes: string; dia: number } | null
        setUltimo(fila ? `${fila.mes}-${String(fila.dia).padStart(2, "0")}` : null)
      })
    return () => { activo = false }
  }, [config])
  return ultimo
}

function estadoComparativo(anterior: number, actual: number): EstadoComparativo {
  if (anterior > 0 && actual === 0) return "corrigio"
  if (actual < anterior) return "bajo"
  if (actual === anterior) return "igual"
  if (anterior === 0) return "nuevo"
  return "subio"
}

function armarComparativo(
  actuales: RegistroRow[],
  anteriores: RegistroRow[],
  empleados: Map<string, EmpleadoRow>,
): { totalAnterior: number; comparativo: RegistrosComparativoEmpleado[] } {
  const mapaActual = new Map<string, number>()
  for (const row of actuales) {
    if (!empleados.has(row.numero_empleado)) continue
    mapaActual.set(row.numero_empleado, (mapaActual.get(row.numero_empleado) ?? 0) + row.cantidad)
  }
  const mapaAnterior = new Map<string, number>()
  let totalAnterior = 0
  for (const row of anteriores) {
    if (!empleados.has(row.numero_empleado)) continue
    mapaAnterior.set(row.numero_empleado, (mapaAnterior.get(row.numero_empleado) ?? 0) + row.cantidad)
    totalAnterior += row.cantidad
  }

  const numeros = new Set([...mapaActual.keys(), ...mapaAnterior.keys()])
  const ordenados = [...numeros]
    .map(numero => {
      const emp = empleados.get(numero)
      const actual = mapaActual.get(numero) ?? 0
      const anterior = mapaAnterior.get(numero) ?? 0
      return {
        numero,
        nombre: emp?.nombre?.trim() || "—",
        departamento: emp?.departamento?.trim() || SIN_DEPARTAMENTO,
        anterior,
        actual,
        diferencia: actual - anterior,
        estado: estadoComparativo(anterior, actual),
      }
    })
    .filter(item => item.actual > 0 || item.anterior > 0)
    .sort((a, b) => b.actual - a.actual || b.anterior - a.anterior || a.nombre.localeCompare(b.nombre, "es-MX"))

  let posicion = 0
  const comparativo: RegistrosComparativoEmpleado[] = ordenados.map((item, index) => {
    if (index === 0 || item.actual !== ordenados[index - 1].actual) posicion++
    return { posicion, ...item }
  })
  return { totalAnterior, comparativo }
}

/**
 * Registros por empleado y día (retardos, omisiones…) de una semana de nómina (`inicio` = jueves)
 * o de un mes calendario (`inicio` = día 1), por departamento; RLS limita las filas al alcance del usuario.
 */
/** `listo` en false: aún no se sabe qué periodo abrir; no consulta (se queda en carga). */
export function useRegistrosSemana(
  config: RegistroPorDiaConfig,
  tipo: TipoPeriodo,
  inicio: string,
  listo = true,
  comparar = false,
) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<RegistrosSemana | null>(null)
  const requestIdRef = useRef(0)

  // Solo cambia el estado después del primer await; `load` marca antes la carga.
  const leer = useCallback(async () => {
    const request = ++requestIdRef.current
    try {
      const fechas = fechasDe(tipo, inicio)
      const periodo = new Set(fechas)
      const inicioPrev = comparar
        ? (tipo === "semana" ? sumarDias(inicio, -7) : sumarMeses(inicio, -1))
        : null
      const fechasPrev = inicioPrev ? fechasDe(tipo, inicioPrev) : []
      const periodoPrev = new Set(fechasPrev)
      const meses = [...new Set([...fechas, ...fechasPrev].map(fecha => fecha.slice(0, 7)))]
      const todas = await fetchAllRows<RegistroRow>((from, to) =>
        supabase
          .from(config.tabla)
          .select(config.conMinutos ? "numero_empleado, mes, dia, cantidad, minutos" : "numero_empleado, mes, dia, cantidad")
          .in("mes", meses)
          .order("mes")
          .order("dia")
          .order("numero_empleado")
          .range(from, to),
      )
      const rows = todas.filter(row => periodo.has(fechaDe(row)))
      const rowsPrev = comparar ? todas.filter(row => periodoPrev.has(fechaDe(row))) : []
      const empleados = await cargarEmpleados([
        ...new Set([...rows, ...rowsPrev].map(row => row.numero_empleado)),
      ])
      if (request !== requestIdRef.current) return
      const base = agrupar(tipo, fechas, rows, empleados)
      setData(comparar ? { ...base, ...armarComparativo(rows, rowsPrev, empleados) } : base)
    } catch (err) {
      if (request !== requestIdRef.current) return
      setError(describeSupabaseError(err, `No se pudieron cargar ${textosRegistro(config).losPlural}`))
    } finally {
      if (request === requestIdRef.current) setLoading(false)
    }
  }, [config, tipo, inicio, comparar])

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    return leer()
  }, [leer])

  // Al cambiar de tabla o periodo, se vuelve a mostrar la carga (durante el render, sin efecto).
  const clave = `${config.tabla}|${tipo}|${inicio}|${comparar ? "cmp" : "std"}`
  const [cargadoPara, setCargadoPara] = useState(clave)
  if (cargadoPara !== clave) {
    setCargadoPara(clave)
    setLoading(true)
    setError(null)
  }
  useEffect(() => {
    if (!listo) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leer solo cambia el estado después de un await; el análisis no lo distingue.
    void leer()
    // Al desmontar o cambiar de periodo, la respuesta en curso se descarta (el contador vive en el ref).
    const requestId = requestIdRef
    return () => { requestId.current++ }
  }, [leer, listo])

  return { loading, error, data, refresh: load }
}
