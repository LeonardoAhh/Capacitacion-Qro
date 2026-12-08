"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/hooks/useNuevoIngreso";
import { EmployeeCell } from "@/components/ui/employee-cell";
import { PendingTable, type PendingColumn } from "./pending-table";
import { Pista } from "@/components/ui/tooltip"

/** Filas por hoja en las tablas de Evaluar (supervisión y evaluador). */
export const PENDING_PAGE_SIZE = 10;

export type PendingAction =
  | { label: "Evaluar"; onClick: () => void }
  | { label: "Regularizar"; href: string };

/** Una evaluación pendiente lista para pintar, venga de nuevo ingreso o de semestrales. */
export interface PendingEvaluationRow {
  key: string;
  numero: string | null;
  nombre: string;
  /** Periodo evaluado, p. ej. "2° Mes" o "DIC-MAY 2026". */
  evaluacion: string;
  departamento: string;
  estado: { label: string; variant: "success" | "warning" | "destructive" };
  /** Fecha límite ISO (yyyy-mm-dd). */
  limite: string | null;
  action: PendingAction | null;
}

/**
 * Anchos fijos (la tabla es table-fixed): la estructura depende solo del ancho de pantalla,
 * nunca del contenido. Lo que una columna oculta en pantallas angostas pasa a una segunda
 * línea bajo el empleado, con los mismos cortes (md para Evaluación, lg para Departamento).
 */
const COLUMNS: PendingColumn[] = [
  { label: "Empleado" },
  { label: "Evaluación", className: "hidden w-32 md:table-cell" },
  { label: "Departamento", className: "hidden w-44 lg:table-cell" },
  { label: "Estado", className: "w-44" },
  { label: "Límite", className: "hidden w-28 sm:table-cell" },
  { label: "Acción", className: "w-32", srOnly: true },
];

function PendingEvaluationTableRow({ row }: { row: PendingEvaluationRow }) {
  const { numero, nombre, evaluacion, departamento, estado, limite, action } = row;
  const actionLabel = action && `${action.label} a ${nombre}, ${evaluacion}, ${estado.label}`;

  return <TableRow>
    <TableCell>
      <EmployeeCell numero={numero} nombre={nombre} hidden={[
        { text: evaluacion, from: "md" },
        { text: departamento, from: "lg" },
      ]} />
    </TableCell>
    <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{evaluacion}</TableCell>
    <Pista texto={departamento}><TableCell className="hidden truncate text-body-sm text-muted-foreground lg:table-cell">{departamento}</TableCell></Pista>
    <TableCell>
      <Badge variant={estado.variant} size="sm" icon={Clock3}>{estado.label}</Badge>
    </TableCell>
    <TableCell className="hidden text-body-sm tabular-nums text-muted-foreground sm:table-cell">
      {limite && <time dateTime={limite}>{formatDate(limite)}</time>}
    </TableCell>
    {/* Alineado a la izquierda: Evaluar y Regularizar empiezan en la misma línea aunque midan distinto. */}
    <TableCell>
      {action && ("href" in action
        ? <Button asChild size="sm" variant="outline"><Link href={action.href} aria-label={actionLabel ?? undefined}>{action.label}</Link></Button>
        : <Button type="button" size="sm" variant="outline" onClick={action.onClick} aria-label={actionLabel ?? undefined}>{action.label}</Button>)}
    </TableCell>
  </TableRow>;
}

/** Tabla de evaluaciones pendientes de Evaluar: misma estructura para supervisión y evaluador. */
export function PendingEvaluationsTable({ caption, rows, footer }: { caption: string; rows: readonly PendingEvaluationRow[]; footer?: ReactNode }) {
  return <PendingTable caption={caption} columns={COLUMNS} footer={footer}>
    {rows.map(row => <PendingEvaluationTableRow key={row.key} row={row} />)}
  </PendingTable>;
}
