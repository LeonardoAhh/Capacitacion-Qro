import { DESEMPENO } from "@/lib/desempeno/presentation";
import { dias } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { pendingEvalStatus, type DeptGroup } from "@/lib/hooks/usePendingEvals";
import type { PendingEvaluationRow } from "./pending-evaluations-table";

/**
 * Filas de supervisión: vencidas y próximas juntas, de la más cercana a hoy a la más lejana
 * (vencida hace menos o vence antes). Disponible se evalúa aquí; vencida se captura en
 * Regularizar (solo quien supervisa); "En N días" solo informa.
 */
export function pendingSummaryRows(groups: DeptGroup[], canRegularize: boolean, onEvaluate: (numero: string) => void): PendingEvaluationRow[] {
  return groups.flatMap(group => group.items.flatMap(employee => employee.evals.map(entry => ({
    employee, entry, departamento: group.departamento, status: pendingEvalStatus(entry.diasDiff, entry.numeroEvaluacion),
  })))).filter(({ status }) => status !== "a-tiempo")
    .sort((a, b) =>
      Math.abs(a.entry.diasDiff) - Math.abs(b.entry.diasDiff)
      || a.employee.nombre.localeCompare(b.employee.nombre, "es"))
    .map(({ employee, entry, departamento, status }) => {
      const disponible = estadoVentanaEvaluacion(entry.numeroEvaluacion, entry.diasDiff) === "disponible";
      const numero = employee.numero;
      return {
        key: `${employee.dbId}:${entry.periodo}:${entry.fecha}`,
        numero,
        nombre: employee.nombre,
        evaluacion: entry.periodo,
        departamento,
        estado: disponible
          ? { label: "Disponible", variant: "success" }
          : { label: dias(entry.diasDiff), variant: status === "vencidas" ? "destructive" : "warning" },
        limite: entry.fecha,
        action: disponible && numero
          ? { label: "Evaluar", onClick: () => onEvaluate(numero) }
          : status === "vencidas" && canRegularize
            ? { label: "Regularizar", href: DESEMPENO.routes.late }
            : null,
      };
    });
}
