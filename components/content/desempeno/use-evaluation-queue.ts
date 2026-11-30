"use client";

import { useEffect, useMemo, useState } from "react";
import { dias, pendingEvalStatus } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { getVentanaEntrega, semestreEnEntrega } from "@/lib/desempeno/ventana-entrega";
import { useSemestralPendientes } from "@/lib/hooks/useSemestralPendientes";
import type { EvaluationSearchContext } from "./use-evaluation-search";
import type { PendingEvaluationRow } from "./pending-evaluations-table";

/** Persona en la fila del evaluador: lo mismo que pinta la tabla de pendientes, sin la acción. */
export type QueueItem = Omit<PendingEvaluationRow, "key" | "numero" | "action"> & { numero: string };

/** Fecha local como yyyy-mm-dd (sin pasar por UTC). */
const isoLocal = (fecha: Date) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;

/** Fila de la tabla para una persona de la fila: siempre se puede evaluar. */
export function queueRow(item: QueueItem, onStart: (item: QueueItem) => void): PendingEvaluationRow {
  return { ...item, key: `${item.numero}:${item.evaluacion}`, action: { label: "Evaluar", onClick: () => onStart(item) } };
}

/**
 * Personas que el evaluador puede evaluar hoy, en orden de atención: primero
 * nuevo ingreso dentro de su ventana (la más antigua primero) y después las
 * semestrales mientras dura la recepción de físicos. Las atrasadas no entran: requieren
 * regularización con Recursos Humanos y solo se cuentan.
 */
export function useEvaluationQueue(context: EvaluationSearchContext, enabled: boolean) {
  // Las semestrales solo entran durante la recepción de físicos, que es cuando se pueden capturar.
  const enRecepcion = semestreEnEntrega();
  const periodoSemestral = enRecepcion ?? "";
  const semestrales = useSemestralPendientes(periodoSemestral, null, enabled && enRecepcion !== null);
  const { deptGroups, pendingLoading, totalVencidas, saveSuccess, data } = context;
  // Las listas se cargan una vez; quien se evalúa en esta sesión sale de la fila sin recargar.
  const [completed, setCompleted] = useState<string[]>([]);
  const savedNumero = saveSuccess ? data?.numero_empleado : undefined;
  useEffect(() => {
    if (savedNumero) setCompleted(current => current.includes(savedNumero) ? current : [...current, savedNumero]);
  }, [savedNumero]);

  const items = useMemo<QueueItem[]>(() => {
    const nuevoIngreso = deptGroups.flatMap(group => group.items.flatMap(employee => {
      const ready = employee.evals
        .filter(entry => pendingEvalStatus(entry.diasDiff, entry.numeroEvaluacion) === "proximas")
        .sort((a, b) => b.diasDiff - a.diasDiff)[0];
      if (!ready || !employee.numero) return [];
      const disponible = estadoVentanaEvaluacion(ready.numeroEvaluacion, ready.diasDiff) === "disponible";
      const item: QueueItem = {
        numero: employee.numero,
        nombre: employee.nombre,
        evaluacion: ready.periodo,
        departamento: group.departamento,
        estado: disponible ? { label: "Disponible", variant: "success" } : { label: dias(ready.diasDiff), variant: "warning" },
        limite: ready.fecha,
      };
      return [{ item, order: ready.diasDiff }];
    })).sort((a, b) => b.order - a.order).map(({ item }) => item);

    // Las semestrales solo están aquí durante la recepción: disponibles hasta que esta termina.
    const finRecepcion = getVentanaEntrega(periodoSemestral)?.fin;
    const semestral = semestrales.deptGroups.flatMap(group => group.items.map(employee => ({ employee, departamento: group.departamento })))
      .filter(({ employee }) => employee.estado === "pendiente" && employee.numero)
      .map(({ employee, departamento }): QueueItem => ({
        numero: employee.numero as string,
        nombre: employee.nombre,
        evaluacion: periodoSemestral,
        departamento,
        estado: { label: "Disponible", variant: "success" },
        limite: finRecepcion ? isoLocal(finRecepcion) : null,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    const seen = new Set<string>(completed);
    return [...nuevoIngreso, ...semestral].filter(item => !seen.has(item.numero) && seen.add(item.numero));
  }, [deptGroups, semestrales.deptGroups, periodoSemestral, completed]);

  // Siguiente persona al terminar: la primera de la fila que no sea la que se está evaluando.
  const next = items.find(item => item.numero !== data?.numero_empleado) ?? null;

  return { items, next, loading: pendingLoading || (enRecepcion !== null && semestrales.loading), overdue: totalVencidas };
}
