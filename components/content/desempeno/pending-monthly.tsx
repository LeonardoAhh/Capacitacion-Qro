"use client";
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState } from "react";
import { BadgeCheck, Clock3 } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow, type TableSortDirection } from "@/components/ui/table";
import { TablePagination } from "@/components/ui/table-pagination";
import { useFilasQueCaben } from "@/lib/hooks/useFilasQueCaben";
import { pendingEvalStatus, usePendingEvals, type EmployeePending } from "@/lib/hooks/usePendingEvals";
import { formatDate } from "@/lib/hooks/useNuevoIngreso";
import { dias } from "@/lib/desempeno/pending-status";
import { estadoVentanaEvaluacion } from "@/lib/desempeno/hitos-nuevo-ingreso";
import { cn } from "@/lib/utils";
import { DepartmentPage } from "./department-page";
import { DetailModal } from "./pending-detail";
import { EmployeeCell } from "@/components/ui/employee-cell";
import { PendingGroupRow, PendingTable, type PendingColumn } from "./pending-table";

interface MensualProps {
  loading: boolean;
  deptGroups: ReturnType<typeof usePendingEvals>["deptGroups"];
  totalEmployees: number;
  activeTab: string | null;
  direction: -1 | 1;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  /** Se cambió el seguimiento de ingreso en la ficha: la lista se vuelve a leer. */
  onRecargar?: () => void;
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
const columnas = (estado: PendingColumn["sort"]): PendingColumn[] => [
  { label: "Empleado" },
  { label: "Próxima", className: "hidden w-28 md:table-cell" },
  { label: "Estado", className: "w-44", sort: estado },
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

const PAGE_SIZE = 10;

/** Orden "asc" del estado: vencidas, por vencer, disponibles y el resto. */
const PRIORIDAD: Partial<Record<NonNullable<BadgeProps["variant"]>, number>> = { destructive: 0, warning: 1, success: 2, secondary: 3 };
const prioridadDe = (item: EmployeePending) => PRIORIDAD[proximaDe(item)?.variant ?? "secondary"] ?? 4;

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
      <span className={cn("size-2 rounded-sm", className)} aria-hidden="true" />{label}
    </li>)}
  </ul>;
}

/** Nuevo ingreso: tabla por área y turno; cada fila abre el detalle de sus evaluaciones. */
export function VistaMensual({ loading, deptGroups, totalEmployees, activeTab, direction, selectedId, onSelectId, onRecargar }: MensualProps) {
  const activeGroup = deptGroups.find(g => g.departamento === activeTab) ?? null;
  const current = activeGroup?.items.find(i => i.dbId === selectedId);
  const [orden, setOrden] = useState<TableSortDirection>(null);
  const [page, setPage] = useState(1);
  const [tablaRef, pageSize] = useFilasQueCaben(PAGE_SIZE);
  // Cada departamento empieza en su primera página.
  const [deptoPrevio, setDeptoPrevio] = useState(activeTab);
  if (deptoPrevio !== activeTab) { setDeptoPrevio(activeTab); setPage(1); }

  if (loading) return <div className="space-y-2" aria-label="Cargando evaluaciones pendientes">
    {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
  </div>;

  if (totalEmployees === 0) return <EmptyState icon={<BadgeCheck className="size-6 text-success" aria-hidden="true" />}>Todo al día: sin evaluaciones pendientes.</EmptyState>;

  if (!activeGroup) return null;

  // El orden por estado se aplica dentro de cada área y turno; los grupos se quedan.
  const grupos = agrupar(activeGroup.items).map(([grupo, items]): [string, EmployeePending[]] => [grupo, orden
    ? [...items].sort((a, b) => (prioridadDe(a) - prioridadDe(b)) * (orden === "asc" ? 1 : -1))
    : items]);
  // Se pagina por persona; los rótulos de área y turno se repiten en cada página y ocupan
  // unas filas, por eso caben dos personas menos de las que mide la tabla.
  const porPagina = Math.max(3, pageSize - 2);
  const ordenados = grupos.flatMap(([, items]) => items);
  const totalPages = Math.max(1, Math.ceil(ordenados.length / porPagina));
  const safePage = Math.min(page, totalPages);
  const enPagina = new Set(ordenados.slice((safePage - 1) * porPagina, safePage * porPagina));
  const filas = grupos
    .map(([grupo, items]) => ({ grupo, cantidad: items.length, items: items.filter(item => enPagina.has(item)) }))
    .filter(({ items }) => items.length > 0);
  const COLUMNS = columnas({
    direction: orden,
    onClick: () => { setOrden(actual => actual === null ? "asc" : actual === "asc" ? "desc" : null); setPage(1); },
    title: orden === null ? "Vencidas primero" : orden === "asc" ? "Disponibles primero" : "Quitar orden",
  });

  return <DepartmentPage pageKey={activeGroup.departamento} direction={direction}>
    <PendingTable cardRef={tablaRef} caption={`Evaluaciones pendientes de ${nombrePropio(activeGroup.departamento)}`} columns={COLUMNS}
      footer={<TablePagination page={safePage} pageSize={porPagina} total={ordenados.length} onPageChange={setPage} label="Paginación de evaluaciones pendientes" />}>
      {filas.map(({ grupo, cantidad, items }) => [
        <PendingGroupRow key={grupo} columns={COLUMNS}>{grupo} · {cantidad}</PendingGroupRow>,
        ...items.map(item => {
          const selected = item.dbId === selectedId;
          const proxima = proximaDe(item);
          const plan = planDe(item);
          return <TableRow key={item.dbId} data-state={selected ? "selected" : undefined} className="cursor-pointer" onClick={() => onSelectId(item.dbId)}>
            <TableCell>
              {/* El botón da acceso con teclado; toda la fila también responde al clic. */}
              <button type="button" aria-haspopup="dialog" aria-label={`Ver evaluaciones de ${nombrePropio(item.nombre)}`}
                onClick={event => { event.stopPropagation(); onSelectId(item.dbId); }}
                className="block w-full min-w-0 rounded-md text-left">
                <EmployeeCell numero={item.numero} nombre={item.nombre} hidden={[
                  { text: proxima && `Límite ${formatDate(proxima.entry.fecha)}`, from: "sm" },
                  { text: proxima?.entry.periodo, from: "md" },
                  { text: `Plan ${plan.text.toLowerCase()}`, from: "lg" },
                ]} />
              </button>
            </TableCell>
            <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{proxima?.entry.periodo}</TableCell>
            <TableCell>
              {proxima
                ? <Badge variant={proxima.variant} size="sm" icon={Clock3}>{proxima.label}</Badge>
                : item.listoIndeterminado && <Badge variant="success" size="sm">Pasar a indeterminado</Badge>}
            </TableCell>
            <TableCell className="hidden text-body-sm text-muted-foreground sm:table-cell">
              {proxima && <time dateTime={proxima.entry.fecha}>{formatDate(proxima.entry.fecha)}</time>}
            </TableCell>
            <TableCell className={cn("hidden truncate text-body-sm lg:table-cell", plan.vencido ? "text-destructive" : "text-muted-foreground")}>
              {plan.text}
            </TableCell>
            <TableCell className="text-right">
              <span className={cn("inline-flex items-center gap-1.5 text-label-sm", item.hasVencida ? "text-destructive" : "text-foreground")}>
                <span className={cn("size-2 rounded-sm", item.hasVencida ? "bg-destructive" : "bg-success")} aria-hidden="true" />
                {item.evals.length}
                <span className="sr-only">{item.hasVencida ? ", con evaluación vencida" : ", a tiempo"}</span>
              </span>
            </TableCell>
          </TableRow>;
        }),
      ])}
    </PendingTable>

    {current ? <DetailModal key={current.dbId} item={current} onClose={() => onSelectId(null)} onChanged={onRecargar} /> : null}
  </DepartmentPage>;
}
