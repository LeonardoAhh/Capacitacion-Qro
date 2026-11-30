"use client";

import { useEffect, useId } from "react";
import type { DesempenoData } from "@/lib/types/desempeno";
import { ESCALA_COMPETENCIAS, UMBRAL_CALIFICACION_APROBATORIA, validarEvaluacion, esPorcentajeValido, CumplimientoOperativoIndex } from "@/lib/types/desempeno";
import { EVALUATION_STEP_HELP, EVALUATION_STEPS } from "@/lib/desempeno/presentation";
import { EmployeeCard } from "./desempeno/employee-card";
import { useEvaluationForm, type EvaluationFormContext } from "./desempeno/use-evaluation-form";
import { ScoreCard } from "./desempeno/score-card";
import { CommitmentsCard } from "./desempeno/commitments-card";
import { CompetenciesCard } from "./desempeno/competencies-card";
import { ResponsibilitiesCard } from "./desempeno/responsibilities-card";
import { ObjectivesCard } from "./desempeno/objectives-card";
import { PercentageCriterionCard } from "./desempeno/percentage-criterion-card";
import { CompetencyRatingCard } from "./desempeno/competency-rating-card";
import { ReviewDateField } from "./desempeno/review-date-field";
import { EvaluationNavBar, EvaluationStepper } from "./desempeno/evaluation-progress";
import { ChevronLeft, ChevronRight, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  data: DesempenoData;
  onUpdate?: (data: DesempenoData) => void;
  onGuardar?: () => void;
  guardarDisabled?: boolean;
  guardarTooltip?: string;
  saving?: boolean;
  lateCapture?: {
    motivo: string;
    onMotivoChange: (value: string) => void;
  };
  /** Salida desde el primer paso (p. ej. volver a la lista de captura tardía). */
  onExit?: () => void;
  /** Paso actual (null sin pasos): la vista muestra su instrucción en la ayuda de la barra. */
  onStepChange?: (step: number | null) => void;
}

/** Responsabilidades que el sistema calcula para personal no jefe (RH y SGI). */
const RESPONSABILIDADES_AUTOMATICAS: readonly number[] = [
  CumplimientoOperativoIndex.Compromisos,
  CumplimientoOperativoIndex.Reglamento,
  CumplimientoOperativoIndex.Asistencia,
  CumplimientoOperativoIndex.Puntualidad,
  CumplimientoOperativoIndex.Permisos,
];
const esAutomatica = (data: DesempenoData, index: number) => data.tipo !== "jefe" && RESPONSABILIDADES_AUTOMATICAS.includes(index);

// Fila de etiqueta compartida: alinea columnas aunque una lleve pista o acción.
const FIELD_HEAD = "flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1";

function PercentageControl({ id, label, value, noAplica, helpId, showError, onChange }: {
  id: string;
  label: string;
  value: string;
  noAplica?: boolean;
  helpId: string;
  showError: boolean;
  onChange: (value: string, noAplica?: boolean) => void;
}) {
  const pending = noAplica !== true && !esPorcentajeValido(value);
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-2 @md:justify-end">
    <Label htmlFor={id} className="text-muted-foreground">{label}</Label>
    <Input id={id} name={id} type="number" inputMode="numeric" min={0} max={100}
      value={noAplica ? "" : value === "NA" ? "" : value}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
        onChange(digits && Number(digits) > 100 ? "100" : digits, false);
      }}
      disabled={noAplica} aria-describedby={helpId}
      aria-invalid={showError && pending} className="w-24 shrink-0 text-body-lg font-medium tabular-nums" />
    {/* Botón del mismo alto que el campo: más fácil de atinar que una casilla. */}
    <Button type="button" variant={noAplica ? "default" : "outline"} aria-pressed={noAplica === true}
      onClick={() => onChange("", !noAplica)} className="shrink-0">
      No aplica
    </Button>
  </div>;
}

/**
 * El stepper ya nombra el paso: el título queda para lectores de pantalla y recibe el foco al
 * cambiar de paso. La instrucción vive en la ayuda de la barra; `describedBy` la enlaza al título.
 */
function StepHeading({ context, title, describedBy }: { context: EvaluationFormContext; title: string; describedBy?: string }) {
  return <h2 id={context.headingId} tabIndex={-1} aria-describedby={describedBy} className="sr-only">{title}</h2>;
}

export function DesempenoForm({ data, onUpdate, onGuardar, guardarDisabled, guardarTooltip, saving, lateCapture, onExit, onStepChange }: Props) {
  const formId = useId();
  const percentageHelpId = `${formId}-percentage-help`;
  const context = useEvaluationForm({ data, onUpdate, onGuardar, guardarDisabled, guardarTooltip });
  const { activeView, goNextView, goPrevView, canEdit, stepError } = context;
  // Solo con ayuda en la barra se describe el paso; sin ella (captura tardía) no hay instrucción.
  const stepHelpId = onStepChange ? `${formId}-step-help` : undefined;

  useEffect(() => {
    if (!onStepChange) return;
    onStepChange(canEdit ? activeView : null);
    return () => onStepChange(null);
  }, [onStepChange, canEdit, activeView]);
  const validation = validarEvaluacion(data);
  const requiereCompromisos = context.ponderacion.calificacionFinal < UMBRAL_CALIFICACION_APROBATORIA;

  if (!canEdit) return <div className="space-y-6 dense:space-y-4">
    <EmployeeCard context={context} /><ObjectivesCard context={context} /><ResponsibilitiesCard context={context} /><CompetenciesCard context={context} />
    <div className="grid gap-6 dense:gap-4 md:grid-cols-2"><CommitmentsCard context={context} /><ScoreCard context={context} /></div>
  </div>;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (activeView < EVALUATION_STEPS.length) return goNextView();
    if (validation.valida && !guardarDisabled && !saving) onGuardar?.();
  };

  return <form className="space-y-6 dense:space-y-4 print:hidden" onSubmit={submit} noValidate>
    <p id={percentageHelpId} className="sr-only">Ingresa un porcentaje entero de 0 a 100 o marca No aplica.</p>
    {stepHelpId && <p id={stepHelpId} className="sr-only">{EVALUATION_STEP_HELP[activeView - 1]}</p>}
    <EvaluationStepper activeView={activeView} onSelect={context.goToView} />

    {activeView === 1 && <div key="step-1" className="step-enter space-y-4"><StepHeading context={context} title="Datos de la evaluación" describedBy={stepHelpId} /><EmployeeCard context={context} /></div>}

    {activeView === 2 && <div key="step-2" className="step-enter space-y-4">
      <StepHeading context={context} title="Objetivos" describedBy={stepHelpId} />
      <div className="grid gap-3 lg:auto-rows-fr lg:grid-cols-2">{data.objetivos.map((item, index) => <PercentageCriterionCard
        key={`${item.numero}-${index}`}
        title={`Objetivo ${item.numero}`}
        description={item.descripcion}
        metadataLabel="Meta"
        metadata={item.resultado || "Sin meta definida"}
      >
        <PercentageControl id={`${formId}-objetivo-${index}`} label="Resultado (%)" value={item.porcentaje} noAplica={item.no_aplica} helpId={percentageHelpId} showError={Boolean(stepError)} onChange={(value, na) => context.updateObjetivo(index, value, na)} />
      </PercentageCriterionCard>)}</div>
    </div>}

    {activeView === 3 && <div key="step-3" className="step-enter space-y-4">
      <StepHeading context={context} title="Responsabilidades" describedBy={stepHelpId} />
      <div className="grid gap-3 lg:auto-rows-fr lg:grid-cols-2">{data.cumplimiento_responsabilidades.map((item, index) => esAutomatica(data, index) ? null : <PercentageCriterionCard
          key={`${item.descripcion}-${index}`}
          title={`Responsabilidad ${index + 1}`}
          description={item.descripcion}
          metadataLabel="Evalúa"
          metadata={item.evalua}
        >
          <PercentageControl id={`${formId}-responsabilidad-${index}`} label="Cumplimiento (%)" value={item.porcentaje} noAplica={item.no_aplica} helpId={percentageHelpId} showError={Boolean(stepError)} onChange={(value, na) => context.updateResponsabilidad(index, value, na)} />
        </PercentageCriterionCard>)}</div>
      {data.cumplimiento_responsabilidades.some((_, index) => esAutomatica(data, index)) && <Card>
        <CardContent className="space-y-3 p-(--card-padding)">
          <div className="space-y-0.5">
            <h3 className="text-label-sm text-foreground">Calculadas por el sistema</h3>
            <p className="text-body-sm text-muted-foreground">Datos de RH y SGI de solo lectura.</p>
          </div>
          <ul className="divide-y">{data.cumplimiento_responsabilidades.map((item, index) => esAutomatica(data, index) && <li key={`${item.descripcion}-${index}`} className="flex items-baseline justify-between gap-4 py-2">
              <span className="min-w-0 text-body-md text-foreground">{item.descripcion}</span>
              <span className="shrink-0 text-label-sm tabular-nums text-foreground">{item.no_aplica || item.porcentaje === "NA" ? "No aplica" : item.porcentaje ? `${item.porcentaje}%` : "Pendiente"}</span>
            </li>)}</ul>
        </CardContent>
      </Card>}
    </div>}

    {activeView === 4 && <div key="step-4" className="step-enter space-y-4">
      <StepHeading context={context} title="Competencias" describedBy={stepHelpId} />
      <div role="note" aria-label="Escala de competencias" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-sm text-muted-foreground">
        <span className="font-medium text-foreground">Escala</span>
        {ESCALA_COMPETENCIAS.map(({ valor, etiqueta }) => <span key={valor}>
          <span className="font-medium tabular-nums text-foreground">{valor}</span> {etiqueta}
        </span>)}
      </div>
      <div className="space-y-3">{data.competencias.map((item, index) => <CompetencyRatingCard
        key={`${item.nombre}-${index}`}
        item={item}
        name={`${formId}-competencia-${index}`}
        showError={Boolean(stepError)}
        onChange={(value) => context.updateCompetencia(index, value)}
      />)}</div>
    </div>}

    {activeView === 5 && <div key="step-5" className="step-enter space-y-4">
      <StepHeading context={context} title="Revisión y compromisos" describedBy={stepHelpId} />
      <Card><CardContent className="space-y-4 p-(--card-padding)">
        <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
          <h3 className="text-label-sm text-muted-foreground">Calificación del periodo</h3>
          <p className="text-heading-xl tabular-nums text-foreground" aria-live="polite" aria-atomic="true">{context.ponderacion.calificacionFinal}%</p>
        </div>
        <div className="space-y-2">
          <div className={FIELD_HEAD}>
            <Label htmlFor={`${formId}-compromisos`}>Compromisos y acuerdos</Label>
            {requiereCompromisos && <span id={`${formId}-compromisos-hint`} className="text-body-sm text-muted-foreground">Obligatorios si es menor a {UMBRAL_CALIFICACION_APROBATORIA}%</span>}
          </div>
          <Textarea id={`${formId}-compromisos`} value={data.compromisos} onChange={(e) => context.updateReview({ compromisos: e.target.value })} aria-required={requiereCompromisos} aria-invalid={Boolean(stepError) && requiereCompromisos && !data.compromisos.trim()} aria-describedby={requiereCompromisos ? `${formId}-compromisos-hint` : undefined} className="min-h-24" />
        </div>
        {lateCapture ? <div className="grid gap-4 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <div className={FIELD_HEAD}><Label htmlFor={`${formId}-observaciones`}>Observaciones</Label></div>
            <Textarea id={`${formId}-observaciones`} value={data.observaciones} onChange={(e) => context.updateReview({ observaciones: e.target.value })} className="min-h-24 flex-1" />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <div className={FIELD_HEAD}>
              <Label htmlFor={`${formId}-motivo`}>Motivo de la captura tardía</Label>
              <span id={`${formId}-motivo-hint`} className="text-body-sm text-muted-foreground">La fecha se asigna al guardar</span>
            </div>
            <Textarea id={`${formId}-motivo`} required aria-describedby={`${formId}-motivo-hint`} value={lateCapture.motivo} onChange={event => lateCapture.onMotivoChange(event.target.value)} className="min-h-24 flex-1" />
          </div>
        </div> : <div className="grid gap-4 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <ReviewDateField id={`${formId}-fecha`} value={data.fecha_revision} onChange={fecha_revision => context.updateReview({ fecha_revision })} />
          {/* Se estira para igualar la altura del calendario. */}
          <div className="flex min-w-0 flex-col gap-2">
            <div className={FIELD_HEAD}><Label htmlFor={`${formId}-observaciones`}>Observaciones</Label></div>
            <Textarea id={`${formId}-observaciones`} value={data.observaciones} onChange={(e) => context.updateReview({ observaciones: e.target.value })} className="min-h-24 flex-1 resize-none" />
          </div>
        </div>}
      </CardContent></Card>
      {guardarTooltip && <p role="status" className="text-body-sm text-muted-foreground">{guardarTooltip}</p>}
    </div>}

    <EvaluationNavBar done={context.progress.done} total={context.progress.total} error={stepError}
      back={<Button type="button" variant="outline" onClick={activeView === 1 && onExit ? onExit : goPrevView} disabled={(activeView === 1 && !onExit) || saving} className="shrink-0 pl-2 pr-3"><ChevronLeft aria-hidden="true" />Atrás</Button>}
      next={activeView < EVALUATION_STEPS.length
        ? <Button type="submit" className="shrink-0 pl-3 pr-2">Siguiente<ChevronRight aria-hidden="true" /></Button>
        : <Button type="submit" className="shrink-0 pl-2 pr-3" disabled={!validation.valida || guardarDisabled} loading={saving}><Save aria-hidden="true" /><><span className="sm:hidden">Guardar</span><span className="hidden sm:inline">Guardar evaluación</span></></Button>} />
  </form>;
}
