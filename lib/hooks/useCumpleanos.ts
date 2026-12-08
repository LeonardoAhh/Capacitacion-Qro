"use client"

import { useState, useEffect, useCallback } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"

export interface CumpleanosEntry {
  id: string
  tabla: "employees" | "nuevo_ingreso"
  numero: string | null
  nombre: string
  departamento: string | null
  area: string | null
  email: string | null
  fecha_nacimiento: string
  edad: number
  diasParaCumpleanios: number
  fechaCumpleanios: string
  yaEnviado: boolean
}

export interface CumpleanosData {
  hoy: CumpleanosEntry[]
  estaSemana: CumpleanosEntry[]
  esteMes: CumpleanosEntry[]
  proximamente: CumpleanosEntry[]
  todos: CumpleanosEntry[]
  sinFecha: CumpleanosEntry[]
}

const EMPTY: CumpleanosData = { hoy: [], estaSemana: [], esteMes: [], proximamente: [], todos: [], sinFecha: [] }

function proximoCumple(
  fechaNacimiento: string,
  hoy: Date,
): { fechaCumpleanios: string; diasParaCumpleanios: number; edad: number } {
  const [birthY, birthM, birthD] = fechaNacimiento.split("-").map(Number)
  const anoActual = hoy.getFullYear()
  const edad = anoActual - birthY

  let cumpleEsteAno = new Date(anoActual, birthM - 1, birthD)
  const hoyMedianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  let diasRestantes = Math.round((cumpleEsteAno.getTime() - hoyMedianoche.getTime()) / 86400000)

  if (diasRestantes < 0) {
    cumpleEsteAno = new Date(anoActual + 1, birthM - 1, birthD)
    diasRestantes = Math.round((cumpleEsteAno.getTime() - hoyMedianoche.getTime()) / 86400000)
  }

  const pad = (n: number) => String(n).padStart(2, "0")
  const fechaISO = `${cumpleEsteAno.getFullYear()}-${pad(cumpleEsteAno.getMonth() + 1)}-${pad(cumpleEsteAno.getDate())}`

  return { fechaCumpleanios: fechaISO, diasParaCumpleanios: diasRestantes, edad }
}

/** Persona con fecha de nacimiento, de planta (`employees`) o de nuevo ingreso. */
interface RegistroCumple {
  id: string
  numero: string | null
  nombre: string
  departamento: string | null
  area: string | null
  email: string | null
  fecha_nacimiento: string | null
  cumple_enviado_year: number | null
  tabla: "employees" | "nuevo_ingreso"
  tipo_contrato?: string | null
}

async function obtenerCumpleanos(dias: number): Promise<CumpleanosData> {
  const [{ data: planta, error: errP }, { data: nuevos, error: errN }] = await Promise.all([
    supabase.from("employees").select("id, numero, nombre, departamento, area, email, fecha_nacimiento, cumple_enviado_year"),
    supabase.from("nuevo_ingreso").select("id, numero, nombre, departamento, area, email, fecha_nacimiento, cumple_enviado_year, tipo_contrato"),
  ])

  if (errP) throw new Error(errP.message)
  if (errN) throw new Error(errN.message)

  const hoy = new Date()
  const anoActual = hoy.getFullYear()
  const mapa = new Map<string, RegistroCumple>()
  const sinNumero: RegistroCumple[] = []

  for (const e of (planta ?? [])) {
    const reg: RegistroCumple = { ...e, tabla: "employees" }
    if (!reg.numero) sinNumero.push(reg)
    else mapa.set(reg.numero, reg)
  }

  for (const e of (nuevos ?? [])) {
    const reg: RegistroCumple = { ...e, tabla: "nuevo_ingreso" }
    if (!reg.numero) { sinNumero.push(reg); continue }
    
    const existente = mapa.get(reg.numero)
    if (!existente) {
      mapa.set(reg.numero, reg)
      continue
    }
    if (reg.tipo_contrato !== "Indeterminado") {
      if (!reg.email && existente.email) reg.email = existente.email
      if (!reg.fecha_nacimiento && existente.fecha_nacimiento) reg.fecha_nacimiento = existente.fecha_nacimiento
      mapa.set(reg.numero, reg)
    } else {
      if (!existente.email && reg.email) existente.email = reg.email
    }
  }

  const todosRaw = [...mapa.values(), ...sinNumero]
  const resultado: CumpleanosEntry[] = []
  const sinFecha: CumpleanosEntry[] = []

  for (const r of todosRaw) {
    if (!r.fecha_nacimiento) {
      sinFecha.push({
        id: r.id,
        tabla: r.tabla,
        numero: r.numero,
        nombre: r.nombre,
        departamento: r.departamento,
        area: r.area,
        email: r.email,
        fecha_nacimiento: "",
        edad: 0,
        diasParaCumpleanios: Number.POSITIVE_INFINITY,
        fechaCumpleanios: "",
        yaEnviado: false,
      })
      continue
    }
    const { fechaCumpleanios, diasParaCumpleanios, edad } = proximoCumple(r.fecha_nacimiento, hoy)
    if (diasParaCumpleanios < 0 || diasParaCumpleanios > dias) continue

    resultado.push({
      id: r.id,
      tabla: r.tabla,
      numero: r.numero,
      nombre: r.nombre,
      departamento: r.departamento,
      area: r.area,
      email: r.email,
      fecha_nacimiento: r.fecha_nacimiento,
      edad,
      diasParaCumpleanios,
      fechaCumpleanios,
      yaEnviado: r.cumple_enviado_year === anoActual,
    })
  }

  resultado.sort((a, b) => a.diasParaCumpleanios - b.diasParaCumpleanios)
  sinFecha.sort((a, b) => {
    const numA = a.numero ? Number.parseInt(a.numero, 10) : Number.NEGATIVE_INFINITY
    const numB = b.numero ? Number.parseInt(b.numero, 10) : Number.NEGATIVE_INFINITY
    if (numA !== numB) return numB - numA
    return a.nombre.localeCompare(b.nombre, "es")
  })

  return {
    hoy:          resultado.filter((e) => e.diasParaCumpleanios === 0),
    estaSemana:   resultado.filter((e) => e.diasParaCumpleanios >= 1  && e.diasParaCumpleanios <= 7),
    esteMes:      resultado.filter((e) => e.diasParaCumpleanios >= 8  && e.diasParaCumpleanios <= 30),
    proximamente: resultado.filter((e) => e.diasParaCumpleanios >= 31 && e.diasParaCumpleanios <= 90),
    todos:        resultado,
    sinFecha,
  }
}

export function useCumpleanos(dias = 90) {
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState<string | null>(null)
  const [data, setData]     = useState<CumpleanosData>(EMPTY)

  // El estado se actualiza en los callbacks de la promesa, después de responder.
  const leer = useCallback(() =>
    obtenerCumpleanos(dias).then(
      (resultado) => { setData(resultado); setError(null) },
      (err: unknown) => {
        setError(describeSupabaseError(err, "No se pudieron cargar los cumpleaños"))
        setData(EMPTY)
      },
    ).finally(() => setLoading(false)), [dias])

  // Refresco en segundo plano sin volver a mostrar skeletons sobre la tabla actual.
  const cargar = useCallback(() => {
    setError(null)
    return leer()
  }, [leer])

  // Al cambiar los días, se vuelve a mostrar la carga (durante el render, sin efecto).
  const [cargadoPara, setCargadoPara] = useState(dias)
  if (cargadoPara !== dias) {
    setCargadoPara(dias)
    setLoading(true)
    setError(null)
  }
  useEffect(() => { void leer() }, [leer])

  return { loading, error, ...data, recargar: cargar }
}
