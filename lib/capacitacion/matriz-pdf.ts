/**
 * Matriz de capacitación individual en PDF (tamaño carta, formato RG-REC-054).
 *
 * Mismo lenguaje editorial que los reportes de Seguridad e Higiene (lib/reportes-seguridad/pdf-base):
 * tinta sobre blanco, líneas finas horizontales, Inter como tipografía de impresión, logo recortado
 * y color reservado únicamente para alertas (reprobados).
 */
import type jsPDF from "jspdf"
import type { RowInput } from "jspdf-autotable"
import { getTipoCursoByName } from "@/lib/catalogo"
import { COMPANY_NAME } from "@/lib/constants/company"
import { deISO, hoyISO } from "@/lib/fechas"
import type { Employee, EmployeeProgress } from "@/lib/hooks"
import { PDF_FOOTER_LEFT, PDF_FOOTER_RIGHT } from "@/lib/pdf-footer"
import { PRINT_FONT_FAMILY, registerPrintFont } from "@/lib/print-font"

const PAGE = { width: 215.9, height: 279.4, margin: 16 } as const
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2
const TOP = 29
const BOTTOM = PAGE.height - 19

const COLOR = {
  ink: "#16191d",
  muted: "#5f6670",
  rule: "#d4d8de",
  alert: "#b42318",
} as const

const PT_TO_MM = 0.3528
const lineHeight = (sizePt: number, leading = 1.35) => sizePt * PT_TO_MM * leading
const FECHA_LARGA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" })

/** Logo de la empresa recortado a su caja útil para alinear con el margen izquierdo. */
async function logoRecortado(): Promise<{ data: string; proporcion: number } | null> {
  try {
    const response = await fetch("/logo-vino-plastic.png")
    if (!response.ok) return null
    const bitmap = await createImageBitmap(await response.blob())
    const canvas = document.createElement("canvas")
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext("2d")
    if (!context) {
      bitmap.close()
      return null
    }
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let [minX, minY, maxX, maxY] = [canvas.width, canvas.height, 0, 0]
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4
        const fondo = data[i + 3] < 20 || (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235)
        if (!fondo) {
          minX = Math.min(minX, x)
          minY = Math.min(minY, y)
          maxX = Math.max(maxX, x)
          maxY = Math.max(maxY, y)
        }
      }
    }
    bitmap.close()
    if (maxX <= minX || maxY <= minY) return null
    const recorte = document.createElement("canvas")
    recorte.width = maxX - minX + 1
    recorte.height = maxY - minY + 1
    recorte.getContext("2d")?.drawImage(canvas, minX, minY, recorte.width, recorte.height, 0, 0, recorte.width, recorte.height)
    return { data: recorte.toDataURL("image/png"), proporcion: recorte.width / recorte.height }
  } catch {
    return null
  }
}

function formatFechaCortaTabla(iso: string | null): string {
  if (!iso) return "-"
  const [anio, mes, dia] = iso.slice(0, 10).split("-")
  if (!anio || !mes || !dia) return iso
  return `${dia}/${mes}/${anio}`
}

/**
 * Genera y descarga la matriz de capacitación individual en PDF con formato editorial corporativo.
 */
export async function descargarMatrizPdf(employee: Employee, progress: EmployeeProgress): Promise<void> {
  const [{ default: JsPDF }, { default: autoTable }, logo] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    logoRecortado(),
  ])

  const doc = new JsPDF({ unit: "mm", format: "letter" })
  const hoy = hoyISO()
  const fechaTexto = FECHA_LARGA.format(deISO(hoy))
  const tituloDoc = employee.numero
    ? `Matriz de capacitación · ${employee.numero}`
    : `Matriz de capacitación · ${employee.nombre}`

  doc.setProperties({ title: tituloDoc, author: COMPANY_NAME, creator: COMPANY_NAME })
  doc.viewerPreferences({ DisplayDocTitle: true })
  await registerPrintFont(doc)

  const dibujarEncabezado = () => {
    if (logo) {
      const alto = 8.5
      doc.addImage(logo.data, "PNG", PAGE.margin, 10, alto * logo.proporcion, alto)
    }
    doc.setFont(PRINT_FONT_FAMILY, "bold").setFontSize(9).setTextColor(COLOR.ink)
    doc.text("Matriz de capacitación", PAGE.width - PAGE.margin, 13.5, { align: "right" })
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(8).setTextColor(COLOR.muted)
    doc.text(fechaTexto, PAGE.width - PAGE.margin, 18, { align: "right" })
    doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
    doc.line(PAGE.margin, 22.5, PAGE.width - PAGE.margin, 22.5)
  }

  dibujarEncabezado()
  let y = TOP

  // Nombre del colaborador (título principal)
  doc.setFont(PRINT_FONT_FAMILY, "bold").setFontSize(15).setTextColor(COLOR.ink)
  const lineasNombre: string[] = doc.splitTextToSize(employee.nombre, CONTENT_WIDTH)
  lineasNombre.forEach((linea, index) => {
    doc.text(linea, PAGE.margin, y + 4.5 + index * lineHeight(15, 1.2))
  })
  y += 4.5 + (lineasNombre.length - 1) * lineHeight(15, 1.2) + 5.5

  // Metadatos del colaborador en 3 columnas limpias (etiqueta muted arriba, valor ink abajo)
  const datos = [
    { label: "Número de empleado", value: employee.numero || "-", ancho: 36 },
    { label: "Puesto", value: employee.puesto || "-", ancho: 92 },
    { label: "Departamento", value: employee.departamento || "-", ancho: CONTENT_WIDTH - 128 },
  ]
  let xDato = PAGE.margin
  let altoBloque = 0
  for (const dato of datos) {
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(7.5).setTextColor(COLOR.muted)
    doc.text(dato.label, xDato, y)
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(9).setTextColor(COLOR.ink)
    const lineas: string[] = doc.splitTextToSize(dato.value, dato.ancho - 4)
    lineas.forEach((linea, i) => {
      doc.text(linea, xDato, y + lineHeight(7.5) + 0.8 + i * lineHeight(9))
    })
    altoBloque = Math.max(altoBloque, lineHeight(7.5) + lineas.length * lineHeight(9))
    xDato += dato.ancho
  }
  y += altoBloque + 6

  // Fila de cifras separadas por hairlines verticales (sin caja gris ni arcoíris)
  const avance = progress.totalRequired > 0
    ? `${Math.round((progress.aprobados / progress.totalRequired) * 100)}%`
    : "0%"
  const kpis = [
    { label: "Requeridos", value: progress.totalRequired, alerta: false },
    { label: "Aprobados", value: progress.aprobados, alerta: false },
    { label: "Reprobados", value: progress.reprobados, alerta: progress.reprobados > 0 },
    { label: "Pendientes", value: progress.pendientes, alerta: false },
    { label: "Avance", value: avance, alerta: false },
  ]
  const anchoKpi = CONTENT_WIDTH / kpis.length
  doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
  doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y)
  y += 3.5
  kpis.forEach((item, index) => {
    const x = PAGE.margin + anchoKpi * index
    if (index > 0) {
      doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
      doc.line(x, y, x, y + 13)
    }
    const pad = index > 0 ? 4 : 0
    doc.setFont(PRINT_FONT_FAMILY, "bold").setFontSize(16).setTextColor(item.alerta ? COLOR.alert : COLOR.ink)
    doc.text(String(item.value), x + pad, y + 6.5)
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(7.5).setTextColor(COLOR.muted)
    doc.text(item.label, x + pad, y + 11.5)
  })
  y += 16.5
  doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
  doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y)
  y += 8

  // Encabezado de sección de cursos
  doc.setFont(PRINT_FONT_FAMILY, "bold").setFontSize(10.5).setTextColor(COLOR.ink)
  doc.text("Cursos requeridos por puesto", PAGE.margin, y)
  y += 2.5
  doc.setDrawColor(COLOR.ink).setLineWidth(0.35)
  doc.line(PAGE.margin, y, PAGE.width - PAGE.margin, y)
  y += 2.5

  if (!progress.courses.length) {
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(9).setTextColor(COLOR.muted)
    doc.text(
      progress.positionFound ? "Este puesto no tiene cursos requeridos." : "El puesto no está registrado en el catálogo.",
      PAGE.margin,
      y + 6,
    )
  } else {
    // Una sola tabla ordenada por tipo y nombre: compacta, sin repetir encabezados ni títulos huérfanos.
    const ordenados = [...progress.courses].sort((a, b) => {
      const tipoA = a.course?.tipo || getTipoCursoByName(a.courseName)
      const tipoB = b.course?.tipo || getTipoCursoByName(b.courseName)
      return tipoA.localeCompare(tipoB, "es-MX") || a.courseName.localeCompare(b.courseName, "es-MX")
    })

    const filas: RowInput[] = ordenados.map(course => {
      const tipo = course.course?.tipo || getTipoCursoByName(course.courseName)
      const estatus = course.status === "aprobado"
        ? "Aprobado"
        : course.status === "reprobado"
          ? "Reprobado"
          : "Pendiente"
      return [
        course.courseName,
        tipo,
        estatus,
        course.calificacion !== null ? String(course.calificacion) : "-",
        formatFechaCortaTabla(course.fechaAplicacion),
      ]
    })

    autoTable(doc, {
      startY: y,
      head: [["Curso", "Tipo", "Estatus", "Calif.", "Fecha"]],
      body: filas,
      theme: "plain",
      margin: { left: PAGE.margin, right: PAGE.margin, top: TOP, bottom: PAGE.height - BOTTOM },
      styles: {
        font: PRINT_FONT_FAMILY,
        fontSize: 8.5,
        textColor: COLOR.ink,
        cellPadding: { top: 2.2, bottom: 2.2, left: 0, right: 2.5 },
        valign: "middle",
      },
      headStyles: {
        fontStyle: "bold",
        textColor: COLOR.muted,
        fontSize: 7.5,
        cellPadding: { top: 2, bottom: 2.2, left: 0, right: 2.5 },
      },
      columnStyles: {
        0: { cellWidth: 94 },
        1: { cellWidth: 28, textColor: COLOR.muted },
        2: { cellWidth: 24 },
        3: { cellWidth: 16, halign: "right" },
        4: { cellWidth: CONTENT_WIDTH - 162, halign: "right", cellPadding: { top: 2.2, bottom: 2.2, left: 0, right: 0 } },
      },
      didParseCell: data => {
        if (data.section === "head" && (data.column.index === 3 || data.column.index === 4)) {
          data.cell.styles.halign = "right"
          if (data.column.index === 4) data.cell.styles.cellPadding = { top: 2, bottom: 2.2, left: 0, right: 0 }
        }
        if (data.section === "body") {
          if (data.column.index === 2) {
            if (data.cell.raw === "Aprobado") {
              data.cell.styles.fontStyle = "bold"
              data.cell.styles.textColor = COLOR.ink
            } else if (data.cell.raw === "Reprobado") {
              data.cell.styles.fontStyle = "bold"
              data.cell.styles.textColor = COLOR.alert
            } else {
              data.cell.styles.textColor = COLOR.muted
            }
          } else if ((data.column.index === 3 || data.column.index === 4) && data.cell.raw === "-") {
            data.cell.styles.textColor = COLOR.muted
          }
        }
      },
      didDrawCell: data => {
        doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height)
      },
      willDrawPage: data => {
        if (data.pageNumber > 1) dibujarEncabezado()
      },
    })
  }

  // Pie de página corporativo en todas las hojas (control documental RG-REC-054 / RV.02 + paginación)
  const totalPaginas = doc.getNumberOfPages()
  for (let pagina = 1; pagina <= totalPaginas; pagina++) {
    doc.setPage(pagina)
    doc.setDrawColor(COLOR.rule).setLineWidth(0.2)
    doc.line(PAGE.margin, PAGE.height - 13, PAGE.width - PAGE.margin, PAGE.height - 13)
    doc.setFont(PRINT_FONT_FAMILY, "normal").setFontSize(7.5).setTextColor(COLOR.muted)
    doc.text(`${PDF_FOOTER_LEFT} · ${COMPANY_NAME}`, PAGE.margin, PAGE.height - 8.5)
    if (totalPaginas > 1) {
      doc.text(`Página ${pagina} de ${totalPaginas}`, PAGE.width / 2, PAGE.height - 8.5, { align: "center" })
    }
    doc.text(PDF_FOOTER_RIGHT, PAGE.width - PAGE.margin, PAGE.height - 8.5, { align: "right" })
  }

  const slug = (employee.numero || employee.nombre).trim().replace(/\s+/g, "_")
  doc.save(`matriz-capacitacion-${slug}-${hoy}.pdf`)
}
