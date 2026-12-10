"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase/client"
import { leerMetas, type Metas } from "@/lib/metas"
import type { DiaMes } from "@/lib/temporada-navidad"
import { recordado, recordar } from "@/lib/reclutamiento/memoria"

/** Regla de un día festivo: fecha fija o "n-ésimo día de la semana del mes". */
export type ReglaFestivo = { label: string; mes: number } & ({ dia: number } | { dia_semana: number; ocurrencia: number })

/** Metas, umbrales y listas de Reclutamiento, más las metas de los otros tableros (tabla parametros_reclutamiento). */
export interface ParametrosReclutamiento extends Metas {
  meta_ausentismo: number
  area_alerta: number
  area_critica: number
  retencion_favorable: number
  dias_anticipacion: number
  politica_ausencias: string[]
  meta_pauta: number
  meta_pauta_reclutador: number
  fuente_pauta: string
  fuentes: string[]
  festivos: ReglaFestivo[]
  eficiencia_meta_dias: number
  eficiencia_alta: number
  eficiencia_media: number
  navidad_inicio: DiaMes
  navidad_fin: DiaMes
}

export type ClaveParametro = keyof ParametrosReclutamiento

/** Cómo se edita cada valor en Catálogos › Parámetros. */
export type TipoParametro = "porcentaje" | "dias" | "numero" | "fuente" | "lista" | "festivos" | "dia_mes"

export interface DefinicionParametro {
  clave: ClaveParametro
  nombre: string
  /** Dónde se usa, para la columna de la tabla y agrupar. */
  uso: "Reporte diario" | "Indicadores" | "Vacaciones y permisos" | "Candidatos" | "Capacitación" | "Seguridad" | "Kanban" | "Acceso"
  descripcion: string
  tipo: TipoParametro
}

/** Orden y textos de la pantalla de parámetros; las claves son las de la tabla en la base. */
export const DEFINICIONES: readonly DefinicionParametro[] = [
  { clave: "meta_ausentismo", nombre: "Meta de ausentismo", uso: "Reporte diario", tipo: "porcentaje",
    descripcion: "Arriba de este % el mes o el día se marca en ámbar; arriba del doble, en rojo." },
  { clave: "area_alerta", nombre: "Alerta por área", uso: "Reporte diario", tipo: "porcentaje",
    descripcion: "En el detalle de un día, un área con más incidencias que este % se marca en ámbar." },
  { clave: "area_critica", nombre: "Crítico por área", uso: "Reporte diario", tipo: "porcentaje",
    descripcion: "En el detalle de un día, un área con más incidencias que este % se marca en rojo." },
  { clave: "festivos", nombre: "Días festivos", uso: "Reporte diario", tipo: "festivos",
    descripcion: "Se marcan en el calendario del reporte." },
  { clave: "retencion_favorable", nombre: "Retención favorable", uso: "Indicadores", tipo: "porcentaje",
    descripcion: "Desde este % de contratados que siguen activos, el reclutador sale en Favorable." },
  { clave: "eficiencia_meta_dias", nombre: "Meta de permanencia", uso: "Indicadores", tipo: "dias",
    descripcion: "Días que se espera que dure una contratación; la eficiencia de una baja es cuánto llegó de esta meta." },
  { clave: "eficiencia_alta", nombre: "Eficiencia buena", uso: "Indicadores", tipo: "porcentaje",
    descripcion: "Desde este % la eficiencia de una baja sale en verde." },
  { clave: "eficiencia_media", nombre: "Eficiencia regular", uso: "Indicadores", tipo: "porcentaje",
    descripcion: "Desde este % sale en ámbar; abajo, en rojo." },
  { clave: "meta_pauta", nombre: "Meta de Pauta del equipo", uso: "Indicadores", tipo: "numero",
    descripcion: "Contrataciones de Pauta por semana que se esperan del equipo." },
  { clave: "meta_pauta_reclutador", nombre: "Meta de Pauta por reclutador", uso: "Indicadores", tipo: "numero",
    descripcion: "Contrataciones de Pauta por semana que se esperan de cada reclutador." },
  { clave: "dias_anticipacion", nombre: "Anticipación de vacaciones", uso: "Vacaciones y permisos", tipo: "dias",
    descripcion: "Con menos días, la solicitud se envía como excepción de anticipación." },
  { clave: "politica_ausencias", nombre: "Política de ausencias", uso: "Vacaciones y permisos", tipo: "lista",
    descripcion: "Se lee al solicitar. {dias} se cambia por los días de anticipación." },
  { clave: "fuentes", nombre: "Fuentes de candidatos", uso: "Candidatos", tipo: "lista",
    descripcion: "Opciones de Fuente al registrar un candidato." },
  { clave: "fuente_pauta", nombre: "Fuente que cuenta como Pauta", uso: "Candidatos", tipo: "fuente",
    descripcion: "Los candidatos de esta fuente cuentan para la meta de Pauta." },
  { clave: "meta_capacitacion", nombre: "Meta de cumplimiento", uso: "Capacitación", tipo: "porcentaje",
    descripcion: "% de cursos aprobados que se espera de cada departamento; desde aquí sale en verde." },
  { clave: "alerta_capacitacion", nombre: "Alerta de cumplimiento", uso: "Capacitación", tipo: "porcentaje",
    descripcion: "Debajo de la meta, desde este % sale en ámbar; abajo, en rojo." },
  { clave: "meta_rg", nombre: "Meta de RG", uso: "Capacitación", tipo: "porcentaje",
    descripcion: "% de cumplimiento de RG por trimestre; desde aquí sale en verde." },
  { clave: "meta_incidentes_mes", nombre: "Meta de accidentes", uso: "Seguridad", tipo: "numero",
    descripcion: "Accidentes al mes como máximo." },
  { clave: "limite_en_progreso", nombre: "Límite en progreso", uso: "Kanban", tipo: "numero",
    descripcion: "Tarjetas en progreso por persona; desde aquí se sugiere cerrar alguna." },
  { clave: "navidad_inicio", nombre: "Inicio de temporada navideña", uso: "Acceso", tipo: "dia_mes",
    descripcion: "Desde este día la pantalla de acceso se ve navideña para todos." },
  { clave: "navidad_fin", nombre: "Fin de temporada navideña", uso: "Acceso", tipo: "dia_mes",
    descripcion: "Último día navideño de la pantalla de acceso; puede ser del año siguiente." },
]

const CLAVES: readonly ClaveParametro[] = DEFINICIONES.map(d => d.clave)

/**
 * Problema de un valor antes de guardarlo, o null. Revisa también que no choque con los demás:
 * la alerta por área menor que el crítico, la eficiencia regular menor que la buena y la fuente de
 * Pauta dentro de las fuentes.
 */
export function validarParametro<C extends ClaveParametro>(clave: C, valor: ParametrosReclutamiento[C], actuales: ParametrosReclutamiento): string | null {
  const def = DEFINICIONES.find(d => d.clave === clave)!
  if (def.tipo === "porcentaje" || def.tipo === "dias" || def.tipo === "numero") {
    const n = valor as number
    if (!Number.isFinite(n) || n < 0) return "Escribe un número de 0 en adelante"
    if (def.tipo === "porcentaje" && n > 100) return "El porcentaje no puede pasar de 100"
    if (def.tipo !== "porcentaje" && !Number.isInteger(n)) return "Escribe un número entero"
    if (def.tipo === "dias" && n === 0) return "Escribe al menos 1 día"
    if ((clave === "meta_incidentes_mes" || clave === "limite_en_progreso") && n === 0) return "Escribe al menos 1"
  }
  const con = { ...actuales, [clave]: valor }
  if (con.area_alerta >= con.area_critica) return "La alerta por área debe ser menor que el crítico"
  if (con.eficiencia_media >= con.eficiencia_alta) return "La eficiencia regular debe ser menor que la buena"
  if (con.alerta_capacitacion >= con.meta_capacitacion) return "La alerta de cumplimiento debe ser menor que la meta"
  if (def.tipo === "lista") {
    const lista = valor as string[]
    if (lista.length === 0) return "Agrega al menos un renglón"
    if (new Set(lista.map(t => t.toLocaleUpperCase("es-MX"))).size !== lista.length) return "Hay renglones repetidos"
  }
  if (!con.fuentes.some(f => f.toLocaleUpperCase("es-MX") === con.fuente_pauta.toLocaleUpperCase("es-MX"))) {
    return clave === "fuentes" ? `La lista debe incluir "${con.fuente_pauta}", la fuente de Pauta` : "Elige una de las fuentes de candidatos"
  }
  if (def.tipo === "dia_mes") {
    const { mes, dia } = valor as DiaMes
    // 2024 fue bisiesto: así el 29 de febrero también es válido.
    const ultimo = new Date(Date.UTC(2024, mes, 0)).getUTCDate()
    if (!Number.isInteger(dia) || dia < 1 || dia > ultimo) return `El día debe ser de 1 a ${ultimo}`
  }
  if (def.tipo === "festivos") {
    for (const regla of valor as ReglaFestivo[]) {
      if (!regla.label.trim()) return "Cada festivo necesita nombre"
      if ("dia" in regla && (regla.dia < 1 || regla.dia > 31)) return `${regla.label}: el día debe ser de 1 a 31`
    }
  }
  return null
}

/** Guarda un parámetro (solo dev) y hace que la siguiente lectura traiga el valor nuevo. */
export async function guardarParametro<C extends ClaveParametro>(clave: C, valor: ParametrosReclutamiento[C]): Promise<void> {
  const { data, error } = await supabase.from("parametros_reclutamiento").update({ valor }).eq("clave", clave).select("clave")
  if (error) throw error
  if (!data?.length) throw new Error("No puedes editar los parámetros")
  enCurso = null
  metasEnCurso = null
}

// Una lectura por sesión del navegador: cambian poco.
let enCurso: Promise<ParametrosReclutamiento> | null = null

export function cargarParametrosReclutamiento(): Promise<ParametrosReclutamiento> {
  enCurso ??= (async () => {
    const { data, error } = await supabase.from("parametros_reclutamiento").select("clave, valor")
    if (error) {
      enCurso = null
      throw error
    }
    const valores = new Map((data ?? []).map(fila => [fila.clave as string, fila.valor as unknown]))
    const faltan = CLAVES.filter(clave => !valores.has(clave))
    if (faltan.length) {
      enCurso = null
      throw new Error(`Faltan parámetros de Reclutamiento en la base: ${faltan.join(", ")}`)
    }
    return Object.fromEntries(CLAVES.map(clave => [clave, valores.get(clave)])) as unknown as ParametrosReclutamiento
  })()
  return enCurso
}

let metasEnCurso: Promise<Metas> | null = null

/** Metas de los tableros, para cualquier cuenta; una lectura por sesión del navegador. */
export function cargarMetas(): Promise<Metas> {
  metasEnCurso ??= leerMetas(supabase).catch(err => {
    metasEnCurso = null
    throw err
  })
  return metasEnCurso
}

/** Parámetros de Reclutamiento; null mientras cargan. Si fallan, `error` dice por qué. */
export function useParametrosReclutamiento() {
  const [parametros, setParametros] = useState<ParametrosReclutamiento | null>(() => recordado("parametros"))
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let activo = true
    cargarParametrosReclutamiento()
      .then(valores => { if (activo) setParametros(recordar("parametros", valores)) })
      .catch(err => {
        console.error("No se pudieron cargar los parámetros de Reclutamiento:", err)
        if (activo) setError(err instanceof Error ? err.message : "No se pudieron cargar los parámetros de Reclutamiento")
      })
    return () => { activo = false }
  }, [])
  return { parametros, error }
}
