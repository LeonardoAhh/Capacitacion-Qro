"use client";

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useId, type ReactNode } from "react";
import { DESEMPENO, SEARCH_OPTIONS } from "@/lib/desempeno/presentation";
import { CalendarDays, X } from "lucide-react";
import { FilterBar } from "@/components/ui/filter-token-bar";
import { SearchInput } from "@/components/ui/search-input";
import { esPeriodoSemestral } from "@/lib/desempeno/elegibilidad";
import type { EvaluationSearchContext } from "./use-evaluation-search";
import { ActionButton } from "./search-controls";
import { Skeleton } from "@/components/ui/skeleton";
/** Buscador de la evaluación: búsqueda, periodo y acciones de la vista en una sola fila. */
export function SearchPanel({
  context,
  actions
}: {
  context: EvaluationSearchContext;
  /** Acciones de la vista (Practicar, Vencidas…), al final de la fila. */
  actions?: ReactNode;
}) {
  const searchId = useId();
  const listId = `${searchId}-options`;
  const searchLength = context.numeroBuscado.trim().length;
  const expanded = context.showSugg && searchLength >= SEARCH_OPTIONS.minLength;
  const showMinLengthHint = context.showSugg && searchLength > 0 && searchLength < SEARCH_OPTIONS.minLength;
  const {
    loading,
    numeroBuscado,
    setNumeroBuscado,
    periodoVisible,
    data,
    existingEvaluation,
    inputRef,
    suggestions,
    suggestionError,
    setSuggestions,
    suggLoading,
    setShowSugg,
    activeIdx,
    setActiveIdx,
    closeEvaluation,
    doBuscar,
    onInputKeyDown,
  } = context;
  const periodoLabel = periodoVisible
    ? `${esPeriodoSemestral(periodoVisible) ? DESEMPENO.modes.semestrales : DESEMPENO.modes.mensuales} · ${periodoVisible}`
    : "Automático";
  return <div role="search" aria-label={DESEMPENO.search.label} className="print:hidden">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        {/* Campo de búsqueda */}
        <div className="flex w-full min-w-0 gap-2 md:flex-1">
          <div className="relative min-w-0 flex-1">
            {/* En escritorio el campo toma el alto compacto de la barra (design.md, text-input). */}
            <SearchInput ref={inputRef} value={numeroBuscado} enterKeyHint="search" onValueChange={value => {
              setNumeroBuscado(value);
              setShowSugg(true);
            }} onClear={() => {
              setSuggestions([]);
              inputRef.current?.focus();
            }} onFocus={() => setShowSugg(true)} onBlur={() => setShowSugg(false)} onKeyDown={onInputKeyDown} disabled={loading} placeholder={DESEMPENO.search.placeholder} label={DESEMPENO.search.label} aria-describedby={`${searchId}-help`} aria-controls={expanded && !suggestionError ? listId : undefined} aria-activedescendant={expanded && !suggLoading && suggestions[activeIdx] ? `${listId}-${activeIdx}` : undefined} className="md:[&_input]:h-(--control-height-sm)" autoComplete="off" role="combobox" aria-expanded={expanded} aria-autocomplete="list" />

            {showMinLengthHint && <div role="status" className="absolute z-(--z-superpuesto) mt-1 w-full ui-floating-surface bg-popover px-3 py-2 text-body-sm text-muted-foreground">
              {DESEMPENO.search.help}
            </div>}

            {expanded && suggLoading && (
              <div id={listId} role="listbox" aria-label={DESEMPENO.search.label} aria-busy="true" className="absolute z-(--z-superpuesto) mt-1 w-full ui-floating-surface bg-popover p-2">
                <span role="status" className="sr-only">Buscando sugerencias de empleados</span>
                <div aria-hidden="true" className="space-y-2">
                  {[0, 1, 2].map(row => (
                    <div key={row} className="flex min-h-(--control-height) items-center gap-2 px-1">
                      <Skeleton className="h-4 w-16 shrink-0" />
                      <Skeleton className="h-4 w-2/5" />
                      <Skeleton className="ml-auto hidden h-4 w-1/4 sm:block" />
                    </div>
                  ))}
                </div>
              </div>
            )}
            {expanded && !suggLoading && suggestionError && (
              <div role="alert" className="absolute z-(--z-superpuesto) mt-1 w-full ui-floating-surface bg-popover px-3 py-2 text-body-md text-muted-foreground">
                No se pudieron cargar las sugerencias. Inténtalo de nuevo.
              </div>
            )}
            {expanded && !suggLoading && !suggestionError && <div id={listId} role="listbox" aria-label={DESEMPENO.search.label} className="absolute z-(--z-superpuesto) mt-1 w-full overflow-hidden ui-floating-surface bg-popover text-popover-foreground">
              {suggestions.length === 0 ? <div className="px-3 py-2 text-body-md text-muted-foreground">Sin coincidencias</div> : suggestions.map((s, idx) => <button key={s.numero} type="button" id={`${listId}-${idx}`} role="option" tabIndex={-1} aria-selected={idx === activeIdx} onMouseDown={e => e.preventDefault()} onClick={() => {
                setNumeroBuscado(s.numero);
                doBuscar(s.numero);
              }} onMouseEnter={() => setActiveIdx(idx)} className={`flex min-h-(--control-height) w-full items-center gap-2 px-3 py-2 text-left transition-colors focus-inset ${idx === activeIdx ? "bg-row-hover" : "hover:bg-row-hover"}`}>
                  <span className="shrink-0 text-body-sm text-muted-foreground">{s.numero}</span>
                  <span className="min-w-0 truncate text-label-sm text-foreground">{nombrePropio(s.nombre) || "Sin nombre"}</span>
                  {nombrePropio(s.puesto) && <span className="ml-auto max-w-[40%] truncate text-body-sm text-muted-foreground">{nombrePropio(s.puesto)}</span>}
                </button>)}
            </div>}
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 md:shrink-0">
        {/* El periodo vigente se asigna al buscar; los históricos se abren desde Historial. */}
        <div className="min-w-0 flex-1 md:flex-none" role="status" aria-live="polite">
          {loading
            ? <><span className="sr-only">Consultando periodo de evaluación</span><Skeleton aria-hidden="true" className="h-(--control-height-sm) w-48" /></>
            : <FilterBar hideAdd aria-label="Periodo de evaluación" fields={[{
                id: "periodo",
                label: "Periodo",
                icon: <CalendarDays aria-hidden="true" />,
                operators: [],
                options: [{ value: "periodo", label: periodoLabel }],
              }]} value={[{ id: "periodo", field: "periodo", operator: "is", values: ["periodo"], locked: true, readOnly: true }]}
              onChange={() => undefined} />}
        </div>
        {actions}
        {(data || existingEvaluation) && <ActionButton icon={<X className="size-4" />} label="Cerrar" tooltip="Cerrar evaluación" onClick={closeEvaluation} variant="outline" className="shrink-0" />}
        </div>
      </div>

      <p id={`${searchId}-help`} className="sr-only">{DESEMPENO.search.help}</p>
  </div>;
}
