"use client";

import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
export function PendingTable({ caption, columns, children }: { caption: string; columns: PendingColumn[]; children: ReactNode }) {
  return <div className="overflow-hidden rounded-xl border bg-card">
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
  </div>;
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

type Breakpoint = "sm" | "md" | "lg";
const HIDE_FROM: Record<Breakpoint, string> = { sm: "sm:hidden", md: "md:hidden", lg: "lg:hidden" };
const ORDER: Breakpoint[] = ["sm", "md", "lg"];

/**
 * Empleado en una línea ("4412 • NOMBRE") y, debajo, solo lo que ocultan las columnas en
 * pantallas angostas. Cada dato se oculta en el mismo corte que su columna aparece; se ordenan
 * por corte para que el separador nunca quede colgando.
 */
export function PendingEmployeeCell({ numero, nombre, hidden = [] }: {
  numero: string | null;
  nombre: string;
  /** Datos de columnas ocultas por breakpoint: `from` es el corte donde su columna ya se ve. */
  hidden?: { text: string | null | undefined; from: Breakpoint }[];
}) {
  const items = hidden.filter((item): item is { text: string; from: Breakpoint } => Boolean(item.text))
    .sort((a, b) => ORDER.indexOf(a.from) - ORDER.indexOf(b.from));
  const last = items.at(-1);
  return <>
    <span className="block truncate text-label-sm text-foreground">
      {numero && <><span className="tabular-nums text-muted-foreground">{numero}</span> • </>}{nombre}
    </span>
    {last && <span className={cn("block truncate text-body-sm text-muted-foreground", HIDE_FROM[last.from])}>
      {items.map((item, index) => <span key={item.from + index} className={HIDE_FROM[item.from]}>
        {item.text}{index < items.length - 1 ? " · " : ""}
      </span>)}
    </span>}
  </>;
}
