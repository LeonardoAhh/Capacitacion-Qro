import { deISO } from "@/lib/fechas"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import type { PlantillaOcupada } from "@/lib/catalogos/plantilla-autorizada"

export interface Vacante extends PlantillaOcupada {
  faltanPlantilla: number
  faltanRespaldo: number
  total: number
}

/**
 * Cobertura de un puesto en su área, como en rys sin Starlite: los empleados cubren primero la
 * plantilla autorizada y lo que sobra, el respaldo.
 */
export function coberturaDe(fila: PlantillaOcupada): Vacante {
  const faltanPlantilla = Math.max(0, fila.autorizados - fila.ocupados)
  const faltanRespaldo = Math.max(0, fila.respaldo - Math.max(0, fila.ocupados - fila.autorizados))
  return { ...fila, faltanPlantilla, faltanRespaldo, total: faltanPlantilla + faltanRespaldo }
}

/** Puestos con falta de cobertura. */
export function calcularVacantes(filas: PlantillaOcupada[]): Vacante[] {
  return filas
    .map(coberturaDe)
    .filter(fila => fila.total > 0)
    .sort((a, b) =>
      a.departamento.localeCompare(b.departamento, "es") || a.area.name.localeCompare(b.area.name, "es") || a.puesto.localeCompare(b.puesto, "es"))
}

const cuantas = (n: number) => `${n} ${n === 1 ? "vacante" : "vacantes"}`

/** Texto para WhatsApp: un bloque por puesto con sus vacantes por área, como el reporte de rys. */
export function reporteVacantes(vacantes: Vacante[], hoy: string): string {
  const total = vacantes.reduce((suma, v) => suma + v.total, 0)
  const fecha = deISO(hoy).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" })
  const encabezado = ["*Vacantes abiertas*", `*Actualización: ${fecha}*`, `*Total: ${cuantas(total)}*`]
  if (vacantes.length === 0) return [...encabezado, "", "Sin vacantes pendientes."].join("\n")

  const porPuesto = new Map<string, Map<string, number>>()
  for (const v of vacantes) {
    const areas = porPuesto.get(v.puesto) ?? new Map<string, number>()
    areas.set(v.area.name, (areas.get(v.area.name) ?? 0) + v.total)
    porPuesto.set(v.puesto, areas)
  }
  const bloques = [...porPuesto].sort(([a], [b]) => a.localeCompare(b, "es")).map(([puesto, areas]) =>
    [`*${nombrePropio(puesto)}*`, ...[...areas].map(([area, n]) => `• ${nombrePropio(area)}: *${cuantas(n)}*`)].join("\n"))
  return [...encabezado, "", bloques.join("\n\n")].join("\n")
}
