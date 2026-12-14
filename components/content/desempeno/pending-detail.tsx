"use client";

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, type ReactNode } from "react";
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell";
import { useRouter } from "next/navigation";
import { type EmployeePending } from "@/lib/hooks/usePendingEvals";
import { formatDate } from "@/lib/hooks/useNuevoIngreso";
import { dias } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { pendingEvalStatus } from "@/lib/hooks/usePendingEvals";
import { cn } from "@/lib/utils";
import { periodoLabel } from "./pending-presentation";
import { SECTION_TITLE } from "@/components/ui/section-title"


/** Dato de la ficha: etiqueta gris y valor, igual que la ficha de empleado de Plantilla. */
function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <div className={wide ? "min-w-0 sm:col-span-2" : "min-w-0"}>
    <dt className="text-body-sm text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 break-words text-label-sm text-foreground">{children}</dd>
  </div>;
}

/** Detalle de pendientes, con el encabezado de la ficha de empleado ("Empleado 4414"): datos y luego sus evaluaciones. */
export function DetailModal({ item, onClose, onEvaluate }: {
  item: EmployeePending;
  onClose: () => void;
  onEvaluate?: () => void;
}) {
  const router = useRouter();
  const evaluationsId = useId();
  const planEntregado = item.rg_rec_048 === "Entregado";
  const planVencido = !planEntregado && item.rg_dias_diff !== null && item.rg_dias_diff < 0;
  const tienePendienteVigente = item.evals.some(entry =>
    estadoVentanaEvaluacion(entry.numeroEvaluacion, entry.diasDiff) === "disponible"
  );

  const puedeEvaluar = tienePendienteVigente && Boolean(item.numero);

  const titulo = item.numero ? `Empleado ${item.numero}` : "Empleado";

  return <ResponsiveShell open onClose={onClose} size="md" title={titulo} description={nombrePropio(item.nombre)}>
    <ModalHeader title={titulo} onClose={onClose} />
    <ModalBody className="space-y-6">
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Field label="Nombre completo" wide>{nombrePropio(item.nombre)}</Field>
      <Field label="Fecha de ingreso">{formatDate(item.fecha_ingreso)}</Field>
      <Field label="Término de contrato">{formatDate(item.termino_contrato)}</Field>
      <Field label="Plan de formación" wide>
        <span className={cn(planEntregado ? "text-success" : planVencido && "text-destructive")}>{planEntregado ? "Entregado" : "Pendiente"}</span>
        {!planEntregado && item.fecha_vencimiento_rg && item.rg_dias_diff !== null && <span className="text-body-sm font-normal text-muted-foreground">
          {" "}· {formatDate(item.fecha_vencimiento_rg)} · {dias(item.rg_dias_diff)}
        </span>}
      </Field>
    </dl>

    <section aria-labelledby={evaluationsId} className="min-w-0 space-y-2">
      <h3 id={evaluationsId} className={SECTION_TITLE}>Evaluaciones pendientes</h3>
      {item.evals.length > 0 ? <ul className="divide-y rounded-md border">
        {item.evals.map(entry => {
          const disponible = estadoVentanaEvaluacion(entry.numeroEvaluacion, entry.diasDiff) === "disponible";
          const vencida = pendingEvalStatus(entry.diasDiff, entry.numeroEvaluacion) === "vencidas";
          return <li key={entry.periodo} className="flex items-start justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="text-label-sm text-foreground">{entry.periodo}</p>
              <p className="break-words text-body-sm text-muted-foreground">
                {periodoLabel(entry.fecha).toLocaleLowerCase("es-MX")} · {formatDate(entry.fecha)}
              </p>
            </div>
            <span className={cn("shrink-0 text-body-sm font-medium", vencida ? "text-destructive" : "text-success")}>
              {disponible ? "Disponible" : dias(entry.diasDiff)}
            </span>
          </li>;
        })}
      </ul> : <p className="text-body-md text-muted-foreground">No hay evaluaciones pendientes. Revisa el plan de formación.</p>}
    </section>
    {!puedeEvaluar && <p className="text-body-md text-muted-foreground">
      {!item.numero ? "Falta el número de empleado." : "No hay una evaluación pendiente del periodo vigente."}
    </p>}
    </ModalBody>
    <ModalFooter onCancel={onClose} cancelLabel="Cerrar"
      onConfirm={puedeEvaluar ? () => {
        if (!item.numero) return;
        onEvaluate?.();
        router.push(`/desempeno?q=${encodeURIComponent(item.numero)}`);
      } : undefined}
      confirmLabel="Evaluar empleado" />
  </ResponsiveShell>;
}
