import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TruncatedText } from "@/components/ui/truncated-text"
import { RemovedTableRow } from "@/components/ui/removed-item"
import { nombreCursoPlan, type CursoPlan } from "@/lib/plan-anual"
import { PlanAnualActionsMenu } from "@/components/content/plan-anual-actions-menu"

interface PlanAnualTableProps {
  cursos: CursoPlan[]
  onOpen: (curso: CursoPlan) => void
  onMetrics: (curso: CursoPlan) => void
  onView: (curso: CursoPlan) => void
  canEdit: boolean
  /** Curso recién eliminado: su fila muestra el aviso y cae antes de salir de la tabla. */
  removingId?: string | null
  onRemoved?: (id: string) => void
}

const CELDA_LISTA = "line-clamp-1 max-w-56"

export function PlanAnualTable({ cursos, onOpen, onMetrics, onView, canEdit, removingId = null, onRemoved }: PlanAnualTableProps) {
  return (
    <Table aria-label={cursos.length ? "Cursos del mes" : "Cursos del mes, sin registros"}
      className="min-w-max [&_td]:px-3 [&_td]:py-1 [&_th]:h-(--control-height-sm) [&_th]:px-3">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead rowSpan={2} scope="col" className="w-2/5">Nombre del curso</TableHead>
          <TableHead rowSpan={2} scope="col">Área que solicita</TableHead>
          <TableHead rowSpan={2} scope="col">Aplica para</TableHead>
          <TableHead colSpan={2} scope="colgroup" className="text-center">Tipo de curso</TableHead>
          <TableHead rowSpan={2} scope="col" className="text-right">Acciones</TableHead>
        </TableRow>
        <TableRow className="hover:bg-transparent">
          <TableHead scope="col" className="text-center">Interno</TableHead>
          <TableHead scope="col" className="text-center">Externo</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cursos.length === 0 && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={6} className="py-10 text-center text-body-md text-muted-foreground">
              Aún no hay cursos programados en este mes.
            </TableCell>
          </TableRow>
        )}
        {cursos.map(curso => curso.id === removingId ? (
          <RemovedTableRow key={curso.id} colSpan={6} label="Curso eliminado" onDone={() => onRemoved?.(curso.id)} />
        ) : (
          <TableRow key={curso.id}>
            <TableCell className="min-w-64 max-w-lg whitespace-normal font-medium">{nombreCursoPlan(curso)}</TableCell>
            {/* Una línea por celda; si no cabe, el texto abre el detalle del curso con todo el contenido. */}
            <TableCell>
              <TruncatedText className={CELDA_LISTA} onExpand={() => onOpen(curso)} expandLabel="Ver áreas que solicitan">{curso.area_solicitante}</TruncatedText>
            </TableCell>
            <TableCell>
              <TruncatedText className={CELDA_LISTA} onExpand={() => onOpen(curso)} expandLabel="Ver a quién aplica">{curso.aplica_para}</TruncatedText>
            </TableCell>
            <TableCell className="text-center">{curso.tipo === "interno" ? "Sí" : <span className="text-muted-foreground">-</span>}</TableCell>
            <TableCell className="text-center">{curso.tipo === "externo" ? "Sí" : <span className="text-muted-foreground">-</span>}</TableCell>
            <TableCell className="text-right">
              <PlanAnualActionsMenu curso={curso} onOpen={onOpen} onMetrics={onMetrics} onView={onView} canEdit={canEdit} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
