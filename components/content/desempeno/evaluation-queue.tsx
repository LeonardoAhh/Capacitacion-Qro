"use client";

import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PendingEvaluationsTable, type PendingEvaluationRow } from "./pending-evaluations-table";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * Inicio de Evaluar para el evaluador: a quién le toca evaluar, en la misma tabla que
 * supervisión. Su paginación va al pie de la tabla. Las atrasadas no se listan
 * (las regulariza Recursos Humanos), solo se avisan.
 */
export function EvaluationQueue({ rows, page, totalPages, loading, overdue, footer }: {
  /** Filas de la hoja actual. */
  rows: readonly PendingEvaluationRow[];
  page: number;
  totalPages: number;
  loading: boolean;
  overdue: number;
  /** Pie de la tabla: su paginación. */
  footer?: ReactNode;
}) {
  if (loading) return <div role="status" aria-busy="true">
    <span className="sr-only">Consultando a quién te toca evaluar</span>
    <Skeleton aria-hidden="true" className="h-64 w-full rounded-xl" />
  </div>;

  return <section aria-label="Evaluaciones que te tocan" className="space-y-3 print:hidden">
    {overdue > 0 && <p className="text-body-sm text-muted-foreground">
      {plural(overdue, "evaluación atrasada requiere", "evaluaciones atrasadas requieren")} regularización: acude a Recursos Humanos.
    </p>}
    {rows.length > 0 && <PendingEvaluationsTable caption={`Evaluaciones que te tocan. Página ${page} de ${totalPages}`} rows={rows} footer={footer} />}
  </section>;
}
