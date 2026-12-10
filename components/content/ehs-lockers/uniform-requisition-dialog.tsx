"use client"

import { useMemo, useState } from "react"
import { createPortal } from "react-dom"
import { Plus, Printer, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import type { TipoDesempeno } from "@/lib/catalogos/desempeno"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import {
  compareNumericText,
  poolForMotivo,
  resolveShirtRule,
  STOCK_POOL_LABELS,
  uniformSkuKey,
  type EmployeeUniformSize,
  type LockerEmployee,
  type UniformDeliveryRow,
  type UniformDepartmentRule,
  type UniformGender,
  type UniformStockPool,
  type UniformStockRow,
} from "./lockers-data"
import { computeUniformEntitlement } from "./uniform-entitlement"
import styles from "./uniform-requisition-print.module.css"

const FOLIO_STORAGE_KEY = "ehs-requisition-last-folio"
const IVA_RATE = 0.16
const MIN_PRINT_ROWS = 10

type RequisitionSource = "pendientes" | "stock_minimo"
type RazonSocial = "vinoplastic" | "jose_vinolas"
type RequisitionMotivo =
  | "desgaste_normal"
  | "consumo_normal"
  | "solicitado_cliente"
  | "uso_inadecuado"
  | "consumo_adicional"
  | "otro"
  | "nuevo_proyecto"
  | "stock"

interface RequisitionLine {
  id: string
  cantidad: string
  unidad: "pza" | "par"
  clave: string
  descripcion: string
  costoUnitario: string
}

interface SizeBreakdownRow {
  inventario: UniformStockPool
  articulo: string
  tipo: string
  color: string
  genero: UniformGender
  talla: string
  cantidad: number
}

interface QuoteEntry {
  numero: string
  fecha: string
  proveedor: string
}

export interface UniformRequisitionDialogProps {
  open: boolean
  onClose: () => void
  employees: LockerEmployee[]
  sizes: EmployeeUniformSize[]
  stock: UniformStockRow[]
  deliveries: UniformDeliveryRow[]
  departmentRules: UniformDepartmentRule[]
  tipoPorPuesto: Record<string, TipoDesempeno>
}

const PASOS = ["Stock y partidas", "Datos de la requisición"] as const

const MOTIVO_OPTIONS: readonly { id: RequisitionMotivo; label: string }[] = [
  { id: "desgaste_normal", label: "Desgaste normal" },
  { id: "consumo_normal", label: "Consumo normal" },
  { id: "solicitado_cliente", label: "Solicitado por cliente*" },
  { id: "uso_inadecuado", label: "Uso inadecuado" },
  { id: "consumo_adicional", label: "Consumo adicional" },
  { id: "otro", label: "Otro" },
  { id: "nuevo_proyecto", label: "Nuevo Proyecto" },
  { id: "stock", label: "Stock" },
]

const CURRENCY_FORMAT = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const UNIT_COST_FORMAT = new Intl.NumberFormat("es-MX", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const PRINT_DATE_FORMAT = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const PRINT_TIME_FORMAT = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
})

function readNextFolio(): string {
  try {
    const raw = window.localStorage.getItem(FOLIO_STORAGE_KEY)
    const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN
    if (Number.isInteger(parsed) && parsed > 0) return String(parsed + 1)
  } catch {
    // Sin localStorage disponible.
  }
  return "1"
}

function saveLastFolio(folioNum: string) {
  const parsed = Number.parseInt(folioNum.trim(), 10)
  if (!Number.isInteger(parsed) || parsed <= 0) return
  try {
    window.localStorage.setItem(FOLIO_STORAGE_KEY, String(parsed))
  } catch {
    // Sin localStorage disponible.
  }
}

function parsePositiveNumber(raw: string): number {
  const n = Number(raw.replace(/,/g, "").trim())
  return Number.isFinite(n) && n > 0 ? n : 0
}

function nextLineId(): string {
  return `line-${Math.random().toString(36).slice(2, 9)}`
}

function buildRequisitionSuggestions(
  source: RequisitionSource,
  pool: UniformStockPool,
  employees: LockerEmployee[],
  sizes: EmployeeUniformSize[],
  stock: UniformStockRow[],
  deliveries: UniformDeliveryRow[],
  departmentRules: UniformDepartmentRule[],
  tipoPorPuesto: Record<string, TipoDesempeno>,
): {
  lines: RequisitionLine[]
  breakdown: SizeBreakdownRow[]
  skippedIncomplete: number
} {
  const breakdownMap = new Map<string, SizeBreakdownRow>()
  let skippedIncomplete = 0

  if (source === "stock_minimo") {
    for (const row of stock) {
      const deficit = row.minimo - row.cantidad
      if (row.inventario !== pool || deficit <= 0) continue
      const key = uniformSkuKey(row.inventario, row.articulo, row.talla, row.tipo, row.color, row.genero)
      const prev = breakdownMap.get(key)
      if (prev) {
        prev.cantidad += deficit
      } else {
        breakdownMap.set(key, {
          inventario: row.inventario,
          articulo: row.articulo,
          tipo: row.tipo,
          color: row.color,
          genero: row.genero,
          talla: row.talla,
          cantidad: deficit,
        })
      }
    }
  } else {
    const sizeByEmployee = new Map<string, EmployeeUniformSize>()
    for (const s of sizes) sizeByEmployee.set(s.employee_id, s)

    const deliveriesByEmployee = new Map<string, UniformDeliveryRow[]>()
    for (const d of deliveries) {
      if (!d.employee_id) continue
      const list = deliveriesByEmployee.get(d.employee_id) ?? []
      list.push(d)
      deliveriesByEmployee.set(d.employee_id, list)
    }

    const stockQtyByKey = new Map<string, number>()
    for (const row of stock) {
      const key = uniformSkuKey(row.inventario, row.articulo, row.talla, row.tipo, row.color, row.genero)
      stockQtyByKey.set(key, (stockQtyByKey.get(key) ?? 0) + row.cantidad)
    }

    const grossMap = new Map<string, SizeBreakdownRow>()
    for (const emp of employees) {
      const size = sizeByEmployee.get(emp.id)
      const entitlement = computeUniformEntitlement(
        emp.fecha_ingreso,
        deliveriesByEmployee.get(emp.id) ?? [],
        size?.ultima_entrega ?? null,
      )
      // Una requisición por stock: solo cuenta a quien le toca del stock elegido.
      if (entitlement.status !== "pendiente" || poolForMotivo(entitlement.cycleKind) !== pool) continue
      const shirtRule = resolveShirtRule(
        emp.departamento,
        departmentRules,
        emp.puesto,
        tipoPorPuesto,
        entitlement.cycleKind,
      )
      const playera = size?.talla_playera?.trim() ?? ""
      const calzado = size?.talla_calzado?.trim() ?? ""
      const shirtGender: UniformGender | null = shirtRule.tipo === "Polo" ? (size?.genero ?? null) : "Unisex"

      let missingForEmp = false
      if (entitlement.shirtRemaining > 0) {
        if (playera && shirtGender) {
          const key = uniformSkuKey(pool, "Playera", playera, shirtRule.tipo, shirtRule.color, shirtGender)
          const prev = grossMap.get(key)
          if (prev) {
            prev.cantidad += entitlement.shirtRemaining
          } else {
            grossMap.set(key, {
              inventario: pool,
              articulo: "Playera",
              tipo: shirtRule.tipo,
              color: shirtRule.color,
              genero: shirtGender,
              talla: playera,
              cantidad: entitlement.shirtRemaining,
            })
          }
        } else {
          missingForEmp = true
        }
      }

      if (entitlement.shoeRemaining > 0) {
        if (calzado) {
          const key = uniformSkuKey(pool, "Calzado", calzado, "", "", "Unisex")
          const prev = grossMap.get(key)
          if (prev) {
            prev.cantidad += entitlement.shoeRemaining
          } else {
            grossMap.set(key, {
              inventario: pool,
              articulo: "Calzado",
              tipo: "",
              color: "",
              genero: "Unisex",
              talla: calzado,
              cantidad: entitlement.shoeRemaining,
            })
          }
        } else {
          missingForEmp = true
        }
      }

      if (missingForEmp) skippedIncomplete += 1
    }

    for (const [key, entry] of grossMap.entries()) {
      const available = stockQtyByKey.get(key) ?? 0
      const net = entry.cantidad - available
      if (net > 0) {
        breakdownMap.set(key, { ...entry, cantidad: net })
      }
    }
  }

  const breakdown = Array.from(breakdownMap.values()).sort((a, b) => {
    const byArt = a.articulo.localeCompare(b.articulo, "es")
    if (byArt !== 0) return byArt
    const byTipo = a.tipo.localeCompare(b.tipo, "es")
    if (byTipo !== 0) return byTipo
    const byColor = a.color.localeCompare(b.color, "es")
    if (byColor !== 0) return byColor
    const byGen = a.genero.localeCompare(b.genero, "es")
    if (byGen !== 0) return byGen
    return compareNumericText(a.talla, b.talla)
  })

  // Agrupa en partidas tipo RG-PRO-003 (Polo femenino, Polo masculino, Cuello redondo, Calzado).
  const grouped = new Map<string, { descripcion: string; unidad: "pza" | "par"; cantidad: number; order: number }>()
  for (const row of breakdown) {
    let groupKey: string
    let descripcion: string
    let unidad: "pza" | "par" = "pza"
    let order = 10

    if (row.articulo.toLowerCase() === "calzado") {
      groupKey = "calzado"
      descripcion = "Calzado de seguridad conforme lista anexa"
      unidad = "par"
      order = 40
    } else if (row.tipo === "Polo" && row.genero === "Mujer") {
      groupKey = "polo-mujer"
      descripcion = "Playera tipo polo personal femenino conforme lista anexa"
      order = 10
    } else if (row.tipo === "Polo" && row.genero === "Hombre") {
      groupKey = "polo-hombre"
      descripcion = "Playera tipo polo personal masculino conforme lista anexa"
      order = 20
    } else if (row.tipo === "Cuello redondo") {
      groupKey = "cuello-redondo"
      descripcion = "Playera cuello redondo nuevo ingreso conforme lista anexa"
      order = 30
    } else {
      groupKey = `otro-${row.articulo}-${row.tipo}-${row.genero}`
      descripcion = `${row.articulo} ${row.tipo} conforme lista anexa`.trim()
      order = 50
    }

    const prev = grouped.get(groupKey)
    if (prev) {
      prev.cantidad += row.cantidad
    } else {
      grouped.set(groupKey, { descripcion, unidad, cantidad: row.cantidad, order })
    }
  }

  const lines: RequisitionLine[] = Array.from(grouped.values())
    .sort((a, b) => a.order - b.order)
    .map(g => ({
      id: nextLineId(),
      cantidad: String(g.cantidad),
      unidad: g.unidad,
      clave: "",
      descripcion: g.descripcion,
      costoUnitario: "",
    }))

  return { lines, breakdown, skippedIncomplete }
}

interface PrintDocumentProps {
  folioPlanta: string
  folioDepto: string
  folioNumero: string
  fechaLabel: string
  horaLabel: string
  departamento: string
  razonSocial: RazonSocial
  proveedor: string
  lines: RequisitionLine[]
  motivos: ReadonlySet<RequisitionMotivo>
  motivoOtro: string
  observaciones: string
  condicionesPago: string
  subtotal: number
  iva: number
  total: number
  quote: QuoteEntry
  incluirAnexo: boolean
  source: RequisitionSource
  pool: UniformStockPool
  breakdown: SizeBreakdownRow[]
}

function UniformRequisitionPrint({
  folioPlanta,
  folioDepto,
  folioNumero,
  fechaLabel,
  horaLabel,
  departamento,
  razonSocial,
  proveedor,
  lines,
  motivos,
  motivoOtro,
  observaciones,
  condicionesPago,
  subtotal,
  iva,
  total,
  quote,
  incluirAnexo,
  source,
  pool,
  breakdown,
}: PrintDocumentProps) {
  const filledLines = lines.filter(l => l.descripcion.trim() || parsePositiveNumber(l.cantidad) > 0)
  const emptyCount = Math.max(0, MIN_PRINT_ROWS - filledLines.length)
  const totalRowsForProveedor = Math.max(1, filledLines.length + emptyCount)
  const hasCosts = subtotal > 0
  const totalAnnexQty = breakdown.reduce((sum, r) => sum + r.cantidad, 0)

  return (
    <div className={`print-area hidden print:block ${styles.printRoot}`}>
      <style>{"@media print { @page { size: letter portrait; margin: 0; } }"}</style>

      {/* ── HOJA 1: RG-PRO-003 ── */}
      <div className={styles.sheet}>
        <div className={styles.headerGrid}>
          {/* eslint-disable-next-line @next/next/no-img-element -- formato impreso: el logo se imprime tal cual, sin optimizar */}
          <img src="/logo-vino-plastic.png" alt="ViñoPlastic" className={styles.logo} />
          <h1 className={styles.title}>REQUISICIÓN DE COMPRA</h1>
          <div />
        </div>

        <div className={styles.metaRight}>
          <table className={styles.folioTable}>
            <tbody>
              <tr>
                <td className={styles.folioLabel}>FOLIO</td>
                <td className={styles.folioPart}>{folioPlanta}</td>
                <td className={styles.folioPart}>{folioDepto}</td>
                <td className={styles.folioPart}>{folioNumero || "—"}</td>
              </tr>
            </tbody>
          </table>
          <div className={styles.dateRow}>
            <span>Fecha</span>
            <span className={styles.inlineLine}>{fechaLabel}</span>
            <span>Hora</span>
            <span className={styles.inlineLine}>{horaLabel}</span>
          </div>
          <div className={styles.dateRow}>
            <span>No. De Orden de Compra generada</span>
            <span className={styles.inlineLineWide}>&nbsp;</span>
          </div>
        </div>

        <div className={styles.deptRow}>
          <span className={styles.deptLabel}>DEPARTAMENTO SOLICITANTE:</span>
          <span className={styles.deptValue}>{departamento}</span>
        </div>

        <div className={styles.sectionBox}>
          <div className={styles.sectionHeader}>RAZÓN SOCIAL</div>
          <div className={styles.razonGrid}>
            <div className={styles.checkOption}>
              <span className={styles.checkBox}>{razonSocial === "jose_vinolas" ? "X" : ""}</span>
              <span>José Viñolas Arquerons</span>
            </div>
            <div className={styles.checkOption}>
              <span className={styles.checkBox}>{razonSocial === "vinoplastic" ? "X" : ""}</span>
              <span>Viñoplastic Inyección, S.A. de C. V.</span>
            </div>
          </div>
        </div>

        <table className={styles.itemsTable}>
          <thead>
            <tr>
              <th className={styles.colPartida}>Partida</th>
              <th className={styles.colCant}>Cantidad</th>
              <th className={styles.colUnidad}>Unidad de medida</th>
              <th className={styles.colClave}>Clave</th>
              <th className={styles.colDesc}>Descripción</th>
              <th className={styles.colProv}>Proveedor</th>
            </tr>
          </thead>
          <tbody>
            {filledLines.length === 0 ? (
              <tr className={styles.emptyRow}>
                <td className={styles.colPartida} />
                <td className={styles.colCant} />
                <td className={styles.colUnidad} />
                <td className={styles.colClave} />
                <td className={styles.colDesc} />
                <td className={styles.colProv} rowSpan={totalRowsForProveedor}>
                  {proveedor}
                </td>
              </tr>
            ) : (
              filledLines.map((line, index) => {
                const unitCost = parsePositiveNumber(line.costoUnitario)
                return (
                  <tr key={line.id}>
                    <td className={styles.colPartida}>{index + 1}</td>
                    <td className={styles.colCant}>{line.cantidad}</td>
                    <td className={styles.colUnidad}>{line.unidad}</td>
                    <td className={styles.colClave}>{line.clave}</td>
                    <td className={styles.colDesc}>
                      <div className={styles.descMain}>{line.descripcion}</div>
                      {unitCost > 0 && (
                        <div className={styles.descCost}>
                          Costo unitario ${UNIT_COST_FORMAT.format(unitCost)} + IVA
                        </div>
                      )}
                    </td>
                    {index === 0 && (
                      <td className={styles.colProv} rowSpan={totalRowsForProveedor}>
                        {proveedor}
                      </td>
                    )}
                  </tr>
                )
              })
            )}
            {Array.from({ length: filledLines.length === 0 ? Math.max(0, totalRowsForProveedor - 1) : emptyCount }).map((_, idx) => (
              <tr key={`empty-${idx}`} className={styles.emptyRow}>
                <td />
                <td />
                <td />
                <td />
                <td />
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.sectionBox}>
          <div className={styles.sectionHeader}>MOTIVO DE LA SOLICITUD</div>
          <div className={styles.motivoGrid}>
            {MOTIVO_OPTIONS.map(opt => (
              <div key={opt.id} className={styles.checkOption}>
                <span className={styles.checkBox}>{motivos.has(opt.id) ? "X" : ""}</span>
                <span>{opt.label}</span>
                {opt.id === "otro" && (
                  <span className={styles.otroLine}>{motivos.has("otro") ? motivoOtro : ""}</span>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.footnote}>* Anexar orden de compra y/o autorización del cliente.</div>

        <div className={styles.obsLabel}>Observaciones:</div>
        <div className={styles.obsBox}>
          Stock: {STOCK_POOL_LABELS[pool]}
          {observaciones && <><br />{observaciones}</>}
        </div>

        <table className={styles.totalsTable}>
          <tbody>
            <tr>
              <td className={styles.payTerms} rowSpan={3}>
                {condicionesPago ? `Condiciones de pago: ${condicionesPago}` : "Condiciones de pago:"}
              </td>
              <td className={styles.totLabel}>SUBTOTAL:</td>
              <td className={styles.totAmount}>{hasCosts ? CURRENCY_FORMAT.format(subtotal) : ""}</td>
              <td className={styles.totCurrency}>MXN</td>
            </tr>
            <tr>
              <td className={styles.totLabel}>IVA:</td>
              <td className={styles.totAmount}>{hasCosts ? CURRENCY_FORMAT.format(iva) : ""}</td>
              <td className={styles.totCurrency}>MXN</td>
            </tr>
            <tr>
              <td className={styles.totLabel}>TOTAL:</td>
              <td className={styles.totAmount}>{hasCosts ? CURRENCY_FORMAT.format(total) : ""}</td>
              <td className={styles.totCurrency}>MXN</td>
            </tr>
          </tbody>
        </table>

        <div className={styles.sectionBox}>
          <div className={styles.sectionHeader}>COTIZACIONES</div>
          <div className={styles.quoteIntro}>
            En caso de anexar cotizaciones, indique el número de cotización, fecha y proveedor.
          </div>
          <div className={styles.quoteWrap}>
            <table className={styles.quoteTable}>
              <thead>
                <tr>
                  <th style={{ width: "22%" }}>No. Cotización</th>
                  <th style={{ width: "20%" }}>Fecha</th>
                  <th>Proveedor</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{quote.numero}</td>
                  <td>{quote.fecha}</td>
                  <td style={{ fontWeight: 700, textTransform: "uppercase" }}>
                    {quote.proveedor || proveedor}
                  </td>
                </tr>
                <tr>
                  <td />
                  <td />
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className={styles.signatures}>
          <div>
            <div className={styles.sigLine}>Nombre y Firma</div>
            <div className={styles.sigRole}>Solicitó</div>
          </div>
          <div>
            <div className={styles.sigLine}>Nombre y Firma</div>
            <div className={styles.sigRole}>Autorizó (Responsable de Área)</div>
          </div>
          <div>
            <div className={styles.sigLine}>Nombre y Firma</div>
            <div className={styles.sigRole}>Recibió (Compras)</div>
          </div>
        </div>

        <div className={styles.footerCode}>
          <span>Rev. 0</span>
          <span>RG-PRO-003</span>
        </div>
      </div>

      {/* ── HOJA 2: ANEXO DETALLE DE TALLAS ── */}
      {incluirAnexo && breakdown.length > 0 && (
        <div className={styles.annexSheet}>
          <div className={styles.headerGrid}>
            {/* eslint-disable-next-line @next/next/no-img-element -- formato impreso: el logo se imprime tal cual, sin optimizar */}
            <img src="/logo-vino-plastic.png" alt="ViñoPlastic" className={styles.logo} />
            <h2 className={styles.title}>ANEXO — DETALLE DE TALLAS</h2>
            <div />
          </div>
          <div className={styles.annexMeta}>
            <span>
              <strong>Folio:</strong> {folioPlanta}-{folioDepto}-{folioNumero || "—"}
            </span>
            <span>
              <strong>Origen:</strong>{" "}
              {source === "pendientes" ? "Entregas pendientes (descontando existencias)" : "Faltante vs stock mínimo"}
            </span>
            <span>
              <strong>Stock:</strong> {STOCK_POOL_LABELS[pool]}
            </span>
            <span>
              <strong>Fecha:</strong> {fechaLabel}
            </span>
          </div>

          <table className={styles.annexTable}>
            <thead>
              <tr>
                <th>Artículo</th>
                <th>Tipo</th>
                <th>Color</th>
                <th>Corte</th>
                <th className={styles.annexNum}>Talla</th>
                <th className={styles.annexNum}>Cantidad</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.map((row, idx) => (
                <tr key={`${row.inventario}-${row.articulo}-${row.tipo}-${row.color}-${row.genero}-${row.talla}-${idx}`}>
                  <td>{row.articulo}</td>
                  <td>{row.tipo || "—"}</td>
                  <td>{row.color || "—"}</td>
                  <td>{row.genero}</td>
                  <td className={styles.annexNum}>{row.talla}</td>
                  <td className={styles.annexNum}>{row.cantidad}</td>
                </tr>
              ))}
              <tr className={styles.annexTotalRow}>
                <td colSpan={5}>Total piezas / pares</td>
                <td className={styles.annexNum}>{totalAnnexQty}</td>
              </tr>
            </tbody>
          </table>

          <div className={styles.footerCode}>
            <span>Rev. 0</span>
            <span>RG-PRO-003</span>
          </div>
        </div>
      )}
    </div>
  )
}

export function UniformRequisitionDialog({
  open,
  onClose,
  employees,
  sizes,
  stock,
  deliveries,
  departmentRules,
  tipoPorPuesto,
}: UniformRequisitionDialogProps) {
  const [source, setSource] = useState<RequisitionSource>("pendientes")
  const [pool, setPool] = useState<UniformStockPool>("ingreso")
  const [paso, setPaso] = useState<1 | 2>(1)
  const [direccion, setDireccion] = useState(1)
  const irA = (siguiente: 1 | 2) => {
    setDireccion(siguiente > paso ? 1 : -1)
    setPaso(siguiente)
  }
  // Cada apertura empieza en el primer paso; lo capturado se conserva como antes.
  useAlCambiar(open, abierto => { if (abierto) { setDireccion(1); setPaso(1) } })

  const initialSuggestion = useMemo(
    () =>
      buildRequisitionSuggestions(
        source,
        pool,
        employees,
        sizes,
        stock,
        deliveries,
        departmentRules,
        tipoPorPuesto,
      ),
    [source, pool, employees, sizes, stock, deliveries, departmentRules, tipoPorPuesto],
  )

  const [folioNumero, setFolioNumero] = useState(() => readNextFolio())
  const [razonSocial, setRazonSocial] = useState<RazonSocial>("vinoplastic")
  const [proveedor, setProveedor] = useState("UNIFORMES MATICES")
  const [lines, setLines] = useState<RequisitionLine[]>(() => initialSuggestion.lines)
  const [motivos, setMotivos] = useState<ReadonlySet<RequisitionMotivo>>(() => new Set(["desgaste_normal"]))
  const [motivoOtro, setMotivoOtro] = useState("")
  const [observaciones, setObservaciones] = useState("Se anexa detalle de tallas")
  const [condicionesPago, setCondicionesPago] = useState("")
  const [quote, setQuote] = useState<QuoteEntry>({ numero: "", fecha: "", proveedor: "" })
  const [incluirAnexo, setIncluirAnexo] = useState(true)

  const recalcularCon = (nextSource: RequisitionSource, nextPool: UniformStockPool) =>
    buildRequisitionSuggestions(nextSource, nextPool, employees, sizes, stock, deliveries, departmentRules, tipoPorPuesto).lines

  const handlePoolChange = (next: UniformStockPool) => {
    setPool(next)
    setLines(recalcularCon(source, next))
  }

  const handleSourceChange = (next: RequisitionSource) => {
    setSource(next)
    setLines(recalcularCon(next, pool))
    setMotivos(new Set([next === "stock_minimo" ? "stock" : "desgaste_normal"]))
  }

  const handleRecalculate = () => {
    setLines(initialSuggestion.lines)
  }

  const toggleMotivo = (id: RequisitionMotivo) => {
    setMotivos(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const updateLine = (id: string, patch: Partial<RequisitionLine>) => {
    setLines(prev => prev.map(l => (l.id === id ? { ...l, ...patch } : l)))
  }

  const addLine = () => {
    setLines(prev => [
      ...prev,
      { id: nextLineId(), cantidad: "", unidad: "pza", clave: "", descripcion: "", costoUnitario: "" },
    ])
  }

  const removeLine = (id: string) => {
    setLines(prev => prev.filter(l => l.id !== id))
  }

  const { subtotal, iva, total } = useMemo(() => {
    let sub = 0
    for (const l of lines) {
      sub += parsePositiveNumber(l.cantidad) * parsePositiveNumber(l.costoUnitario)
    }
    const tax = sub * IVA_RATE
    return { subtotal: sub, iva: tax, total: sub + tax }
  }, [lines])

  const now = new Date()
  const fechaLabel = PRINT_DATE_FORMAT.format(now)
  const horaLabel = PRINT_TIME_FORMAT.format(now)

  const handlePrint = () => {
    saveLastFolio(folioNumero)
    window.print()
  }

  const hasPrintableLines = lines.some(l => l.descripcion.trim() || parsePositiveNumber(l.cantidad) > 0)

  return (
    <>
      <ResponsiveShell
        open={open}
        onClose={onClose}
        size="xl"
        title="Requisición de compra (RG-PRO-003)"
        description="Calcula faltantes automáticamente y genera el formato carta en blanco y negro."
      >
        <ModalHeader
          title="Requisición de compra"
          subtitle={PASOS[paso - 1]}
          step={{ current: paso, total: PASOS.length }}
          onClose={onClose}
        />

        <ModalViews view={`paso-${paso}`} direction={direccion} focusOnEnter={false}>
          {paso === 1 ? (
            <div className="space-y-5">
              {/* Una requisición por stock, sin mezclarlos. */}
              <ChoiceToggle
                id="req-pool"
                label="Stock"
                value={pool}
                onChange={handlePoolChange}
                options={(Object.keys(STOCK_POOL_LABELS) as UniformStockPool[]).map(value => ({ value, label: STOCK_POOL_LABELS[value] }))}
              />
              <ChoiceToggle
                id="req-source"
                label="Calcular partidas desde"
                value={source}
                onChange={handleSourceChange}
                options={[
                  { value: "pendientes", label: "Pendientes (sin stock)" },
                  { value: "stock_minimo", label: "Faltante vs mínimo" },
                ]}
              />

              {/* Partidas */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-label-sm text-foreground">Partidas</p>
                    {source === "pendientes" && initialSuggestion.skippedIncomplete > 0 && (
                      <p className="text-body-sm text-muted-foreground">
                        {initialSuggestion.skippedIncomplete} empleado(s) pendiente(s) sin talla o corte capturado no se sumaron.
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={handleRecalculate}>
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Recalcular
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={addLine}>
                      <Plus className="size-4" aria-hidden="true" />
                      Agregar partida
                    </Button>
                  </div>
                </div>

                {lines.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border px-4 py-5 text-center text-body-sm text-muted-foreground">
                    Sin faltantes automáticos para este origen. Usa &quot;Agregar partida&quot; para capturar una solicitud manual.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {lines.map((line, index) => (
                      <div
                        key={line.id}
                        className="grid grid-cols-12 items-center gap-2 rounded-md border border-border bg-card p-2"
                      >
                        <span className="col-span-2 text-body-sm tabular-nums text-muted-foreground sm:col-span-1">
                          #{index + 1}
                        </span>
                        <Input
                          inputMode="numeric"
                          value={line.cantidad}
                          onChange={e => updateLine(line.id, { cantidad: e.target.value.replace(/[^\d]/g, "") })}
                          placeholder="Cant."
                          aria-label={`Cantidad partida ${index + 1}`}
                          className="col-span-4 px-2 text-center tabular-nums sm:col-span-1 md:h-(--control-height-sm)"
                        />
                        <div className="col-span-6 sm:col-span-2">
                          <Select
                            value={line.unidad}
                            onValueChange={v => updateLine(line.id, { unidad: v as "pza" | "par" })}
                          >
                            <SelectTrigger size="sm" aria-label={`Unidad partida ${index + 1}`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pza">pza</SelectItem>
                              <SelectItem value="par">par</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <Input
                          value={line.descripcion}
                          onChange={e => updateLine(line.id, { descripcion: e.target.value })}
                          placeholder="Descripción de la partida…"
                          aria-label={`Descripción partida ${index + 1}`}
                          className="col-span-12 sm:col-span-5 md:h-(--control-height-sm)"
                        />
                        <Input
                          inputMode="decimal"
                          value={line.costoUnitario}
                          onChange={e => updateLine(line.id, { costoUnitario: e.target.value.replace(/[^\d.]/g, "") })}
                          placeholder="$ unitario"
                          aria-label={`Costo unitario partida ${index + 1}`}
                          className="col-span-10 px-2 text-right tabular-nums sm:col-span-2 md:h-(--control-height-sm)"
                        />
                        <div className="col-span-2 flex justify-end sm:col-span-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Quitar partida ${index + 1}`}
                            onClick={() => removeLine(line.id)}
                            className="w-(--control-height-sm) px-0 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {subtotal > 0 && (
                  <div className="flex flex-wrap items-center justify-end gap-4 rounded-md border border-border bg-muted/50 px-3 py-2 text-body-sm tabular-nums">
                    <span className="text-muted-foreground">
                      Subtotal: <span className="font-medium text-foreground">{CURRENCY_FORMAT.format(subtotal)}</span>
                    </span>
                    <span className="text-muted-foreground">
                      IVA 16%: <span className="font-medium text-foreground">{CURRENCY_FORMAT.format(iva)}</span>
                    </span>
                    <span className="text-foreground">
                      Total: <span className="font-semibold">{CURRENCY_FORMAT.format(total)} MXN</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <ChoiceToggle
                id="req-razon"
                label="Razón social"
                value={razonSocial}
                onChange={setRazonSocial}
                options={[
                  { value: "vinoplastic", label: "Viñoplastic Inyección" },
                  { value: "jose_vinolas", label: "José Viñolas Arquerons" },
                ]}
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-folio" className="text-body-sm text-muted-foreground">
                    Folio (QRO · SEH)
                  </Label>
                  <Input
                    id="req-folio"
                    inputMode="numeric"
                    value={folioNumero}
                    onChange={e => setFolioNumero(e.target.value.replace(/[^\d]/g, ""))}
                    placeholder="135"
                    className="tabular-nums md:h-(--control-height-sm)"
                  />
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <Label htmlFor="req-proveedor" className="text-body-sm text-muted-foreground">
                    Proveedor
                  </Label>
                  <Input
                    id="req-proveedor"
                    value={proveedor}
                    onChange={e => setProveedor(e.target.value)}
                    placeholder="UNIFORMES MATICES"
                    className="md:h-(--control-height-sm)"
                  />
                </div>
              </div>

              {/* Motivo de la solicitud */}
              <div className="space-y-2">
                <p className="text-label-sm text-foreground">Motivo de la solicitud</p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {MOTIVO_OPTIONS.map(opt => {
                    const checked = motivos.has(opt.id)
                    return (
                      <label
                        key={opt.id}
                        className="flex cursor-pointer items-center gap-2 text-body-sm text-foreground"
                      >
                        <Checkbox checked={checked} onCheckedChange={() => toggleMotivo(opt.id)} />
                        <span>{opt.label}</span>
                      </label>
                    )
                  })}
                </div>
                {motivos.has("otro") && (
                  <Input
                    value={motivoOtro}
                    onChange={e => setMotivoOtro(e.target.value)}
                    placeholder="Especifica otro motivo…"
                    className="max-w-sm md:h-(--control-height-sm)"
                  />
                )}
              </div>

              {/* Observaciones y condiciones de pago */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-obs" className="text-body-sm text-muted-foreground">
                    Observaciones
                  </Label>
                  <Textarea
                    id="req-obs"
                    rows={2}
                    value={observaciones}
                    onChange={e => setObservaciones(e.target.value)}
                    placeholder="Se anexa detalle de tallas"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-pago" className="text-body-sm text-muted-foreground">
                    Condiciones de pago
                  </Label>
                  <Textarea
                    id="req-pago"
                    rows={2}
                    value={condicionesPago}
                    onChange={e => setCondicionesPago(e.target.value)}
                    placeholder="Ej. 50% anticipo y 50% contra entrega"
                  />
                </div>
              </div>

              {/* Cotización opcional + Anexo de tallas */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-cot-num" className="text-body-sm text-muted-foreground">
                    No. Cotización (opcional)
                  </Label>
                  <Input
                    id="req-cot-num"
                    value={quote.numero}
                    onChange={e => setQuote(prev => ({ ...prev, numero: e.target.value }))}
                    placeholder="COT-001"
                    className="md:h-(--control-height-sm)"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-cot-fecha" className="text-body-sm text-muted-foreground">
                    Fecha cotización
                  </Label>
                  <Input
                    id="req-cot-fecha"
                    value={quote.fecha}
                    onChange={e => setQuote(prev => ({ ...prev, fecha: e.target.value }))}
                    placeholder="dd/mm/aaaa"
                    className="tabular-nums md:h-(--control-height-sm)"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="req-cot-prov" className="text-body-sm text-muted-foreground">
                    Proveedor cotización
                  </Label>
                  <Input
                    id="req-cot-prov"
                    value={quote.proveedor}
                    onChange={e => setQuote(prev => ({ ...prev, proveedor: e.target.value }))}
                    placeholder={proveedor || "UNIFORMES MATICES"}
                    className="md:h-(--control-height-sm)"
                  />
                </div>
              </div>

              {initialSuggestion.breakdown.length > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-label-sm text-foreground">Incluir hoja 2: Detalle de tallas</p>
                    <p className="text-body-sm text-muted-foreground">
                      {initialSuggestion.breakdown.length} variante(s) desglosadas por color, corte y talla.
                    </p>
                  </div>
                  <Switch
                    checked={incluirAnexo}
                    onCheckedChange={setIncluirAnexo}
                    aria-label="Incluir hoja 2 con detalle de tallas"
                  />
                </div>
              )}
            </div>
          )}
        </ModalViews>

        {paso === 1 ? (
          <ModalFooter onCancel={onClose} onConfirm={() => irA(2)} confirmLabel="Continuar" confirmDisabled={!hasPrintableLines} />
        ) : (
          <ModalFooter
            onCancel={() => irA(1)}
            cancelLabel="Atrás"
            onConfirm={handlePrint}
            confirmLabel="Imprimir / Guardar PDF"
            confirmIcon={<Printer className="size-4" aria-hidden="true" />}
            confirmDisabled={!hasPrintableLines}
          />
        )}
      </ResponsiveShell>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <UniformRequisitionPrint
            folioPlanta="QRO"
            folioDepto="SEH"
            folioNumero={folioNumero}
            fechaLabel={fechaLabel}
            horaLabel={horaLabel}
            departamento="SEGURIDAD E HIGIENE"
            razonSocial={razonSocial}
            proveedor={proveedor}
            lines={lines}
            motivos={motivos}
            motivoOtro={motivoOtro}
            observaciones={observaciones}
            condicionesPago={condicionesPago}
            subtotal={subtotal}
            iva={iva}
            total={total}
            quote={quote}
            incluirAnexo={incluirAnexo}
            source={source}
            pool={pool}
            breakdown={initialSuggestion.breakdown}
          />,
          document.body,
        )}
    </>
  )
}
