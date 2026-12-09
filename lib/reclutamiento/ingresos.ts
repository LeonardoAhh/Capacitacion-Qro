/**
 * Ingresos de la semana (Reclutamiento › Rutas): formatos impresos de credencial y contratos y la
 * asignación de ruta de quienes ingresan, como /forms de rys. Sin React ni Supabase.
 */
import { COMPANY_CITY, COMPANY_LEGAL_NAME, COMPANY_PARK, COMPANY_PHONES, COMPANY_STREET } from "@/lib/constants/company"
import { deISO, inicioSemana, semanaIso, sumarDias } from "@/lib/fechas"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { llave, turnoDe, type CatalogoRutas } from "./rutas"

export interface EmpleadoIngreso {
  numero: string | null
  nombre: string
  puesto: string | null
  fecha_ingreso: string
  turno: string | null
  clave_horario: string | null
  ruta: string | null
  parada: string | null
}

export const COLUMNAS_INGRESO = "numero, nombre, puesto, fecha_ingreso, turno, clave_horario, ruta, parada"

/** Textos fijos de los formatos impresos, tal como en rys. */
export const FORMATOS_INGRESO = {
  empresa: COMPANY_LEGAL_NAME,
  lugar: COMPANY_CITY,
  domicilio: `${COMPANY_STREET}, ${COMPANY_PARK}, Tel: ${COMPANY_PHONES}`,
  credencial: {
    titulo: "RESPONSIVA DE ENTREGA DE CREDENCIAL DE TABAJADOR",
    introduccion: "Por medio de la presente carta responsiva, en virtud de que ingreso a laborar a esta empresa Viñoplastic Inyección S.A DE C.V declaro que asumo la responsabilidad del resguardo y uso adecuado de mi credencial como trabajador de esta empresa:",
    parrafos: [
      "Reconozco que esta credencial se encuentra bajo mi cuidado y custodia. Acepto utilizarla de manera adecuada y responsable, garantizando su buen estado durante mi relación laboral con la empresa.",
      "Asimismo, me comprometo a devolver la credencial en la misma condición en que lo recibí, salvo el desgaste normal por el uso ordinario. Seré responsable de cualquier daño, pérdida o robo que pueda ocurrir durante el tiempo en que esté a mi cargo.",
      "Me comprometo a notificar de inmediato cualquier incidencia o problema que afecte a la empresa.",
      "La presente carta tiene validez a partir de la fecha de firma y hasta la finalización de mi relación laboral, lo que ocurra primero.",
    ],
    enterados: "Firmamos de enterados y recibida la credencial",
    codigo: "RG-REC-052",
    revision: "REV.0",
    primeraHoja: 12,
    siguientesHojas: 30,
  },
  contratos: {
    constancia: "Por medio de la presente se hace constar que se han entregado con esta fecha, la copia del contrato firmado por ambas partes (Empleado y Empleador) de los ingresos de la semana",
    porHoja: 9,
  },
} as const

/** Turno del empleado según su clave de horario (o el de Plantilla si la clave no está). */
export const turnoIngreso = (empleado: EmpleadoIngreso, catalogo: Pick<CatalogoRutas, "claves">) =>
  turnoDe({ clave_horario: empleado.clave_horario, turnoPlantilla: empleado.turno }, catalogo)

/** El turno 5 y el mixto no usan transporte de personal. */
export const usaTransporte = (turno: string) => turno !== "5" && llave(turno) !== "MIXTO"

/** "Semana 50 · 7 – 13 dic 2026" de la semana (lunes a domingo) que empieza en `lunes`. */
export function etiquetaSemana(lunes: string): string {
  const { semana, anio } = semanaIso(lunes)
  const dia = (iso: string, mes: boolean) =>
    deISO(iso).toLocaleDateString("es-MX", mes ? { day: "numeric", month: "short" } : { day: "numeric" }).replace(".", "")
  const domingo = sumarDias(lunes, 6)
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7)
  return `Semana ${semana} · ${dia(lunes, !mismoMes)} – ${dia(domingo, true)} ${anio}`
}

/** Lunes de las semanas con ingresos y la actual, de la más reciente a la más antigua. */
export function semanasConIngresos(empleados: EmpleadoIngreso[], hoy: string): string[] {
  return [...new Set([inicioSemana(hoy), ...empleados.map(e => inicioSemana(e.fecha_ingreso))])].sort().reverse()
}

export const fechaLarga = (iso: string) =>
  deISO(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })

/** Texto para WhatsApp con la ruta y parada de quienes ingresan, por fecha; sin turno 5 ni mixto. */
export function reporteAsignacionRuta(empleados: EmpleadoIngreso[], catalogo: Pick<CatalogoRutas, "claves">): string {
  const conTransporte = empleados.filter(e => usaTransporte(turnoIngreso(e, catalogo)))
  if (conTransporte.length === 0) return "Sin ingresos que usen transporte."
  const porFecha = new Map<string, EmpleadoIngreso[]>()
  for (const e of conTransporte) porFecha.set(e.fecha_ingreso, [...(porFecha.get(e.fecha_ingreso) ?? []), e])
  return [...porFecha].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, lista]) => [
    `*Asignación de ruta · ${fechaLarga(fecha)}*`,
    ...lista.map(e => {
      const turno = turnoIngreso(e, catalogo)
      return `• ${e.numero ? `${e.numero} ` : ""}${nombrePropio(e.nombre)} · Turno ${turno || "sin dato"} · ${e.ruta ?? "Sin ruta"} · ${e.parada ? nombrePropio(e.parada) : "Sin parada"}`
    }),
  ].join("\n")).join("\n\n")
}
