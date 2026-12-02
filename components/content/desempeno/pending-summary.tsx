"use client";

import type { ReactNode } from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PendingEvaluationsTable, type PendingEvaluationRow } from "./pending-evaluations-table";
import type { EvaluationSearchContext } from "./use-evaluation-search";

/** Resumen de supervisión: tabla paginada con las vencidas y próximas; su paginación va al pie de la tabla. */
export function PendingSummary({ context, rows, page, totalPages, footer }: {
  context: EvaluationSearchContext;
  /** Filas de la hoja actual. */
  rows: readonly PendingEvaluationRow[];
  page: number;
  totalPages: number;
  /** Pie de la tabla: su paginación. */
  footer?: ReactNode;
}) {
  const { data, existingEvaluation, pendingLoading, pendingError, recargarPendientes, loading } = context;
  if (loading || data || existingEvaluation) return null;

  if (pendingLoading) return <div role="status" aria-busy="true">
    <span className="sr-only">Consultando evaluaciones pendientes</span>
    <Skeleton aria-hidden="true" className="h-64 w-full rounded-xl" />
  </div>;

  if (pendingError) return (
    <Alert variant="destructive" className="grid gap-3 p-4 [&>svg]:left-4 [&>svg]:top-4">
      <AlertCircle className="size-4" aria-hidden="true" />
      <AlertDescription className="text-body-md">{pendingError}</AlertDescription>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={() => void recargarPendientes()}>
          <RotateCw aria-hidden="true" />Reintentar
        </Button>
      </div>
    </Alert>
  );

  if (rows.length === 0) return <Card asChild className="p-(--card-padding) text-body-md text-muted-foreground"><p>
    Sin evaluaciones vencidas ni próximas.
  </p></Card>;

  return <section aria-label="Evaluaciones pendientes">
    <PendingEvaluationsTable caption={`Evaluaciones vencidas y próximas, de la más cercana a hoy. Página ${page} de ${totalPages}`} rows={rows} footer={footer} />
  </section>;
}
