"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { TableCell, TableRow } from "@/components/ui/table"
import { type SemestralEmployee, type SemestralDeptGroup } from "@/lib/hooks/useSemestralPendientes"
import { formatDate } from "@/lib/hooks/useNuevoIngreso"
import { getCierrePeriodo, mesesDeAntiguedad } from "@/lib/desempeno/elegibilidad"
import { DepartmentPage } from "./desempeno/department-page"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { PendingTable, type PendingColumn } from "./desempeno/pending-table"

interface Props {
  /** Periodo semestral elegido: la antigüedad se mide a su cierre (la misma fecha de la regla de elegibilidad). */
  periodo: string
  loading: boolean
  deptGroups: SemestralDeptGroup[]
  activeTab: string | null
  direction: -1 | 1
}

const ESTADOS = {
  completado: { label: "Completado", variant: "success" },
  no_elegible: { label: "No aplica", variant: "secondary" },
  pendiente: { label: "Pendiente", variant: "warning" },
} as const

/**
 * Anchos fijos: la estructura depende solo del ancho de pantalla. Lo que una columna oculta
 * en pantallas angostas pasa a la línea bajo el nombre, con el mismo corte (md Puesto, lg Ingreso).
 */
const COLUMNS: PendingColumn[] = [
  { label: "Empleado" },
  { label: "Puesto", className: "hidden w-56 md:table-cell" },
  { label: "Ingreso", className: "hidden w-44 lg:table-cell" },
  { label: "Estado", className: "w-36" },
  { label: "Calificación", className: "hidden w-28 text-right sm:table-cell" },
]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Antigüedad legible: meses hasta el primer año y después años completos. */
function antiguedad(meses: number): string {
  return meses < 12 ? plural(meses, "mes", "meses") : plural(Math.floor(meses / 12), "año", "años")
}

/** "14/03/2023 · 3 años" (antigüedad al cierre del periodo); sin fecha de ingreso, null. */
function ingresoDe(item: SemestralEmployee, cierre: string | null): string | null {
  if (!item.fecha_ingreso) return null
  const meses = cierre ? mesesDeAntiguedad(item.fecha_ingreso, cierre) : null
  return `${formatDate(item.fecha_ingreso)}${meses === null ? "" : ` · ${antiguedad(meses)}`}`
}

function estadoDe(item: SemestralEmployee) {
  return item.estado === "completado" ? ESTADOS.completado : item.estado === "no_elegible" ? ESTADOS.no_elegible : ESTADOS.pendiente
}

/** Semestrales: tabla del departamento con el estado y la calificación del periodo elegido. */
export default function DesempenoSemestralPendientes({ periodo, loading, deptGroups, activeTab, direction }: Props) {
  const cierre = getCierrePeriodo(periodo)
  const activeGroup = deptGroups.find((g) => g.departamento === activeTab) ?? deptGroups[0] ?? null

  if (loading) return (
    <div className="space-y-2" aria-label="Cargando evaluaciones semestrales">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
    </div>
  )

  if (!activeGroup) return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
      <Users className="size-6 text-muted-foreground" aria-hidden="true" />
      <p className="text-body-md text-muted-foreground">Sin personal de planta en tu área.</p>
    </div>
  )

  return (
    <DepartmentPage pageKey={activeGroup.departamento} direction={direction}>
      <PendingTable caption={`Evaluaciones semestrales de ${nombrePropio(activeGroup.departamento)}`} columns={COLUMNS}>
        {activeGroup.items.map((item) => {
          const estado = estadoDe(item)
          const ingreso = ingresoDe(item, cierre)
          return (
            <TableRow key={item.dbId}>
              <TableCell>
                <EmployeeCell numero={item.numero} nombre={item.nombre} hidden={[
                  { text: item.puesto, from: "md" },
                  { text: ingreso && `Ingreso ${ingreso}`, from: "lg" },
                ]} />
              </TableCell>
              <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell" title={nombrePropio(item.puesto) ?? undefined}>{nombrePropio(item.puesto)}</TableCell>
              <TableCell className="hidden truncate text-body-sm tabular-nums text-muted-foreground lg:table-cell">{ingreso}</TableCell>
              <TableCell><Badge variant={estado.variant} size="sm">{estado.label}</Badge></TableCell>
              <TableCell className="hidden text-right text-label-sm tabular-nums text-foreground sm:table-cell">
                {/* Sin calificación la celda queda vacía; el estado ya lo explica. */}
                {item.estado === "completado" ? `${item.calificacion}%` : <span className="sr-only">Sin calificación</span>}
              </TableCell>
            </TableRow>
          )
        })}
      </PendingTable>
    </DepartmentPage>
  )
}
