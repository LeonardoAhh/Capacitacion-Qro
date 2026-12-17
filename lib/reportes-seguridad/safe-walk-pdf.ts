/**
 * Reporte de Safe Walk por semana o por mes para dirección, gerencia y jefaturas: cifras del periodo,
 * hallazgos por departamento y el detalle de cada hallazgo con sus fotos y su cierre.
 */
import type jsPDF from "jspdf"
import type { FindingPreview } from "@/components/content/safety-home/finding-constraints"
import { FINDING_DEADLINES, findingDueDate, isFindingOverdue } from "@/components/content/safety-home/finding-constraints"
import { isPdfPath } from "@/components/content/safety-home/finding-file-types"
import { hoyISO, isoATexto } from "@/lib/fechas"
import {
  altoRegistroCompacto, cederTurno, crearReporte, encabezadoCompacto, etiqueta, fechaLarga, fotos, parrafo, precargarFotos,
  PROPORCION_FOTO_PDF, seccion, separador, subseccion, tabla, textosPeriodo, titulo, type PeriodoReporte,
} from "./pdf-base"

/** En español: el reporte lo leen dirección, gerencia y jefaturas (Safe Walk en el sistema). */
export const SAFE_WALK_MODULO = "Recorridos de seguridad"

export function nombreArchivoSafeWalk(periodo: PeriodoReporte) {
  return `recorridos-de-seguridad-${textosPeriodo(periodo).archivo}.pdf`
}

const fechaOrdenable = (fecha: string) => fecha.split("/").reverse().join("")

/** Hallazgos del periodo, del más antiguo al más reciente (como sucedieron). */
const ordenar = (hallazgos: FindingPreview[]) =>
  [...hallazgos].sort((a, b) => fechaOrdenable(a.date).localeCompare(fechaOrdenable(b.date)))

/** Prioridad por plazo: Corrección inmediata primero; sin plazo, al final. */
const prioridad = (hallazgo: FindingPreview) => {
  const indice = hallazgo.deadline ? FINDING_DEADLINES.indexOf(hallazgo.deadline) : -1
  return indice === -1 ? FINDING_DEADLINES.length : indice
}

/**
 * Detalle por departamento (cada jefe encuentra lo suyo junto), en orden alfabético; dentro, lo
 * más urgente primero y luego por fecha. Un hallazgo de varios departamentos va en el primero.
 */
function porDepartamento(lista: FindingPreview[]): [string, FindingPreview[]][] {
  const grupos = new Map<string, FindingPreview[]>()
  for (const hallazgo of lista) {
    const departamento = hallazgo.areas[0] ?? "Sin departamento"
    const grupo = grupos.get(departamento)
    if (grupo) grupo.push(hallazgo)
    else grupos.set(departamento, [hallazgo])
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es-MX"))
    .map(([departamento, hallazgos]) => [departamento, [...hallazgos].sort((a, b) =>
      prioridad(a) - prioridad(b) || fechaOrdenable(a.date).localeCompare(fechaOrdenable(b.date)))])
}

/** Plazo legible; si vence el mismo día que se detectó (inmediato) no repite la fecha. */
function textoPlazo(hallazgo: FindingPreview) {
  if (!hallazgo.deadline) return "Sin plazo"
  const limite = findingDueDate(hallazgo)
  return limite && isoATexto(limite) !== hallazgo.date ? `${hallazgo.deadline}, vence ${isoATexto(limite)}` : hallazgo.deadline
}

/** Avance para la pantalla: primero se descargan las fotos y luego se arma hallazgo por hallazgo. */
export type AvanceReporte = { fase: "fotos" | "armando"; hechas: number; total: number }

/** Fotos de cierre que se dibujan (los PDF de cierre solo se mencionan). */
const fotosDeCierre = (hallazgo: FindingPreview) =>
  hallazgo.completionEvidencePaths
    .map((path, i) => ({ path, url: hallazgo.completionEvidences?.[i] ?? "" }))
    .filter(item => item.url && !isPdfPath(item.path))
    .map(item => item.url)

export async function crearReporteSafeWalk(
  hallazgos: FindingPreview[],
  periodo: PeriodoReporte,
  onAvance?: (avance: AvanceReporte) => void,
): Promise<jsPDF> {
  const textos = textosPeriodo(periodo)
  const lista = ordenar(hallazgos)
  // Todas las fotos se descargan antes, varias a la vez, en lugar de una tanda por hallazgo.
  const precargadas = await precargarFotos(
    lista.flatMap(hallazgo => [...(hallazgo.evidences ?? []), ...fotosDeCierre(hallazgo)]),
    PROPORCION_FOTO_PDF,
    (hechas, total) => onAvance?.({ fase: "fotos", hechas, total }),
  )
  const reporte = await crearReporte({ modulo: SAFE_WALK_MODULO, periodo })

  // El periodo va en el encabezado de cada página; aquí solo cuándo se generó.
  titulo(reporte, `Reporte ${textos.adjetivo} de recorridos de seguridad`, [`Generado el ${fechaLarga(hoyISO())}`])

  if (lista.length === 0) {
    parrafo(reporte, `No se registraron hallazgos ${textos.este}.`, { color: "muted" })
    return reporte.finalizar()
  }

  // Resumen del periodo por departamento; un hallazgo compartido cuenta en cada uno de sus departamentos.
  const departamentos = [...new Set(lista.flatMap(hallazgo => hallazgo.areas))].sort((a, b) => a.localeCompare(b, "es-MX"))
  seccion(reporte, "Por departamento")
  tabla(reporte,
    [{ titulo: "Departamento" }, { titulo: "Abiertos", numerica: true }, { titulo: "En seguimiento", numerica: true },
      { titulo: "Cerrados", numerica: true }, { titulo: "Vencidos", numerica: true }],
    departamentos.map(departamento => {
      const suyos = lista.filter(hallazgo => hallazgo.areas.includes(departamento))
      const contar = (estado: FindingPreview["status"]) => String(suyos.filter(hallazgo => hallazgo.status === estado).length)
      return [departamento, contar("Abierto"), contar("En seguimiento"), contar("Cerrado"), String(suyos.filter(hallazgo => isFindingOverdue(hallazgo)).length)]
    }),
  )

  seccion(reporte, "Detalle de hallazgos")
  let numero = 0
  let hechos = 0
  for (const [departamento, hallazgos] of porDepartamento(lista)) {
    const registros = hallazgos.map(hallazgo => {
      const vencido = isFindingOverdue(hallazgo)
      const fotosCierre = fotosDeCierre(hallazgo)
      return {
        hallazgo,
        fotosCierre,
        pdfsCierre: hallazgo.completionEvidencePaths.filter(path => isPdfPath(path)).length,
        registro: {
          titulo: `${++numero}. ${hallazgo.title}`,
          marca: vencido ? "Vencido" : hallazgo.status,
          marcaAlerta: vencido,
          // Una línea: dónde, quién, cuándo y para cuándo.
          meta: [hallazgo.areas.join(", "), hallazgo.responsibles.join(", "), hallazgo.date, textoPlazo(hallazgo)].join(" · "),
          texto: hallazgo.description,
          grupos: [
            { etiqueta: "Evidencia", fotos: hallazgo.evidences?.length ?? 0 },
            { etiqueta: "Cierre", fotos: fotosCierre.length },
          ],
        },
      }
    })
    subseccion(reporte, departamento, hallazgos.length === 1 ? "1 hallazgo" : `${hallazgos.length} hallazgos`,
      registros[0] ? altoRegistroCompacto(reporte, registros[0].registro) : 0)

    for (const { hallazgo, fotosCierre, pdfsCierre, registro } of registros) {
      onAvance?.({ fase: "armando", hechas: hechos++, total: lista.length })
      await cederTurno()
      encabezadoCompacto(reporte, registro)
      parrafo(reporte, hallazgo.description)

      if (hallazgo.evidences?.length) {
        etiqueta(reporte, "Evidencia")
        await fotos(reporte, hallazgo.evidences, precargadas)
      }

      // Cierre: las fotos van en la rejilla; los PDF no se pueden incrustar y se indica que existen.
      if (fotosCierre.length || pdfsCierre) {
        etiqueta(reporte, "Cierre")
        if (fotosCierre.length) await fotos(reporte, fotosCierre, precargadas)
        if (pdfsCierre) {
          parrafo(reporte, pdfsCierre === 1 ? "Incluye 1 documento PDF de cierre, disponible en el sistema." : `Incluye ${pdfsCierre} documentos PDF de cierre, disponibles en el sistema.`, { size: 8.5, color: "muted" })
        }
      }
      separador(reporte)
    }
  }
  onAvance?.({ fase: "armando", hechas: lista.length, total: lista.length })

  return reporte.finalizar()
}
