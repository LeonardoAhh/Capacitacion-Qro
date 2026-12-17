import type { DatosExportacionAsistente } from "@/app/api/asistente/exportar/route"
import type { AsistenteExportacion } from "./conocimiento"
import { PRINT_FONT_FAMILY, registerPrintFont } from "@/lib/print-font"

/**
 * Reportes oficiales de Reports (/ehs/reportes): mismos generadores y mismos datos que esa
 * página, así el PDF es idéntico (diseño, fotos de evidencia y de cierre, nombre del archivo).
 */
async function descargarReporteOficial(spec: AsistenteExportacion): Promise<void> {
  const lunes = String(spec.params.lunes ?? "")
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lunes)) throw new Error("No se reconoció la semana")
  // El asistente descarga por semana; la página también ofrece por mes.
  const periodo = { tipo: "semana", inicio: lunes } as const

  if (spec.report === "accidentes_oficial") {
    const [{ cargarAccidentes }, { crearReporteAccidentes, nombreArchivoAccidentes }] = await Promise.all([
      import("@/lib/salud-ocupacional"),
      import("@/lib/reportes-seguridad/accidentes-pdf"),
    ])
    const doc = await crearReporteAccidentes(await cargarAccidentes(), periodo)
    doc.save(nombreArchivoAccidentes(periodo))
    return
  }

  const [{ loadFindings }, { isFindingOverdue }, { crearReporteSafeWalk, nombreArchivoSafeWalk }, { sumarDias }] = await Promise.all([
    import("@/components/content/safety-home/findings-data"),
    import("@/components/content/safety-home/finding-constraints"),
    import("@/lib/reportes-seguridad/safe-walk-pdf"),
    import("@/lib/fechas"),
  ])
  const filtro = String(spec.params.filtro ?? "todos")
  const hallazgos = await loadFindings({ desde: lunes, hasta: sumarDias(lunes, 6) })
  const filtrados = filtro === "todos"
    ? hallazgos
    : hallazgos.filter(hallazgo => filtro === "vencidos" ? isFindingOverdue(hallazgo) : hallazgo.status === filtro)
  const doc = await crearReporteSafeWalk(filtrados, periodo)
  doc.save(nombreArchivoSafeWalk(periodo))
}

/**
 * Reportes de Capacitación de las acciones rápidas (Auditoría, Formato IT, Reporte general y
 * Categorías): mismas lecturas y mismos generadores, así el archivo es idéntico.
 */
async function descargarReporteCapacitacion(spec: AsistenteExportacion): Promise<void> {
  if (spec.report === "reporte_categorias") {
    const [{ loadPromociones }, { exportPromocionesExcel, exportPromocionesPDF }, { ordenarPorCategoria }] = await Promise.all([
      import("@/lib/hooks/usePromociones"),
      import("@/lib/promociones/export"),
      import("@/lib/promociones/utils"),
    ])
    const lista = ordenarPorCategoria(await loadPromociones())
    if (lista.length === 0) throw new Error("No hay categorías para descargar")
    const meta = { filtros: { busqueda: "", estado: "todos" } }
    if (spec.format === "excel") await exportPromocionesExcel(lista, meta)
    else await exportPromocionesPDF(lista, meta)
    return
  }

  const capacitacion = await import("@/lib/hooks/useCapacitacion")
  const courses = await capacitacion.fetchCoursesBase()

  if (spec.report === "reporte_capacitacion") {
    const [positions, positionCourses, employees, empCourses, { downloadExcelReport }] = await Promise.all([
      capacitacion.fetchPositionsBase(),
      capacitacion.fetchAllPositionCoursesBase(courses),
      capacitacion.fetchEmployeesBase(),
      capacitacion.fetchAllEmployeeCoursesBase(courses),
      import("@/lib/capacitacion/excel"),
    ])
    await downloadExcelReport({ courses, positions, positionCourses, employees, empCourses })
    return
  }

  const curso = courses.find(item => item.id === spec.params.course_id)
  if (!curso) throw new Error("Ese curso ya no está en el catálogo.")
  const [employees, empCourses, oficiales] = await Promise.all([
    capacitacion.fetchEmployeesBase(),
    capacitacion.fetchAllEmployeeCoursesBase(courses),
    import("@/lib/capacitacion/reportes-oficiales"),
  ])

  if (spec.report === "auditoria_curso") {
    const filas = oficiales.filasAuditoria(curso, { employees, empCourses })
    if (filas.length === 0) throw new Error("Nadie ha tomado ese curso todavía.")
    await oficiales.descargarExcelAuditoria(filas, curso.name)
    return
  }

  const fecha = String(spec.params.fecha ?? "")
  const filas = oficiales.filasIt(oficiales.registrosDelCurso(curso, empCourses), employees, fecha)
  if (filas.length === 0) throw new Error("Ese curso no tiene registros ese día")
  await oficiales.descargarExcelIt(filas, String(spec.params.codigo ?? ""), curso.name)
}

const REPORTES_CAPACITACION = new Set(["auditoria_curso", "formato_it", "reporte_capacitacion", "reporte_categorias"])

export async function descargarExportacionAsistente(spec: AsistenteExportacion): Promise<void> {
  if (spec.report === "safe_walk_oficial" || spec.report === "accidentes_oficial") {
    await descargarReporteOficial(spec)
    return
  }
  if (REPORTES_CAPACITACION.has(spec.report)) {
    await descargarReporteCapacitacion(spec)
    return
  }
  const res = await fetch("/api/asistente/exportar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ report: spec.report, params: spec.params }),
  })
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(err.error || "No se pudo preparar la descarga.")
  }

  const data = (await res.json()) as DatosExportacionAsistente

  if (spec.format === "excel") {
    const ExcelJS = await import("exceljs")
    // @ts-expect-error file-saver carece de tipos en el paquete
    const { saveAs } = await import("file-saver")
    const workbook = new ExcelJS.Workbook()
    const sheet = workbook.addWorksheet("Reporte", {
      views: [{ state: "frozen", ySplit: 3 }],
    })

    sheet.mergeCells(1, 1, 1, data.columns.length)
    const titleCell = sheet.getCell(1, 1)
    titleCell.value = data.title
    titleCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF1D1D1F" } }

    sheet.mergeCells(2, 1, 2, data.columns.length)
    const subCell = sheet.getCell(2, 1)
    subCell.value = data.subtitle
    subCell.font = { name: "Calibri", size: 10, color: { argb: "FF56565B" } }

    const headerRow = sheet.getRow(3)
    data.columns.forEach((col, idx) => {
      const cell = headerRow.getCell(idx + 1)
      cell.value = col.header
      cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1D1D1F" } }
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEBEBE9" } }
      cell.border = {
        top: { style: "thin", color: { argb: "FFCDCDC9" } },
        bottom: { style: "thin", color: { argb: "FFCDCDC9" } },
      }
      sheet.getColumn(idx + 1).width = col.width
    })

    for (const item of data.rows) {
      const rowValues = data.columns.map(c => item[c.key] ?? "")
      const added = sheet.addRow(rowValues)
      added.font = { name: "Calibri", size: 10, color: { argb: "FF1D1D1F" } }
    }

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    saveAs(blob, `${data.filename}.xlsx`)
    return
  }

  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ])

  const landscape = data.columns.length >= 6
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "letter" })
  let fontName = "helvetica"
  try {
    await registerPrintFont(doc)
    fontName = PRINT_FONT_FAMILY
  } catch {
    // Respaldo con fuente base si no responde la estática.
  }

  doc.setFont(fontName, "bold")
  doc.setFontSize(12)
  doc.setTextColor("#16191d")
  doc.text(data.title, 14, 15)

  doc.setFont(fontName, "normal")
  doc.setFontSize(8.5)
  doc.setTextColor("#5f6670")
  doc.text(data.subtitle, 14, 20.5)

  autoTable(doc, {
    startY: 25,
    margin: { left: 14, right: 14, bottom: 14 },
    head: [data.columns.map(c => c.header)],
    body: data.rows.map(r => data.columns.map(c => String(r[c.key] ?? ""))),
    styles: {
      font: fontName,
      fontSize: 8,
      textColor: "#16191d",
      cellPadding: 2.2,
      lineColor: "#d4d8de",
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: "#f1f3f5",
      textColor: "#16191d",
      fontStyle: "bold",
    },
    alternateRowStyles: {
      fillColor: "#fafafb",
    },
  })

  doc.save(`${data.filename}.pdf`)
}
