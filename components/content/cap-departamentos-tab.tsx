"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { useMemo, useState } from "react"
import { Card } from "@/components/ui/card"
import { HeaderSearch } from "@/components/ui/header-search"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { Skeleton } from "@/components/ui/skeleton"
import { SIDE_PANEL_QUERY } from "@/components/ui/side-panel"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useMediaQuery } from "@/lib/hooks/useMediaQuery"
import { clavePuesto, normalizeDepartamento } from "@/lib/catalogo"
import type { Department, Employee, Position } from "@/lib/hooks"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cn } from "@/lib/utils"


interface Grupo {
  departamento: Department
  empleados: number
  puestos: { position: Position; empleados: number }[]
}

/**
 * Departamentos con sus puestos y cuántos empleados tiene cada uno (solo lectura). Desde lg la lista
 * va a la izquierda y los puestos del departamento elegido a la derecha. En pantallas angostas la
 * lista abre el detalle dentro del mismo apartado, como Cursos: entra con step-enter y el nombre se
 * suma a la ruta del header, que sirve para regresar.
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
  const ladoALado = useMediaQuery(SIDE_PANEL_QUERY)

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

  const q = busqueda.trim().toLowerCase()
  const coincide = (texto: string) => texto.toLowerCase().includes(q)
  // Un departamento aparece si su nombre o alguno de sus puestos coincide.
  const visibles = q
    ? grupos.filter(({ departamento, puestos }) => coincide(departamento.name) || puestos.some(({ position }) => coincide(position.name)))
    : grupos
  const abierto = grupos.find(grupo => grupo.departamento.id === abiertoId) ?? null
  // Lado a lado siempre hay uno a la vista: el elegido si sigue en la lista, si no el primero.
  const elegido = visibles.find(grupo => grupo.departamento.id === abiertoId) ?? visibles[0] ?? null

  if (loading) {
    return (
      <div className="space-y-2" role="status" aria-label="Cargando departamentos">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
      </div>
    )
  }

  if (!ladoALado && abierto) {
    return (
      <div key="detalle" className="step-enter">
        <DepartamentoDetalle grupo={abierto} onBack={() => setAbiertoId(null)} />
      </div>
    )
  }

  const lista = (
    <Card className="overflow-hidden">
      <Table className="table-fixed">
        <caption className="sr-only">Departamentos; abre uno para ver sus puestos</caption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Departamento</TableHead>
            <TableHead scope="col" className="w-26 text-right">Puestos</TableHead>
            <TableHead scope="col" className="w-30 text-right">Empleados</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visibles.map(({ departamento, empleados, puestos }) => {
            const actual = ladoALado && elegido?.departamento.id === departamento.id
            return (
              <TableRow key={departamento.id} className="cursor-pointer" data-state={actual ? "selected" : undefined}
                onClick={() => setAbiertoId(departamento.id)}>
                <TableCell>
                  <button type="button" onClick={event => { event.stopPropagation(); setAbiertoId(departamento.id) }}
                    aria-label={`Ver puestos de ${nombrePropio(departamento.name)}`} aria-current={actual || undefined}
                    className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                    {nombrePropio(departamento.name)}
                  </button>
                </TableCell>
                <TableCell className="text-right text-body-sm text-muted-foreground">{puestos.length}</TableCell>
                <TableCell className="text-right text-body-sm text-foreground">{empleados}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Card>
  )

  return (
    <div key="lista" className="step-enter space-y-4">
      <HeaderSearch label="Buscar departamento o puesto" placeholder="Buscar departamento o puesto…" value={busqueda} onValueChange={setBusqueda} />
      {visibles.length === 0 ? (
        <EmptyState>{grupos.length === 0 ? "Aún no hay departamentos registrados." : "No se encontraron departamentos ni puestos con esa búsqueda."}</EmptyState>
      ) : ladoALado && elegido ? (
        <div className="grid items-start gap-4 grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          {lista}
          <section aria-labelledby="departamento-elegido" className="space-y-4">
            <h2 id="departamento-elegido" className="sr-only">{nombrePropio(elegido.departamento.name)}</h2>
            <PuestosDepartamento grupo={elegido}
              // Si la búsqueda dio con puestos (no con el departamento), solo esos.
              puestos={q && !coincide(elegido.departamento.name) ? elegido.puestos.filter(({ position }) => coincide(position.name)) : elegido.puestos} />
          </section>
        </div>
      ) : lista}
    </div>
  )
}

/** Detalle de un departamento: sus puestos con cuántos empleados tiene cada uno. */
function DepartamentoDetalle({ grupo, onBack }: { grupo: Grupo; onBack: () => void }) {
  const { departamento, puestos } = grupo
  const [busqueda, setBusqueda] = useState("")
  // En la ruta del header: "Departamentos" (el apartado) se vuelve clic para regresar a la lista.
  useHeaderTrail(2, [{ label: nombrePropio(departamento.name) }], onBack)

  const q = busqueda.trim().toLowerCase()
  const filtrados = q ? puestos.filter(({ position }) => position.name.toLowerCase().includes(q)) : puestos

  return (
    <div className="space-y-4">
      <HeaderSearch label="Buscar puesto del departamento" placeholder="Buscar puesto…" value={busqueda} onValueChange={setBusqueda} />
      <h2 className="sr-only">{nombrePropio(departamento.name)}</h2>
      <PuestosDepartamento grupo={grupo} puestos={filtrados} />
    </div>
  )
}

/** Puestos del departamento (ya filtrados) con cuántos empleados tiene cada uno. */
function PuestosDepartamento({ grupo, puestos: filtrados }: { grupo: Grupo; puestos: Grupo["puestos"] }) {
  const { departamento, puestos } = grupo

  return (
    <>

      {filtrados.length === 0 ? (
        <EmptyState>{puestos.length === 0 ? "Este departamento aún no tiene puestos." : "No se encontraron puestos con esa búsqueda."}</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Table className="table-fixed">
            <caption className="sr-only">Puestos de {nombrePropio(departamento.name)} y sus empleados</caption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Puesto</TableHead>
                <TableHead scope="col" className="w-30 text-right">Empleados</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map(({ position, empleados: total }) => (
                <TableRow key={position.id}>
                  <TableCell className={cn("truncate text-body-md", total ? "text-foreground" : "text-muted-foreground")}>{nombrePropio(position.name)}</TableCell>
                  <TableCell className={cn("text-right text-body-sm", total ? "text-foreground" : "text-muted-foreground")}>{total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  )
}
