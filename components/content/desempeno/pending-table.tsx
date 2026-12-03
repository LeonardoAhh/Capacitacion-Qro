"use client";

import type { ReactNode, Ref } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableSortButton, tableAriaSort, type TableSortDirection } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const HEAD = "whitespace-nowrap text-eyebrow uppercase";

export interface PendingColumn {
  label: string;
  /** Ancho y visibilidad por breakpoint (p. ej. "hidden w-40 sm:table-cell"). */
  className?: string;
  /** Encabezado solo para lectores de pantalla (p. ej. la columna de acción). */
  srOnly?: boolean;
  /** Encabezado que ordena la columna (↑↓); `title` dice qué hará el siguiente clic. */
  sort?: { direction: TableSortDirection; onClick: () => void; title?: string };
}

/** Tabla de pendientes: mismo marco, encabezado y densidad en Evaluar, Nuevo ingreso y Semestrales. */
export function PendingTable({ caption, columns, children, footer, cardRef }: { caption: string; columns: PendingColumn[]; children: ReactNode; footer?: ReactNode; cardRef?: Ref<HTMLDivElement> }) {
  return <Card ref={cardRef} className="overflow-hidden">
    <Table className="table-fixed">
      <caption className="sr-only">{caption}</caption>
      <TableHeader className="bg-muted/50">
        <TableRow className="hover:bg-transparent">
          {columns.map(({ label, className, srOnly, sort }) => <TableHead key={label} scope="col" className={cn(HEAD, className)}
            aria-sort={sort ? tableAriaSort(sort.direction) : undefined}>
            {srOnly ? <span className="sr-only">{label}</span>
              : sort ? <TableSortButton direction={sort.direction} onClick={sort.onClick} title={sort.title}>{label}</TableSortButton>
              : label}
          </TableHead>)}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
    {footer}
  </Card>;
}

/**
 * Fila de grupo (p. ej. "ALMACEN · TURNO 1 · 4"). Repite las columnas con sus mismas clases en
 * lugar de un solo colSpan: con columnas ocultas por breakpoint, un colSpan fijo crea columnas
 * fantasma y deja un hueco. El texto vive en la primera celda y se desborda sobre las demás.
 */
export function PendingGroupRow({ columns, children }: { columns: PendingColumn[]; children: ReactNode }) {
  return <TableRow className="bg-muted/30 hover:bg-muted/30">
    {columns.map(({ label, className }, index) => <TableCell key={label}
      className={cn(className, "py-2 text-left", index === 0 && "overflow-visible whitespace-nowrap text-eyebrow uppercase text-muted-foreground")}>
      {index === 0 ? children : null}
    </TableCell>)}
  </TableRow>;
}
