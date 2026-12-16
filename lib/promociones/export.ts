import { addReportFooter } from "@/lib/pdf-footer"
import { PRINT_FONT_FAMILY, registerPrintFont } from "@/lib/print-font"
import type { EmpleadoPromocion, AptitudStatus } from "./types"
import { APTITUD_LABEL, getUnavailableCategoryLabel } from "./table-config"
import { calcularDesbloqueoExamen, formatMeses, isHabilitado } from "./utils"
import { getPromotionRowView } from "./table-view"

// ─── Paleta de marca ────────────────────────────────────────────────────────
// Derivada de --primary del tema (hsl 221 62% 55% ≈ azul corporativo).
const BRAND = {
    deep: [33, 64, 125] as [number, number, number], // banner
    accent: [69, 114, 211] as [number, number, number], // acentos
    ink: [17, 24, 39] as [number, number, number],
    sub: [100, 116, 139] as [number, number, number],
    line: [226, 232, 240] as [number, number, number],
    zebra: [247, 249, 252] as [number, number, number],
    ok: [22, 163, 74] as [number, number, number],
    bad: [220, 38, 38] as [number, number, number],
    warn: [249, 115, 22] as [number, number, number],
    neutral: [100, 116, 139] as [number, number, number],
    info: [3, 105, 161] as [number, number, number],
}

// Hex equivalentes para ExcelJS (ARGB)
const HEX = {
    deep: "FF21407D",
    accent: "FF4572D3",
    headerText: "FFFFFFFF",
    title: "FF111827",
    sub: "FF64748B",
    zebra: "FFF7F9FC",
    okFill: "FFE7F6EC",
    okText: "FF15803D",
    badFill: "FFFCE9E9",
    badText: "FFB91C1C",
    warnFill: "FFFDF3E3",
    warnText: "FFB45309",
    neutralFill: "FFEFF2F6",
    neutralText: "FF475569",
    infoFill: "FFEBF8FF",
    infoText: "FF0369A1",
    border: "FFE2E8F0",
}

export interface ExportMeta {
    filtros?: {
        busqueda?: string
        estado?: string
    }
}

interface Row {
    numero: string
    nombre: string
    puesto: string
    promocionA: string
    departamento: string
    seccion: string
    temporalidad: string
    cumpleTemp: boolean
    cursos: string
    cumpleCursos: boolean
    evaluacion: string
    cumpleEval: boolean
    examen: string
    cumpleExamen: boolean
    /** null: sin categoría para promover (Categoría A o sin categoría), como en la tabla. */
    estado: AptitudStatus | null
    estadoTexto: string
}

/** Mismos criterios que la tabla de Categorías (getPromotionRowView): solo se marca en rojo lo que no cumple. */
function buildRows(empleados: EmpleadoPromocion[]): Row[] {
    return empleados.map((e) => {
        const conCategoria = isHabilitado(e.puesto) || e.regla != null
        const v = getPromotionRowView(e)
        const regla = conCategoria ? v.regla : undefined
        const total = e.cursosRequeridos.length
        const estado = conCategoria ? v.aptitud : null
        const hasta = estado === "bloqueado_examen" ? calcularDesbloqueoExamen(e) : null

        return {
            numero: e.numero ?? "—",
            nombre: e.nombre,
            puesto: e.puesto,
            promocionA: regla?.promocionA ?? "—",
            departamento: e.departamento || "—",
            seccion: e.area || "—",
            temporalidad: regla ? `${formatMeses(v.meses)} (mín ${formatMeses(regla.minTemporalidadMeses)})` : "—",
            cumpleTemp: v.cumpleTemporalidad !== false,
            cursos: regla
                ? `${total > 0 ? `${v.porcentajeCompletado}% (${v.cursosCompletados}/${total})` : "—"} · mín ${regla.minPorcentajeCursos}%`
                : "—",
            cumpleCursos: v.cumpleCursos !== false,
            evaluacion: regla ? `${v.evaluacion?.calificacion ?? "—"} · mín ${regla.minCalificacionEvaluacion}` : "—",
            // Sin evaluación no cumple, igual que en la tabla.
            cumpleEval: !regla || v.cumpleEvaluacion === true,
            examen: regla?.minCalificacionExamen != null
                ? `${e.calificacionExamen ?? "—"} · mín ${regla.minCalificacionExamen}`
                : regla ? "No aplica" : "—",
            cumpleExamen: v.cumpleExamen !== false,
            estado,
            estadoTexto: estado
                ? hasta ? `${APTITUD_LABEL[estado]} hasta ${hasta.toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}` : APTITUD_LABEL[estado]
                : getUnavailableCategoryLabel(e.puesto),
        }
    })
}

function computeKpis(rows: Row[]) {
    const cuenta = (...estados: AptitudStatus[]) => rows.filter((r) => r.estado && estados.includes(r.estado)).length
    return {
        listos: cuenta("apto"),
        faltaExamen: cuenta("pendiente_examen", "examen_aplicado"),
        faltaEvaluacion: cuenta("pendiente"),
        noCumple: cuenta("no_apto"),
        penalizados: cuenta("bloqueado_examen"),
        conCategoria: rows.filter((r) => r.estado !== null).length,
    }
}

/** Tarjetas de totales: mismos estados que la tabla. */
function kpiCards(k: ReturnType<typeof computeKpis>) {
    return [
        { label: APTITUD_LABEL.apto, value: k.listos, tone: "ok" },
        { label: "Falta examen o calificación", value: k.faltaExamen, tone: "warn" },
        { label: APTITUD_LABEL.pendiente, value: k.faltaEvaluacion, tone: "neutral" },
        { label: APTITUD_LABEL.no_apto, value: k.noCumple, tone: "bad" },
        { label: APTITUD_LABEL.bloqueado_examen, value: k.penalizados, tone: "bad" },
    ] as const
}

const HEADERS = ["#", "Empleado", "Puesto actual", "Promoción a", "Departamento", "Sección", "Temporalidad", "Cursos", "Evaluación", "Examen", "Estado"]
const TITULO = "Reporte de Categorías"
const archivo = (ext: string) => `Reporte_Categorias_${new Date().toISOString().slice(0, 10)}.${ext}`

function statusRGB(s: AptitudStatus | null): [number, number, number] {
    if (s === "apto") return BRAND.ok
    if (s === "no_apto" || s === "bloqueado_examen") return BRAND.bad
    if (s === "pendiente_examen" || s === "examen_aplicado") return BRAND.warn
    if (s === "en_revision") return BRAND.info
    return BRAND.neutral
}

function fechaLarga(): string {
    return new Date().toLocaleDateString("es-MX", {
        day: "2-digit",
        month: "long",
        year: "numeric",
    })
}

function filtrosTexto(meta?: ExportMeta): string {
    const f = meta?.filtros
    if (!f) return "Todos los registros"
    const partes: string[] = []
    if (f.estado && f.estado !== "todos") partes.push(`Estado: ${APTITUD_LABEL[f.estado as AptitudStatus] ?? f.estado}`)
    if (f.busqueda) partes.push(`Búsqueda: "${f.busqueda}"`)
    return partes.length ? partes.join("  ·  ") : "Todos los registros"
}

// ════════════════════════════════════════════════════════════════════════════
//  PDF
// ════════════════════════════════════════════════════════════════════════════
export async function exportPromocionesPDF(empleados: EmpleadoPromocion[], meta?: ExportMeta) {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import("jspdf"),
        import("jspdf-autotable"),
    ])
    const rows = buildRows(empleados)
    const kpis = computeKpis(rows)
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
    await registerPrintFont(doc)
    const pageW = doc.internal.pageSize.getWidth()

    // ── Banner ──────────────────────────────────────────────────────────────
    doc.setFillColor(...BRAND.deep)
    doc.rect(0, 0, pageW, 26, "F")
    doc.setFillColor(...BRAND.accent)
    doc.rect(0, 26, pageW, 1.2, "F")

    doc.setTextColor(255, 255, 255)
    doc.setFont(PRINT_FONT_FAMILY, "bold")
    doc.setFontSize(17)
    doc.text(TITULO, 14, 13)
    doc.setFont(PRINT_FONT_FAMILY, "normal")
    doc.setFontSize(9.5)
    doc.setTextColor(210, 222, 245)
    doc.text("Viñoplastic · Planta Querétaro", 14, 20)

    doc.setFontSize(9)
    doc.setTextColor(225, 232, 245)
    doc.text(`Generado: ${fechaLarga()}`, pageW - 14, 13, { align: "right" })
    doc.text(`Registros: ${rows.length} · Con categoría: ${kpis.conCategoria}`, pageW - 14, 20, { align: "right" })

    // ── Línea de filtros ──────────────────────────────────────────────────────
    doc.setTextColor(...BRAND.sub)
    doc.setFontSize(8.5)
    doc.text(`Filtros: ${filtrosTexto(meta)}`, 14, 34)

    // ── Tarjetas KPI ──────────────────────────────────────────────────────────
    const cards = kpiCards(kpis).map((c) => ({ ...c, color: BRAND[c.tone] }))
    const cardY = 38
    const cardH = 16
    const gap = 4
    const cardW = (pageW - 28 - gap * (cards.length - 1)) / cards.length
    cards.forEach((c, i) => {
        const x = 14 + i * (cardW + gap)
        doc.setFillColor(250, 251, 253)
        doc.setDrawColor(...BRAND.line)
        doc.roundedRect(x, cardY, cardW, cardH, 2, 2, "FD")
        doc.setFillColor(...c.color)
        doc.roundedRect(x, cardY, 1.6, cardH, 0.8, 0.8, "F")
        doc.setTextColor(...c.color)
        doc.setFont(PRINT_FONT_FAMILY, "bold")
        doc.setFontSize(15)
        doc.text(String(c.value), x + 6, cardY + 8)
        doc.setTextColor(...BRAND.sub)
        doc.setFont(PRINT_FONT_FAMILY, "normal")
        doc.setFontSize(7.5)
        doc.text(c.label.toUpperCase(), x + 6, cardY + 13)
    })

    // ── Tabla ────────────────────────────────────────────────────────────────
    autoTable(doc, {
        startY: cardY + cardH + 6,
        head: [HEADERS],
        body: rows.map((r) => [
            r.numero,
            r.nombre,
            r.puesto,
            r.promocionA,
            r.departamento,
            r.seccion,
            r.temporalidad,
            r.cursos,
            r.evaluacion,
            r.examen,
            r.estadoTexto,
        ]),
        theme: "grid",
        headStyles: {
            fillColor: BRAND.deep,
            textColor: [255, 255, 255],
            fontStyle: "bold",
            fontSize: 8,
            halign: "left",
            cellPadding: { top: 2.5, bottom: 2.5, left: 2, right: 2 },
        },
        styles: {
            font: PRINT_FONT_FAMILY,
            fontSize: 7.5,
            cellPadding: 2,
            textColor: BRAND.ink,
            lineColor: BRAND.line,
            lineWidth: 0.1,
            overflow: "linebreak",
            valign: "middle",
        },
        alternateRowStyles: { fillColor: BRAND.zebra },
        margin: { left: 14, right: 14 },
        columnStyles: {
            0: { cellWidth: 10, halign: "center" },
            1: { cellWidth: 36, fontStyle: "bold" },
            2: { cellWidth: 28 },
            3: { cellWidth: 28 },
            4: { cellWidth: 22 },
            5: { cellWidth: 22 },
            6: { cellWidth: 27 },
            7: { cellWidth: 28 },
            8: { cellWidth: 17, halign: "center" },
            9: { cellWidth: 16, halign: "center" },
            10: { cellWidth: 25, halign: "center", fontStyle: "bold" },
        },
        didParseCell: (data) => {
            if (data.section !== "body") return
            const r = rows[data.row.index]
            const col = data.column.index
            if (col === 6 && !r.cumpleTemp) data.cell.styles.textColor = BRAND.bad
            if (col === 7 && !r.cumpleCursos) data.cell.styles.textColor = BRAND.bad
            if (col === 8 && !r.cumpleEval) data.cell.styles.textColor = BRAND.bad
            if (col === 9 && !r.cumpleExamen) data.cell.styles.textColor = BRAND.bad
            if (col === 10) {
                const rgb = statusRGB(r.estado)
                data.cell.styles.textColor = rgb
            }
        },
        didDrawPage: () => {
            const page = doc.getNumberOfPages()
            doc.setFontSize(8)
            doc.setTextColor(...BRAND.sub)
            doc.text(`Página ${page}`, pageW / 2, doc.internal.pageSize.getHeight() - 8, { align: "center" })
        },
    })

    addReportFooter(doc)
    doc.save(archivo("pdf"))
}

// ════════════════════════════════════════════════════════════════════════════
//  Excel
// ════════════════════════════════════════════════════════════════════════════
export async function exportPromocionesExcel(empleados: EmpleadoPromocion[], meta?: ExportMeta) {
    const ExcelJS = await import("exceljs")
    // @ts-expect-error - file-saver no trae tipos en este proyecto
    const { saveAs } = await import("file-saver")

    const rows = buildRows(empleados)
    const kpis = computeKpis(rows)

    const wb = new ExcelJS.Workbook()
    wb.creator = "Viñoplastic · Planta Querétaro"
    wb.created = new Date()
    const ws = wb.addWorksheet("Categorías", {
        views: [{ state: "frozen", ySplit: 8 }],
        pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    })

    const COLS = HEADERS.length
    const lastCol = String.fromCharCode(64 + COLS) // "K"

    // ── Título ────────────────────────────────────────────────────────────────
    ws.mergeCells(`A1:${lastCol}1`)
    const t = ws.getCell("A1")
    t.value = TITULO
    t.font = { name: "Calibri", size: 18, bold: true, color: { argb: HEX.headerText } }
    t.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEX.deep } }
    ws.getRow(1).height = 30

    ws.mergeCells(`A2:${lastCol}2`)
    const s = ws.getCell("A2")
    s.value = `Viñoplastic · Planta Querétaro    —    Generado: ${fechaLarga()}    —    Registros: ${rows.length} · Con categoría: ${kpis.conCategoria}`
    s.font = { name: "Calibri", size: 10, color: { argb: "FFD2DEF5" } }
    s.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
    s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEX.accent } }
    ws.getRow(2).height = 18

    ws.mergeCells(`A3:${lastCol}3`)
    const f = ws.getCell("A3")
    f.value = `Filtros: ${filtrosTexto(meta)}`
    f.font = { name: "Calibri", size: 9, color: { argb: HEX.sub } }
    f.alignment = { vertical: "middle", horizontal: "left", indent: 1 }

    // ── KPIs (fila 5) ───────────────────────────────────────────────────────────
    const kpiDefs: Array<[string, number, string, string]> = kpiCards(kpis).map((c) => [c.label, c.value, HEX[`${c.tone}Fill`], HEX[`${c.tone}Text`]])
    // Cada KPI ocupa 2 columnas (label+valor), distribuidos en A5:J6
    kpiDefs.forEach((k, i) => {
        const c1 = String.fromCharCode(65 + i * 2)
        const c2 = String.fromCharCode(66 + i * 2)
        ws.mergeCells(`${c1}5:${c2}5`)
        ws.mergeCells(`${c1}6:${c2}6`)
        const valCell = ws.getCell(`${c1}5`)
        valCell.value = k[1]
        valCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: k[3] } }
        valCell.alignment = { vertical: "middle", horizontal: "center" }
        valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: k[2] } }
        const labCell = ws.getCell(`${c1}6`)
        labCell.value = k[0].toUpperCase()
        labCell.font = { name: "Calibri", size: 8, bold: true, color: { argb: k[3] } }
        labCell.alignment = { vertical: "middle", horizontal: "center" }
        labCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: k[2] } }
    })
    ws.getRow(5).height = 24
    ws.getRow(6).height = 14

    // ── Encabezado de tabla (fila 8) ──────────────────────────────────────────
    const headerRow = ws.getRow(8)
    HEADERS.forEach((h, i) => {
        const cell = headerRow.getCell(i + 1)
        cell.value = h
        cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: HEX.headerText } }
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEX.deep } }
        cell.alignment = { vertical: "middle", horizontal: i === 0 ? "center" : "left", indent: i === 0 ? 0 : 1 }
        cell.border = {
            bottom: { style: "thin", color: { argb: HEX.accent } },
        }
    })
    headerRow.height = 22

    // ── Filas de datos ──────────────────────────────────────────────────────────
    const border = {
        bottom: { style: "thin" as const, color: { argb: HEX.border } },
    }
    rows.forEach((r, idx) => {
        const row = ws.getRow(9 + idx)
        const values = [
            r.numero,
            r.nombre,
            r.puesto,
            r.promocionA,
            r.departamento,
            r.seccion,
            r.temporalidad,
            r.cursos,
            r.evaluacion,
            r.examen,
            r.estadoTexto,
        ]
        values.forEach((v, c) => {
            const cell = row.getCell(c + 1)
            cell.value = v
            cell.font = { name: "Calibri", size: 10, color: { argb: HEX.title } }
            cell.alignment = {
                vertical: "middle",
                horizontal: c === 0 || c >= 8 ? "center" : "left",
                indent: c === 0 || c >= 8 ? 0 : 1,
                wrapText: c === 1 || c === 2,
            }
            cell.border = border
            if (idx % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEX.zebra } }
        })
        row.getCell(2).font = { name: "Calibri", size: 10, bold: true, color: { argb: HEX.title } }

        // Texto rojo en criterios no cumplidos
        const flag = (col: number, ok: boolean) => {
            if (!ok) row.getCell(col).font = { name: "Calibri", size: 10, bold: true, color: { argb: HEX.badText } }
        }
        flag(7, r.cumpleTemp)
        flag(8, r.cumpleCursos)
        flag(9, r.cumpleEval)
        flag(10, r.cumpleExamen)

        // Estado con relleno y texto de color (badge)
        const estadoCell = row.getCell(11)
        const map: Record<AptitudStatus, [string, string]> = {
            apto: [HEX.okFill, HEX.okText],
            no_apto: [HEX.badFill, HEX.badText],
            pendiente: [HEX.neutralFill, HEX.neutralText],
            pendiente_examen: [HEX.warnFill, HEX.warnText],
            examen_aplicado: [HEX.warnFill, HEX.warnText],
            en_revision: [HEX.infoFill, HEX.infoText],
            bloqueado_examen: [HEX.badFill, HEX.badText],
        }
        const [fill, text] = r.estado ? map[r.estado] : [HEX.neutralFill, HEX.neutralText]
        estadoCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } }
        estadoCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: text } }
        row.height = 18
    })

    // ── Anchos + autofiltro ───────────────────────────────────────────────────
    const widths = [6, 30, 26, 22, 20, 20, 26, 24, 16, 14, 22]
    widths.forEach((w, i) => {
        ws.getColumn(i + 1).width = w
    })
    ws.autoFilter = { from: { row: 8, column: 1 }, to: { row: 8, column: COLS } }

    const buffer = await wb.xlsx.writeBuffer()
    saveAs(
        new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        archivo("xlsx"),
    )
}
