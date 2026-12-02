"use client";

import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const HEAD = "whitespace-nowrap text-eyebrow uppercase";

export interface PendingColumn {
  label: string;
  /** Ancho y visibilidad por breakpoint (p. ej. "hidden w-40 sm:table-cell"). */
  className?: string;
  /** Encabezado solo para lectores de pantalla (p. ej. la columna de acción). */
  srOnly?: boolean;
}

/** Tabla de pendientes: mismo marco, encabezado y densidad en Evaluar, Nuevo ingreso y Semestrales. */
export function PendingTable({ caption, columns, children, footer }: { caption: string; columns: PendingColumn[]; children: ReactNode; footer?: ReactNode }) {
  return <Card className="overflow-hidden">
    <Table className="table-fixed">
      <caption className="sr-only">{caption}</caption>
      <TableHeader className="bg-muted/50">
        <TableRow className="hover:bg-transparent">
          {columns.map(({ label, className, srOnly }) => <TableHead key={label} scope="col" className={cn(HEAD, className)}>
            {srOnly ? <span className="sr-only">{label}</span> : label}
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
