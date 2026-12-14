"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EvaluationWorkspace } from "./desempeno/workspace";
import { AvisoCierreRecepcion } from "./desempeno/aviso-cierre-recepcion";
import { useEvaluationSearch } from "./desempeno/use-evaluation-search";
import { SearchPanel } from "./desempeno/search-panel";
import { PendingSummary } from "./desempeno/pending-summary";
import { ExistingEvaluationNotice } from "./desempeno/existing-evaluation-notice";
import { Suspense, useEffect, useState } from "react";
import { ClipboardClock, X } from "lucide-react";
import { notify } from "@/lib/notify";
import { nombrePropio } from "@/lib/texto/nombre-propio";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UMBRAL_CALIFICACION_APROBATORIA } from "@/lib/types/desempeno";
import DesempenoPrint from "./desempeno-print";
import { DesempenoForm } from "./desempeno-form-operativo";
import { DesempenoSaveSuccess } from "./desempeno-save-success";
import { DesempenoGuia } from "./desempeno-guia";
import { PracticeNotice } from "./desempeno/practice-notice";
import { EvaluationPlaceholder } from "./desempeno/evaluation-placeholder";
import { EvaluationQueue } from "./desempeno/evaluation-queue";
import { queueRow, useEvaluationQueue, type QueueItem } from "./desempeno/use-evaluation-queue";
import { pendingSummaryRows } from "./desempeno/pending-summary-rows";
import { PENDING_PAGE_SIZE } from "./desempeno/pending-evaluations-table";
import { usePaginacion } from "@/lib/hooks/usePaginacion";
import { TablePagination } from "@/components/ui/table-pagination";
import { DraftNotice } from "./desempeno/draft-notice";
import { ActionButton, GuiaButton } from "./desempeno/search-controls";
import { useRole } from "@/lib/hooks/useRole";
import { useUser } from "@/lib/hooks/useUser";
import { DESEMPENO, EVALUATION_STEP_HELP, EVALUATION_STEPS } from "@/lib/desempeno/presentation";
import { HelpPopover } from "@/components/ui/help-popover";
import { estaFirmada, guardarFirmas, quitarFirmas, useFirmasEvaluacion } from "@/lib/desempeno/firmas";
import { FirmarDialog } from "./desempeno/firmar-dialog";
import { Skeleton } from "@/components/ui/skeleton";

function EvaluationLoadingSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Cargando evaluación del empleado</span>
      <div aria-hidden="true" className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-(--control-height) w-24" />
          <Skeleton className="h-(--control-height) w-28" />
          <Skeleton className="h-(--control-height) w-24" />
        </div>
        <Card className="p-4 sm:p-(--card-padding)">
          <div className="space-y-3">
            <Skeleton className="h-4 w-full max-w-2xl" />
            <Skeleton className="h-4 w-3/4 max-w-xl" />
            <Skeleton className="h-6 w-2/3 max-w-md" />
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map(item => (
              <div key={item} className="space-y-3">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map(item => (
            <Skeleton key={item} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

// Un solo toast para el resultado de la búsqueda; una búsqueda nueva lo reemplaza.
const SEARCH_ERROR_TOAST_ID = "evaluation-search-error";
const REGULARIZATION_TITLE = "Regularización requerida";

function DesempenoSearchContent() {
  const router = useRouter();
  const { supervisesEvaluations, isEvaluador, loading: roleLoading } = useRole();
  const { user } = useUser();
  const context = useEvaluationSearch();
  const {
    data,
    setData,
    existingEvaluation,
    loading,
    saving,
    saveSuccess,
    resetSaveSuccess,
    error,
    guardar,
    guiaOpen,
    setGuiaOpen,
    ponderacion,
    bloqueado,
    faltaEvaluador
  } = context;
  // Paso del formulario abierto: la ayuda de la barra muestra su instrucción.
  const [step, setStep] = useState<number | null>(null);
  // Firma en pantalla de la evaluación guardada (convive con Imprimir).
  const [firmarOpen, setFirmarOpen] = useState(false);
  const evaluacionGuardada = saveSuccess ? context.evaluacionId : null;
  const { firmas, recargar: recargarFirmas } = useFirmasEvaluacion(evaluacionGuardada);
  const firmada = estaFirmada(firmas);
  const quitarLasFirmas = async () => {
    if (!evaluacionGuardada) return;
    const confirmed = await notify.confirm({
      title: "¿Quitar firmas?",
      description: "Se borran las firmas de evaluador, colaborador y Recursos Humanos para poder corregir. Después hay que volver a firmar.",
      confirmLabel: "Quitar",
      tone: "destructive",
    });
    if (!confirmed) return;
    try {
      await quitarFirmas(evaluacionGuardada);
      recargarFirmas();
      notify.success("Firmas quitadas");
    } catch (cause) {
      notify.error(cause instanceof Error ? cause.message : "No se pudieron quitar las firmas");
    }
  };
  // Evaluador: su fila de pendientes al inicio y la siguiente persona al terminar.
  const queue = useEvaluationQueue(context, isEvaluador);
  const evaluarNumero = (numero: string) => {
    context.setNumeroBuscado(numero);
    void context.doBuscar(numero);
  };
  const startEvaluation = (item: QueueItem) => evaluarNumero(item.numero);
  const emptyState = !data && !loading && !existingEvaluation;
  // Evaluador: a quién le toca. Supervisión: vencidas y próximas. Misma tabla, y su
  // paginador va en la fila del buscador.
  const tableRows = isEvaluador
    ? queue.items.map(item => queueRow(item, startEvaluation))
    : pendingSummaryRows(context.deptGroups, supervisesEvaluations, evaluarNumero);
  const pagina = usePaginacion(tableRows, PENDING_PAGE_SIZE);
  const pie = <TablePagination page={pagina.page} pageSize={PENDING_PAGE_SIZE} total={pagina.total} onPageChange={pagina.setPage} label="Paginación de evaluaciones pendientes" />;
  // Los errores de búsqueda se comunican con toast (sin banner en la página).
  useEffect(() => {
    if (!error) {
      notify.dismiss(SEARCH_ERROR_TOAST_ID);
      return;
    }
    if (roleLoading) return;
    const needsRegularization = error.title === REGULARIZATION_TITLE;
    notify.error(error.title, {
      id: SEARCH_ERROR_TOAST_ID,
      // Quien no regulariza solo necesita saber a dónde ir: cabe en una línea.
      description: needsRegularization && !supervisesEvaluations ? "Acude a Recursos Humanos" : error.description,
      // Con acción, el toast permanece hasta que se use o se cierre.
      ...(needsRegularization && supervisesEvaluations ? {
        duration: Infinity,
        action: { label: "Regularizar", onClick: () => router.push(DESEMPENO.routes.late) },
      } : {}),
    });
  }, [error, supervisesEvaluations, roleLoading, router]);

  useEffect(() => () => { notify.dismiss(SEARCH_ERROR_TOAST_ID); }, []);

  // Practicar (evaluador) y Vencidas (supervisión) son accesos secundarios: al evaluar van
  // a la izquierda y Editando/Cerrar a la derecha. Sin evaluación abierta, todo va en la
  // fila del buscador.
  const start = <>
        {isEvaluador && <GuiaButton onClick={() => setGuiaOpen(true)} />}
        {!roleLoading && user && supervisesEvaluations && <Button asChild variant="outline" size="sm">
          <Link href={DESEMPENO.routes.late} onNavigate={event => {
            event.preventDefault();
            void context.confirmDiscard().then(confirmed => {
              if (confirmed) router.push(DESEMPENO.routes.late);
            });
          }} aria-label="Regularizar evaluaciones vencidas"><ClipboardClock className="hidden sm:block" aria-hidden="true" /><span className="sm:hidden">Regularizar</span><span className="hidden sm:inline">Vencidas</span></Link>
        </Button>}
      </>;
  const actions = <>
        {context.modoEdicion && data && <Badge variant="secondary">Editando</Badge>}
        {/* Avance compacto, como en el encabezado de los modales. */}
        {data && !saveSuccess && step !== null && <span className="shrink-0 text-body-sm text-muted-foreground" aria-live="polite">
          Paso {step} de {EVALUATION_STEPS.length}
        </span>}
        {data && !saveSuccess && step !== null && <HelpPopover label="Instrucciones del paso">{EVALUATION_STEP_HELP[step - 1]}</HelpPopover>}
        {data && <ActionButton icon={<X />} label="Cerrar" tooltip="Cerrar evaluación" onClick={context.closeEvaluation} variant="outline" />}
      </>;

  return <TooltipProvider>
    <EvaluationWorkspace start={data ? start : undefined} actions={data ? actions : undefined}>

      {!data && <AvisoCierreRecepcion />}
      {!data && <PracticeNotice onPractice={() => setGuiaOpen(true)} />}
      {!data && <SearchPanel context={context} actions={<>
        {start}{actions}
      </>} />}

      {/* Estado vacío: el evaluador ve a quién le toca; supervisión, el resumen de pendientes. */}
      {!isEvaluador && <PendingSummary context={context} rows={pagina.rows} page={pagina.page} totalPages={pagina.totalPages} footer={pie} />}
      {isEvaluador && emptyState && <EvaluationQueue rows={pagina.rows} page={pagina.page} totalPages={pagina.totalPages} loading={queue.loading} overdue={queue.overdue} footer={pie} />}

      {loading && <EvaluationLoadingSkeleton />}

      {/* Sin pendientes: silueta de la evaluación en lugar del espacio vacío. */}
      {isEvaluador && emptyState && !queue.loading && queue.items.length === 0 && <EvaluationPlaceholder />}

      {data && !loading && !saveSuccess && context.pendingDraft && <DraftNotice draft={context.pendingDraft} onRestore={context.restoreDraft} onDiscard={context.discardDraft} />}


      {existingEvaluation && !loading && <ExistingEvaluationNotice evaluation={existingEvaluation} />}

      {!loading && data ? <div className={saveSuccess ? "hidden" : undefined}><DesempenoForm data={data} onUpdate={next => {
        resetSaveSuccess();
        setData(next);
      }} onGuardar={() => guardar(data)} onStepChange={setStep} saving={saving} guardarDisabled={saving || saveSuccess || bloqueado || faltaEvaluador} guardarTooltip={faltaEvaluador ? "Selecciona al evaluador antes de guardar." : bloqueado ? `Captura los compromisos antes de guardar una evaluación menor a ${UMBRAL_CALIFICACION_APROBATORIA}%.` : undefined} /></div> : null}

      {data && saveSuccess && !loading && <div className="print-area hidden print:block">
        <DesempenoPrint data={data} firmas={firmas} />
    </div>}

      <DesempenoSaveSuccess visible={saveSuccess} nombre={data?.nombre} calificacion={ponderacion?.calificacionFinal} onPrint={() => window.print()} onNew={() => {
        context.closeEvaluation();
      }} onEdit={context.canEdit ? resetSaveSuccess : undefined}
        onSign={evaluacionGuardada ? () => setFirmarOpen(true) : undefined} firmada={firmada}
        onUnsign={context.canEdit ? () => void quitarLasFirmas() : undefined} next={isEvaluador && queue.next ? {
        nombre: queue.next.nombre,
        onStart: () => startEvaluation(queue.next as QueueItem),
      } : null} />

  </EvaluationWorkspace>
    <DesempenoGuia open={guiaOpen} onClose={() => setGuiaOpen(false)} />
    {data && evaluacionGuardada && <FirmarDialog open={firmarOpen} onClose={() => setFirmarOpen(false)}
      resumen={{ nombre: data.nombre, numero: data.numero_empleado, puesto: data.puesto, periodo: data.periodo, calificacion: ponderacion?.calificacionFinal }}
      firmantes={[
        { rol: "evaluador", nombre: data.evaluador_nombre, indicacion: "Firma como evaluador." },
        { rol: "evaluado", nombre: data.nombre, indicacion: `Pasa el equipo a ${nombrePropio(data.nombre)} para que revise y firme.` },
      ]}
      confirmLabel="Firmar y guardar"
      onFirmar={async nuevas => {
        try {
          await guardarFirmas(evaluacionGuardada, nuevas);
          recargarFirmas();
          notify.success("Evaluación firmada");
          return true;
        } catch (cause) {
          notify.error(cause instanceof Error ? cause.message : "No se pudieron guardar las firmas");
          return false;
        }
      }} />}
</TooltipProvider>;
}

export default function DesempenoSearch() {
  return <Suspense fallback={<EvaluationLoadingSkeleton />}>
    <DesempenoSearchContent />
</Suspense>;
}
