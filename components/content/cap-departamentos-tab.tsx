"use client"

import { useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { HeaderSearch } from "@/components/ui/header-search"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { Skeleton } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { clavePuesto, normalizeDepartamento } from "@/lib/catalogo"
import type { Department, Employee, Position } from "@/lib/hooks"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"

const HEAD = "whitespace-nowrap text-eyebrow uppercase"
const EMPTY = "rounded-xl border border-dashed px-(--card-padding) py-12 text-center text-body-md text-muted-foreground"

interface Grupo {
  departamento: Department
  empleados: number
  puestos: { position: Position; empleados: number }[]
}

/**
 * Departamentos con sus puestos y cuántos empleados tiene cada uno (solo lectura). La lista abre el
 * detalle de un departamento dentro del mismo apartado, como Cursos: entra con step-enter y el
 * nombre se suma a la ruta del header, que sirve para regresar.
 * Empleados y puestos se ligan por nombre, sin importar acentos ni mayúsculas.
 */
export function CapDepartamentosTab({ departments, positions, employees, loading }: {
  departments: Department[]
  positions: Position[]
  employees: Employee[]
  loading: boolean
}) {
  const [busqueda, setBusqueda] = useState("")
  const [abiertoId, setAbiertoId] = useState<string | null>(null)

  const grupos = useMemo<Grupo[]>(() => {
    const porPuesto = new Map<string, number>()
    const porDepartamento = new Map<string, number>()
    for (const employee of employees) {
      if (employee.puesto) {
        const llave = clavePuesto(employee.puesto)
        porPuesto.set(llave, (porPuesto.get(llave) ?? 0) + 1)
      }
      const depto = normalizeDepartamento(employee.departamento)
      if (depto) porDepartamento.set(depto, (porDepartamento.get(depto) ?? 0) + 1)
    }
    return [...departments]
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
      .map(departamento => ({
        departamento,
        empleados: porDepartamento.get(normalizeDepartamento(departamento.name)) ?? 0,
        puestos: positions
          .filter(position => position.department_id === departamento.id)
          .map(position => ({ position, empleados: porPuesto.get(clavePuesto(position.name)) ?? 0 }))
          .sort((a, b) => a.position.name.localeCompare(b.position.name, "es")),
      }))
  }, [departments, positions, employees])

  const abierto = grupos.find(grupo => grupo.departamento.id === abiertoId) ?? null
  const q = busqueda.trim().toLowerCase()
  // Un departamento aparece si su nombre o alguno de sus puestos coincide.
  const visibles = q
    ? grupos.filter(({ departamento, puestos }) =>
        departamento.name.toLowerCase().includes(q) || puestos.some(({ position }) => position.name.toLowerCase().includes(q)))
    : grupos

  if (loading) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando departamentos">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
      </div>
    )
  }

  return (
    <div key={abierto ? "detalle" : "lista"} className="step-enter">
      {abierto ? (
        <DepartamentoDetalle grupo={abierto} onBack={() => setAbiertoId(null)} />
      ) : (
        <div className="space-y-4">
          <HeaderSearch label="Buscar departamento o puesto" placeholder="Buscar departamento o puesto…" value={busqueda} onValueChange={setBusqueda} />
          {visibles.length === 0 ? (
            <p className={EMPTY}>{grupos.length === 0 ? "Aún no hay departamentos registrados." : "No se encontraron departamentos ni puestos con esa búsqueda."}</p>
          ) : (
            <Card className="overflow-hidden">
              <Table className="table-fixed">
                <caption className="sr-only">Departamentos; abre uno para ver sus puestos</caption>
                <TableHeader className="bg-muted/50">
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className={HEAD}>Departamento</TableHead>
                    <TableHead scope="col" className={cn(HEAD, "w-24 text-right")}>Puestos</TableHead>
                    <TableHead scope="col" className={cn(HEAD, "w-28 text-right")}>Empleados</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibles.map(({ departamento, empleados, puestos }) => (
                    <TableRow key={departamento.id} className="cursor-pointer" onClick={() => setAbiertoId(departamento.id)}>
                      <TableCell>
                        <button type="button" onClick={event => { event.stopPropagation(); setAbiertoId(departamento.id) }}
                          aria-label={`Ver puestos de ${nombrePropio(departamento.name)}`}
                          className="block w-full truncate rounded-sm text-left text-label-sm text-foreground">
                          {nombrePropio(departamento.name)}
                        </button>
                      </TableCell>
                      <TableCell className="text-right text-body-sm tabular-nums text-muted-foreground">{puestos.length}</TableCell>
                      <TableCell className="text-right text-body-sm tabular-nums text-foreground">{empleados}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}

/** Detalle de un departamento: resumen y sus puestos con cuántos empleados tiene cada uno. */
function DepartamentoDetalle({ grupo, onBack }: { grupo: Grupo; onBack: () => void }) {
  const { departamento, empleados, puestos } = grupo
  const [busqueda, setBusqueda] = useState("")
  // En la ruta del header: "Departamentos" (el apartado) se vuelve clic para regresar a la lista.
  useHeaderTrail(2, [{ label: nombrePropio(departamento.name) }], onBack)

  const q = busqueda.trim().toLowerCase()
  const filtrados = q ? puestos.filter(({ position }) => position.name.toLowerCase().includes(q)) : puestos
  const sinPersonal = puestos.filter(({ empleados: total }) => total === 0).length

  return (
    <div className="space-y-4">
      <HeaderSearch label="Buscar puesto del departamento" placeholder="Buscar puesto…" value={busqueda} onValueChange={setBusqueda} />
      <h2 className="sr-only">{nombrePropio(departamento.name)}</h2>

      <SummaryStrip items={[
        { label: "Puestos", value: puestos.length, detail: "En el catálogo" },
        { label: "Empleados", value: empleados, detail: "En Plantilla" },
        { label: "Puestos sin personal", value: sinPersonal, detail: "Sin nadie asignado" },
      ]} />

      {filtrados.length === 0 ? (
        <p className={EMPTY}>{puestos.length === 0 ? "Este departamento aún no tiene puestos." : "No se encontraron puestos con esa búsqueda."}</p>
      ) : (
        <Card className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Puestos de {nombrePropio(departamento.name)} y sus empleados</caption>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={HEAD}>Puesto</TableHead>
                <TableHead scope="col" className={cn(HEAD, "w-28 text-right")}>Empleados</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map(({ position, empleados: total }) => (
                <TableRow key={position.id}>
                  <TableCell className={cn("truncate text-body-md", total ? "text-foreground" : "text-muted-foreground")}>{nombrePropio(position.name)}</TableCell>
                  <TableCell className={cn("text-right text-body-sm tabular-nums", total ? "text-foreground" : "text-muted-foreground")}>{total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  )
}
