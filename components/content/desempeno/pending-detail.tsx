"use client";

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, useState } from "react";
import { Printer } from "lucide-react";
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell";
import { ModalViews } from "@/components/ui/modal-views";
import { OpcionesRecontratacion, useImprimirRecontratacion } from "@/components/content/plantilla/imprimir-recontratacion";
import { OPCIONES_IMPRESION_INICIALES, type OpcionesImpresion } from "@/lib/recontratacion-impresion";
import { useRouter } from "next/navigation";
import { type EmployeePending } from "@/lib/hooks/usePendingEvals";
import { formatDate, useNuevoIngreso } from "@/lib/hooks/useNuevoIngreso";
import { useRole } from "@/lib/hooks/useRole";
import { useAutosave } from "@/lib/hooks/useAutosave";
import { SaveStatus } from "@/components/ui/save-status";
import { SeguimientoIngresoFields, type SeguimientoValue } from "@/components/content/plantilla/seguimiento-ingreso-fields";
import { dias } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { pendingEvalStatus } from "@/lib/hooks/usePendingEvals";
import { cn } from "@/lib/utils";
import { periodoLabel } from "./pending-presentation";
import { SECTION_TITLE } from "@/components/ui/section-title"
import { RecordField } from "@/components/ui/record-field"
import { DESEMPENO } from "@/lib/desempeno/presentation"


/**
 * Detalle de pendientes, con el encabezado de la ficha de empleado ("Empleado 4414"): datos, el seguimiento de
 * ingreso (Contrato y RG-REC-048, que se guardan solos) y luego sus evaluaciones. "Imprimir" pasa a la vista con
 * las opciones del formato de recontratación, en el mismo modal.
 * Al cerrar con cambios, la lista se vuelve a leer: un indeterminado o un plan entregado sin evaluaciones sale de ella.
 */
export function DetailModal({ item, onClose, onEvaluate, onChanged }: {
  item: EmployeePending;
  onClose: () => void;
  onEvaluate?: () => void;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const evaluationsId = useId();
  const { canEdit } = useRole();
  const { updateRecord } = useNuevoIngreso();
  const [seguimiento, setSeguimiento] = useState<SeguimientoValue>({ tipo_contrato: item.tipo_contrato, rg_rec_048: item.rg_rec_048 });
  const [cambio, setCambio] = useState(false);
  const autosave = useAutosave<SeguimientoValue>(value => updateRecord(item.dbId, value).then(r => r.success));
  const [vista, setVista] = useState<"detalle" | "imprimir">("detalle");
  const [opciones, setOpciones] = useState<OpcionesImpresion>(OPCIONES_IMPRESION_INICIALES);
  const formato = useImprimirRecontratacion();

  const cambiarSeguimiento = (value: SeguimientoValue) => {
    setSeguimiento(value);
    setCambio(true);
    autosave.schedule(value);
  };
  const cerrar = async () => {
    await autosave.flush();
    if (cambio) onChanged?.();
    onClose();
  };
  const tienePendienteVigente = item.evals.some(entry =>
    estadoVentanaEvaluacion(entry.numeroEvaluacion, entry.diasDiff) === "disponible"
  );

  const puedeEvaluar = tienePendienteVigente && Boolean(item.numero);

  const titulo = item.numero ? `Empleado ${item.numero}` : "Empleado";

  return <ResponsiveShell open onClose={() => void cerrar()} size="md" title={titulo} description={nombrePropio(item.nombre)}>
    <ModalHeader title={titulo} onClose={() => void cerrar()} aside={canEdit ? <SaveStatus status={autosave.status} /> : undefined} />
    <ModalViews view={vista} direction={vista === "imprimir" ? 1 : -1} focusOnEnter={vista === "imprimir"}>
    {vista === "imprimir" ? (
      <OpcionesRecontratacion value={opciones} onChange={cambios => setOpciones(actual => ({ ...actual, ...cambios }))} />
    ) : <div className="space-y-6">
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <RecordField label="Nombre completo">{nombrePropio(item.nombre)}</RecordField>
      <RecordField label="Fecha de ingreso">{formatDate(item.fecha_ingreso)}</RecordField>
    </dl>

    <SeguimientoIngresoFields record={item} value={seguimiento} readOnly={!canEdit} onChange={cambiarSeguimiento} />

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
      </ul> : <p className="text-body-md text-muted-foreground">{item.listoIndeterminado
        ? "Ya tiene sus 3 evaluaciones y entregó su RG-REC-048: cambia su contrato a Indeterminado."
        : "No hay evaluaciones pendientes. Revisa el plan de formación."}</p>}
    </section>
    {!puedeEvaluar && !item.listoIndeterminado && <p className="text-body-md text-muted-foreground">
      {!item.numero ? "Falta el número de empleado." : "No hay una evaluación pendiente del periodo vigente."}
    </p>}
    </div>}
    </ModalViews>
    {vista === "imprimir" ? (
      <ModalFooter onCancel={() => setVista("detalle")} cancelLabel="Atrás"
        onConfirm={async () => {
          // El formato lleva el contrato y el RG recién cambiados.
          await autosave.flush();
          await formato.imprimir(item.dbId, opciones);
        }}
        confirmLabel="Imprimir" confirmIcon={<Printer aria-hidden="true" />} saving={formato.preparando} />
    ) : (
      <ModalFooter onCancel={() => void cerrar()} cancelLabel="Cerrar"
        actions={canEdit ? [{ label: "Imprimir", icon: <Printer aria-hidden="true" />, onClick: () => setVista("imprimir"), variant: "outline" }] : undefined}
        onConfirm={puedeEvaluar ? async () => {
          if (!item.numero) return;
          await autosave.flush();
          onEvaluate?.();
          router.push(`${DESEMPENO.routes.home}?q=${encodeURIComponent(item.numero)}`);
        } : undefined}
        confirmLabel="Evaluar empleado" />
    )}
    {formato.hoja}
  </ResponsiveShell>;
}
