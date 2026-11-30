"use client";

import { CheckCircle2, Clock3 } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import { pendingEvalStatus, usePendingEvals, type EmployeePending } from "@/lib/hooks/usePendingEvals";
import { formatDate } from "@/lib/hooks/useNuevoIngreso";
import { dias } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { cn } from "@/lib/utils";
import { DepartmentPage } from "./department-page";
import { DetailModal } from "./pending-detail";
import { PendingEmployeeCell, PendingGroupRow, PendingTable, type PendingColumn } from "./pending-table";

interface MensualProps {
  loading: boolean;
  deptGroups: ReturnType<typeof usePendingEvals>["deptGroups"];
  totalEmployees: number;
  activeTab: string | null;
  direction: -1 | 1;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
}

const GENERAL = "GENERAL";

const normalizar = (value: string) => value.toUpperCase().normalize("NFD")
  .replace(/[̀-ͯ]/g, "")   // acentos
  .replace(/[^A-Z0-9\s]/g, "")       // puntuación
  .replace(/\s+/g, " ")
  .trim();

const valido = (value: string | null): value is string => Boolean(value && value.trim() && value !== "N/A");

/** Grupo de la persona: área y turno ("ALMACEN · TURNO 1"); sin datos, GENERAL. */
function grupoDe(item: EmployeePending): string {
  const parts: string[] = [];
  if (valido(item.area)) parts.push(normalizar(item.area));
  if (valido(item.turno)) {
    const turno = normalizar(item.turno);
    parts.push(turno.startsWith("TURNO") ? turno : `TURNO ${turno}`);
  }
  return parts.length ? parts.join(" · ") : GENERAL;
}

function agrupar(items: EmployeePending[]): [string, EmployeePending[]][] {
  const grupos = new Map<string, EmployeePending[]>();
  for (const item of items) {
    const key = grupoDe(item);
    grupos.set(key, [...(grupos.get(key) ?? []), item]);
  }
  return [...grupos.entries()].sort(([a], [b]) => a === GENERAL ? 1 : b === GENERAL ? -1 : a.localeCompare(b, "es"));
}

/**
 * Anchos fijos: la estructura depende solo del ancho de pantalla. Lo que una columna oculta
 * en pantallas angostas pasa a la línea bajo el nombre, con el mismo corte (sm Límite,
 * md Próxima, lg Plan). Las filas de grupo repiten estas columnas (PendingGroupRow).
 */
const COLUMNS: PendingColumn[] = [
  { label: "Empleado" },
  { label: "Próxima", className: "hidden w-28 md:table-cell" },
  { label: "Estado", className: "w-36" },
  { label: "Límite", className: "hidden w-28 sm:table-cell" },
  { label: "Plan RG-REC-048", className: "hidden w-40 lg:table-cell" },
  { label: "Pendientes", className: "w-28 text-right" },
];

/** Próxima evaluación: la pendiente de menor mes, que es la que toca hacer primero. */
function proximaDe(item: EmployeePending) {
  const entry = [...item.evals].sort((a, b) => a.numeroEvaluacion - b.numeroEvaluacion)[0];
  if (!entry) return null;
  const disponible = estadoVentanaEvaluacion(entry.numeroEvaluacion, entry.diasDiff) === "disponible";
  const status = pendingEvalStatus(entry.diasDiff, entry.numeroEvaluacion);
  const variant: NonNullable<BadgeProps["variant"]> = disponible ? "success"
    : status === "vencidas" ? "destructive" : status === "proximas" ? "warning" : "secondary";
  return { entry, label: disponible ? "Disponible" : dias(entry.diasDiff), variant };
}

/** Plan RG-REC-048: entregado, o pendiente con su vencimiento (en rojo si ya venció). */
function planDe(item: EmployeePending) {
  if (item.rg_rec_048 === "Entregado") return { text: "Entregado", vencido: false };
  const vence = item.fecha_vencimiento_rg ? ` · ${formatDate(item.fecha_vencimiento_rg)}` : "";
  return { text: `Pendiente${vence}`, vencido: item.rg_dias_diff !== null && item.rg_dias_diff < 0 };
}

const LEGEND = [
  { label: "Vencida", className: "bg-destructive" },
  { label: "Pendiente", className: "bg-success" },
] as const;

/** Leyenda de colores del estado (va en la barra de la vista). */
export function PendingLegend() {
  return <ul aria-label="Leyenda" className="flex items-center gap-3 text-body-sm text-muted-foreground">
    {LEGEND.map(({ label, className }) => <li key={label} className="flex items-center gap-1.5">
      <span className={cn("size-2 rounded-full", className)} aria-hidden="true" />{label}
    </li>)}
  </ul>;
}

/** Nuevo ingreso: tabla por área y turno; cada fila abre el detalle de sus evaluaciones. */
export function VistaMensual({ loading, deptGroups, totalEmployees, activeTab, direction, selectedId, onSelectId }: MensualProps) {
  const activeGroup = deptGroups.find(g => g.departamento === activeTab) ?? null;
  const current = activeGroup?.items.find(i => i.dbId === selectedId);

  if (loading) return <div className="space-y-2" aria-label="Cargando evaluaciones pendientes">
    {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
  </div>;

  if (totalEmployees === 0) return <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-(--card-padding) py-12 text-center">
    <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
    <p className="text-body-md text-muted-foreground">Todo al día: sin evaluaciones pendientes.</p>
  </div>;

  if (!activeGroup) return null;

  return <DepartmentPage pageKey={activeGroup.departamento} direction={direction}>
    <PendingTable caption={`Evaluaciones pendientes de ${activeGroup.departamento}`} columns={COLUMNS}>
      {agrupar(activeGroup.items).map(([grupo, items]) => [
        <PendingGroupRow key={grupo} columns={COLUMNS}>{grupo} <span className="tabular-nums">· {items.length}</span></PendingGroupRow>,
        ...items.map(item => {
          const selected = item.dbId === selectedId;
          const proxima = proximaDe(item);
          const plan = planDe(item);
          return <TableRow key={item.dbId} data-state={selected ? "selected" : undefined} className="cursor-pointer" onClick={() => onSelectId(item.dbId)}>
            <TableCell>
              {/* El botón da acceso con teclado; toda la fila también responde al clic. */}
              <button type="button" aria-haspopup="dialog" aria-label={`Ver evaluaciones de ${item.nombre}`}
                onClick={event => { event.stopPropagation(); onSelectId(item.dbId); }}
                className="block w-full min-w-0 rounded-sm text-left">
                <PendingEmployeeCell numero={item.numero} nombre={item.nombre} hidden={[
                  { text: proxima && `Límite ${formatDate(proxima.entry.fecha)}`, from: "sm" },
                  { text: proxima?.entry.periodo, from: "md" },
                  { text: `Plan ${plan.text.toLowerCase()}`, from: "lg" },
                ]} />
              </button>
            </TableCell>
            <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{proxima?.entry.periodo}</TableCell>
            <TableCell>
              {proxima && <Badge variant={proxima.variant} size="sm"><Clock3 className="size-3.5 shrink-0" aria-hidden="true" />{proxima.label}</Badge>}
            </TableCell>
            <TableCell className="hidden text-body-sm tabular-nums text-muted-foreground sm:table-cell">
              {proxima && <time dateTime={proxima.entry.fecha}>{formatDate(proxima.entry.fecha)}</time>}
            </TableCell>
            <TableCell className={cn("hidden truncate text-body-sm tabular-nums lg:table-cell", plan.vencido ? "text-destructive" : "text-muted-foreground")}>
              {plan.text}
            </TableCell>
            <TableCell className="text-right">
              <span className={cn("inline-flex items-center gap-1.5 text-label-sm tabular-nums", item.hasVencida ? "text-destructive" : "text-foreground")}>
                <span className={cn("size-2 rounded-full", item.hasVencida ? "bg-destructive" : "bg-success")} aria-hidden="true" />
                {item.evals.length}
                <span className="sr-only">{item.hasVencida ? ", con evaluación vencida" : ", a tiempo"}</span>
              </span>
            </TableCell>
          </TableRow>;
        }),
      ])}
    </PendingTable>

    <Dialog open={!!current} onOpenChange={open => !open && onSelectId(null)}>
      {current ? <DetailModal key={current.dbId} item={current} /> : null}
    </Dialog>
  </DepartmentPage>;
}
