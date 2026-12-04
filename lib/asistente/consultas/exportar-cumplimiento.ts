import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import {
  cargarAvanceEvaluaciones,
  departamentoDe,
  filtrarAvance,
  fisicoPorRecibir,
  pendienteDeEntrega,
} from "./cumplimiento-evaluaciones"

const ESTADO = { auto: "ENTREGADA", manual: "ENTREGA MANUAL", pendiente: "PENDIENTE", no_aplica: "NO APLICA" } as const

/**
 * Cumplimiento de evaluaciones del periodo vigente, una fila por persona: lo mismo que responde el
 * asistente, listo para Excel o PDF. Pendientes primero, luego por departamento y nombre.
 */
export async function exportarCumplimientoEvaluaciones(
  supabase: SupabaseClient,
  params: { modalidad: string; departamento: string; evaluador: string; soloPendientes: boolean },
  hoyIso: string,
) {
  const avance = await cargarAvanceEvaluaciones(supabase, params.modalidad === "mensuales" ? "mensuales" : "semestrales")
  const { personas } = filtrarAvance(avance, params.departamento, params.evaluador)
  const lista = params.soloPendientes ? personas.filter(p => pendienteDeEntrega(p) || fisicoPorRecibir(p)) : personas

  const filas = [...lista].sort((a, b) =>
    Number(pendienteDeEntrega(b)) - Number(pendienteDeEntrega(a)) ||
    departamentoDe(a).localeCompare(departamentoDe(b), "es") ||
    a.nombre.localeCompare(b.nombre, "es"))

  const pendientes = lista.filter(pendienteDeEntrega).length
  const filtros = [
    params.departamento && `DEPARTAMENTO: ${params.departamento.toUpperCase()}`,
    params.evaluador && `EVALUADOR: ${params.evaluador.toUpperCase()}`,
    params.soloPendientes && "SOLO PENDIENTES",
  ].filter(Boolean).join(" · ")

  return {
    filename: `cumplimiento-evaluaciones-${avance.periodo.replace(/\s+/g, "-").toLowerCase()}-${hoyIso}`,
    title: `CUMPLIMIENTO DE EVALUACIONES · ${avance.periodo}`,
    subtitle: [`FECHA: ${hoyIso}`, `PERSONAS: ${lista.length}`, `PENDIENTES: ${pendientes}`, filtros].filter(Boolean).join(" · "),
    columns: [
      { key: "numero", header: "NO.", width: 9 },
      { key: "nombre", header: "NOMBRE", width: 30 },
      { key: "departamento", header: "DEPARTAMENTO", width: 20 },
      { key: "puesto", header: "PUESTO", width: 22 },
      { key: "evaluador", header: "EVALUADOR", width: 26 },
      { key: "estado", header: "ESTADO", width: 16 },
      { key: "calificacion", header: "CALIF.", width: 8 },
      { key: "fisico", header: "FÍSICO", width: 11 },
    ],
    rows: filas.map(p => ({
      numero: p.numero,
      nombre: p.nombre,
      departamento: departamentoDe(p),
      puesto: p.puesto ?? "",
      // Quien firmó si ya está guardada; si no, los responsables de su departamento (sin la propia persona).
      evaluador: p.evaluadorNombre ?? avance.responsablesDe(departamentoDe(p)).filter(n => avance.evaluaA(n, p)).join(", "),
      estado: ESTADO[p.estatus],
      calificacion: p.calificacionFinal ?? "",
      fisico: p.estatus === "auto" ? (p.fisicoEntregado ? "RECIBIDO" : "PENDIENTE") : "",
    })),
  }
}
