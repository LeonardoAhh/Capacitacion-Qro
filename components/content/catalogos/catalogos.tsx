"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { useCallback, useEffect, useState } from "react"
import { Building2, ClipboardList, EllipsisVertical, Pencil, Scale, SlidersHorizontal, UserMinus, UserSearch, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { HeaderSearch } from "@/components/ui/header-search"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { ErrorState } from "@/components/ui/error-state"
import { useRole } from "@/lib/hooks"
import { cargarCatalogoAdmin, type CatalogoAdmin, type DepartamentoAdmin, type GrupoAdmin } from "@/lib/catalogos/administrar"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { DepartamentoDialog } from "./departamento-dialog"
import { GrupoDialog } from "./grupo-dialog"
import { BotonNuevo } from "./catalogo-partes"
import { SkeletonList } from "@/components/ui/skeleton"
import { PlantillaAutorizadaTab } from "./plantilla-autorizada-tab"
import { ReclutadoresTab } from "./reclutadores-tab"
import { MotivosBajaTab } from "./motivos-baja-tab"
import { ParametrosTab } from "./parametros-tab"
import { PerfilesPuestoTab } from "./perfiles-puesto-tab"

type Apartado = "departamentos" | "evaluadores" | "plantilla" | "reclutadores" | "motivos-baja" | "parametros" | "perfiles"

const SECCIONES: readonly SectionNavItem<Apartado>[] = [
  { id: "departamentos", label: "Departamentos", icon: Building2 },
  { id: "perfiles", label: "Perfiles de puesto", icon: ClipboardList },
  { id: "evaluadores", label: "Evaluadores", icon: Users },
  { id: "plantilla", label: "Plantilla autorizada", icon: Scale },
  { id: "reclutadores", label: "Reclutadores", icon: UserSearch },
  { id: "motivos-baja", label: "Motivos de baja", icon: UserMinus },
  { id: "parametros", label: "Parámetros", icon: SlidersHorizontal },
]

const NOTE = "text-body-md text-muted-foreground"

/** Lista para la tabla: nombres separados por coma, o un guion si no hay. */
const lista = (nombres: string[]) => nombres.length ? nombres.map(nombrePropio).join(", ") : "—"

/**
 * Catálogos de la organización (solo dev): departamentos con sus áreas y jefes, grupos de
 * evaluadores, plantilla autorizada por área y puesto, y reclutadores. Lo que se guarda aquí lo leen
 * Plantilla, Desempeño, DNC, Exámenes, Seguridad y Reclutamiento.
 */
export default function Catalogos() {
  const { role, loading: checking } = useRole()
  const canManage = !checking && role === "dev"
  const [apartado, setApartado] = useState<Apartado>("departamentos")
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  const [catalogo, setCatalogo] = useState<CatalogoAdmin | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setCatalogo(await cargarCatalogoAdmin())
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudo cargar el catálogo"))
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
    if (canManage) void cargar()
  }, [canManage, cargar])

  if (checking) return <p className={NOTE}>Verificando acceso…</p>
  if (!canManage) return <p role="alert" className={NOTE}>No tienes acceso a los catálogos.</p>

  return (
    <TabsToolbarProvider value={toolbar}>
      <SectionNavLayout label="Apartados de catálogos" items={SECCIONES} value={apartado} onValueChange={setApartado}>
        <TabsBar slotRef={setToolbar} />
        {error ? (
          <ErrorState title="No se pudo cargar el catálogo" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
        ) : apartado === "departamentos" ? (
          <DepartamentosTab catalogo={catalogo} onCambio={cargar} />
        ) : apartado === "evaluadores" ? (
          <EvaluadoresTab catalogo={catalogo} onCambio={cargar} />
        ) : apartado === "plantilla" ? (
          <PlantillaAutorizadaTab catalogo={catalogo} />
        ) : apartado === "reclutadores" ? (
          <ReclutadoresTab />
        ) : apartado === "motivos-baja" ? (
          <MotivosBajaTab />
        ) : apartado === "perfiles" ? (
          <PerfilesPuestoTab />
        ) : (
          <ParametrosTab />
        )}
      </SectionNavLayout>
    </TabsToolbarProvider>
  )
}

/** Menú ⋮ de una fila con Editar, como en Plantilla › Puestos. */
function MenuFila({ nombre, onEditar }: { nombre: string; onEditar: () => void }) {
  return (
    <TableCell className="px-1 py-0 text-center" onClick={event => event.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Más opciones para ${nombre}`}>
            <EllipsisVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEditar}><Pencil aria-hidden="true" />Editar</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </TableCell>
  )
}

function DepartamentosTab({ catalogo, onCambio }: { catalogo: CatalogoAdmin | null; onCambio: () => Promise<void> }) {
  const [busqueda, setBusqueda] = useState("")
  // id del departamento abierto; "nuevo" para el alta. Se lee del catálogo para ver lo último guardado.
  const [abierto, setAbierto] = useState<string | null>(null)
  const departamentos = catalogo?.departamentos ?? []
  const editando = departamentos.find(d => d.id === abierto) ?? null
  const q = busqueda.trim().toLowerCase()
  const filtrados = q
    ? departamentos.filter(d => [d.name, ...d.areas.map(a => a.name), ...d.jefes.map(j => j.nombre)].some(texto => texto.toLowerCase().includes(q)))
    : departamentos

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar departamento" placeholder="Buscar departamento, área o jefe…" value={busqueda} onValueChange={setBusqueda} />
        <BotonNuevo label="Nuevo departamento" onClick={() => setAbierto("nuevo")} />
      </TabsToolbar>

      {!catalogo ? <SkeletonList label="Cargando departamentos" />
        : filtrados.length === 0 ? <EmptyState>{departamentos.length === 0 ? "Aún no hay departamentos." : "No se encontraron departamentos con esa búsqueda."}</EmptyState>
        : <Card className="overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Departamentos con sus áreas y jefes</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Departamento</TableHead>
                  <TableHead scope="col" className="hidden md:table-cell">Áreas</TableHead>
                  <TableHead scope="col" className="hidden w-64 sm:table-cell">Jefes</TableHead>
                  <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map((departamento: DepartamentoAdmin) => (
                  <TableRow key={departamento.id} className="cursor-pointer" onClick={() => setAbierto(departamento.id)}>
                    <TableCell>
                      <span className="block truncate text-label-sm text-foreground">{nombrePropio(departamento.name)}</span>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{lista(departamento.jefes.map(j => j.nombre))}</span>
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{lista(departamento.areas.map(a => a.name))}</TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{lista(departamento.jefes.map(j => j.nombre))}</TableCell>
                    <MenuFila nombre={nombrePropio(departamento.name)} onEditar={() => setAbierto(departamento.id)} />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>}

      <DepartamentoDialog open={abierto !== null} departamento={editando} onClose={() => setAbierto(null)} onCambio={onCambio} />
    </div>
  )
}

function EvaluadoresTab({ catalogo, onCambio }: { catalogo: CatalogoAdmin | null; onCambio: () => Promise<void> }) {
  const [busqueda, setBusqueda] = useState("")
  const [abierto, setAbierto] = useState<string | null>(null)
  const grupos = catalogo?.grupos ?? []
  const departamentos = catalogo?.departamentos ?? []
  const nombreDepartamento = new Map(departamentos.map(d => [d.id, d.name]))
  const editando = grupos.find(g => g.id === abierto) ?? null
  const evaluaA = (grupo: GrupoAdmin) => grupo.department_id ? nombrePropio(nombreDepartamento.get(grupo.department_id) ?? "—") : "Todos los departamentos"
  const q = busqueda.trim().toLowerCase()
  const filtrados = q
    ? grupos.filter(g => [g.name, evaluaA(g), ...g.evaluadores.map(e => e.nombre)].some(texto => texto.toLowerCase().includes(q)))
    : grupos

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar grupo" placeholder="Buscar grupo o evaluador…" value={busqueda} onValueChange={setBusqueda} />
        <BotonNuevo label="Nuevo grupo" onClick={() => setAbierto("nuevo")} />
      </TabsToolbar>

      {!catalogo ? <SkeletonList label="Cargando grupos de evaluadores" />
        : filtrados.length === 0 ? <EmptyState>{grupos.length === 0 ? "Aún no hay grupos de evaluadores." : "No se encontraron grupos con esa búsqueda."}</EmptyState>
        : <Card className="overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Grupos de evaluadores, en el orden en que se ofrecen al evaluar</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Grupo</TableHead>
                  <TableHead scope="col" className="hidden w-56 sm:table-cell">Evalúa a</TableHead>
                  <TableHead scope="col" className="hidden md:table-cell">Evaluadores</TableHead>
                  <TableHead scope="col" className="w-14 px-1"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map(grupo => (
                  <TableRow key={grupo.id} className="cursor-pointer" onClick={() => setAbierto(grupo.id)}>
                    <TableCell>
                      <span className="block truncate text-label-sm text-foreground">{grupo.name}</span>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{evaluaA(grupo)}</span>
                    </TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{evaluaA(grupo)}</TableCell>
                    <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{lista(grupo.evaluadores.map(e => e.nombre))}</TableCell>
                    <MenuFila nombre={grupo.name} onEditar={() => setAbierto(grupo.id)} />
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>}

      <GrupoDialog open={abierto !== null} grupo={editando} departamentos={departamentos}
        siguienteOrden={grupos.reduce((max, g) => Math.max(max, g.orden + 1), 0)}
        onClose={() => setAbierto(null)} onCambio={onCambio} />
    </div>
  )
}
