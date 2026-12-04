import type { DatosExportacionAsistente } from "@/app/api/asistente/exportar/route"
import type { AsistenteExportacion } from "./conocimiento"
import { PRINT_FONT_FAMILY, registerPrintFont } from "@/lib/print-font"

export async function descargarExportacionAsistente(spec: AsistenteExportacion): Promise<void> {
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
