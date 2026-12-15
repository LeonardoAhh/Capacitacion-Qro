"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Field } from "@/components/ui/field"
import { HeaderSearch } from "@/components/ui/header-search"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SkeletonList } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsToolbar } from "@/components/ui/tabs-toolbar"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { cargarPerfilesCatalogo, guardarPerfil, sumaPesos, validarPerfil, type DatosPerfil, type PerfilCatalogo } from "@/lib/perfil-puesto/perfiles"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { BotonNuevo } from "./catalogo-partes"

/**
 * Perfiles de puesto (solo dev): los requisitos con su peso y el % aprobatorio que se usan en Plantilla ›
 * Perfil de Puesto. No se borran: desactivar lo quita del Perfil de Puesto; lo ya capturado no cambia.
 */
export function PerfilesPuestoTab() {
  const [perfiles, setPerfiles] = useState<PerfilCatalogo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState("")
  const [editando, setEditando] = useState<PerfilCatalogo | "nuevo" | null>(null)

  const cargar = useCallback(async () => {
    try {
      setPerfiles(await cargarPerfilesCatalogo())
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los perfiles de puesto"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar los perfiles de puesto" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />

  const q = busqueda.trim().toLowerCase()
  const filtrados = (perfiles ?? []).filter(p => !q || [p.nombre, ...p.requisitos.map(r => r.requisito)].some(texto => texto.toLowerCase().includes(q)))

  return (
    <div className="space-y-4">
      <TabsToolbar>
        <HeaderSearch label="Buscar perfil de puesto" placeholder="Buscar puesto o requisito…" value={busqueda} onValueChange={setBusqueda} />
        <BotonNuevo label="Nuevo perfil" onClick={() => setEditando("nuevo")} />
      </TabsToolbar>

      {!perfiles ? <SkeletonList label="Cargando perfiles de puesto" />
        : filtrados.length === 0 ? <EmptyState>{perfiles.length === 0 ? "Aún no hay perfiles de puesto." : "Ningún perfil coincide con la búsqueda."}</EmptyState>
        : <Card className="min-w-0 overflow-hidden">
            <Table className="table-fixed">
              <caption className="sr-only">Perfiles de puesto con sus requisitos y aprobatorio</caption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Puesto</TableHead>
                  <TableHead scope="col" className="hidden w-32 text-right sm:table-cell">Requisitos</TableHead>
                  <TableHead scope="col" className="hidden w-32 text-right sm:table-cell">Aprobatorio</TableHead>
                  <TableHead scope="col" className="w-28">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtrados.map(p => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => setEditando(p)}>
                    <TableCell>
                      <button type="button" onClick={event => { event.stopPropagation(); setEditando(p) }}
                        className="block w-full truncate rounded-md text-left text-label-sm text-foreground">{p.nombre}</button>
                      <span className="block truncate text-body-sm text-muted-foreground sm:hidden">{p.requisitos.length} requisitos · {p.aprobatorio}%</span>
                    </TableCell>
                    <TableCell className="hidden text-right sm:table-cell">{p.requisitos.length}</TableCell>
                    <TableCell className="hidden text-right sm:table-cell">{p.aprobatorio}%</TableCell>
                    <TableCell>{p.activo ? <Badge variant="success" size="sm">Activo</Badge> : <Badge variant="secondary" size="sm">Inactivo</Badge>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>}

      <PerfilDialog perfil={editando} onClose={() => setEditando(null)} onGuardado={cargar} />
    </div>
  )
}

const VACIO: DatosPerfil = { nombre: "", requisitos: [{ requisito: "", peso: 0 }], aprobatorio: 70, activo: true }

/** Alta y edición de un perfil. Se guarda con botón: los pesos solo son válidos cuando suman 100. */
function PerfilDialog({ perfil, onClose, onGuardado }: {
  perfil: PerfilCatalogo | "nuevo" | null
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const id = useId()
  const nuevo = perfil === "nuevo"
  const [datos, setDatos] = useState<DatosPerfil>(VACIO)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(perfil, actual => {
    if (!actual) return
    setDatos(actual === "nuevo" ? VACIO : { nombre: actual.nombre, requisitos: actual.requisitos.map(r => ({ ...r })), aprobatorio: actual.aprobatorio, activo: actual.activo })
    setError(null)
  })

  const cambiar = (cambios: Partial<DatosPerfil>) => { setDatos(actual => ({ ...actual, ...cambios })); setError(null) }
  const cambiarRequisito = (indice: number, cambios: Partial<DatosPerfil["requisitos"][number]>) =>
    cambiar({ requisitos: datos.requisitos.map((r, i) => i === indice ? { ...r, ...cambios } : r) })
  const suma = sumaPesos(datos.requisitos)

  async function guardar() {
    const problema = validarPerfil(datos)
    if (problema) { setError(problema); return }
    setGuardando(true)
    const fallo = await guardarPerfil(nuevo || !perfil ? null : perfil.id, datos)
    setGuardando(false)
    if (fallo) { setError(fallo); return }
    notify.success(nuevo ? "Perfil agregado" : "Perfil guardado")
    await onGuardado()
    onClose()
  }

  const titulo = nuevo || !perfil ? "Nuevo perfil de puesto" : perfil.nombre

  return (
    <ResponsiveShell open={perfil !== null} onClose={onClose} size="lg" title={titulo}>
      <ModalHeader title={titulo} onClose={onClose} />
      <ModalBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <Field label="Puesto" hint="Sin categoría: sirve para A, B, C… del puesto.">
            <Input id={`${id}-nombre`} autoComplete="off" maxLength={120} value={datos.nombre} onChange={event => cambiar({ nombre: event.target.value })} />
          </Field>
          <Field label="Aprobatorio (%)">
            <Input id={`${id}-aprobatorio`} type="number" inputMode="numeric" min={1} max={100} value={datos.aprobatorio || ""}
              onChange={event => cambiar({ aprobatorio: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) })} />
          </Field>
        </div>

        <fieldset className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <legend className="text-label-sm text-foreground">Requisitos</legend>
            <span className={suma === 100 ? "text-body-sm text-success" : "text-body-sm text-warning-deep"} aria-live="polite">Suman {suma}% de 100%</span>
          </div>
          <ul className="space-y-2">
            {datos.requisitos.map((r, indice) => (
              <li key={indice} className="flex items-start gap-2">
                <Input aria-label={`Requisito ${indice + 1}`} autoComplete="off" maxLength={200} value={r.requisito} className="min-w-0 flex-1"
                  onChange={event => cambiarRequisito(indice, { requisito: event.target.value })} />
                <Input aria-label={`Peso del requisito ${indice + 1} (%)`} type="number" inputMode="numeric" min={1} max={100} value={r.peso || ""} className="w-20 shrink-0"
                  onChange={event => cambiarRequisito(indice, { peso: Number(event.target.value.replace(/\D/g, "").slice(0, 3)) })} />
                <Button destructive type="button" variant="ghost" size="icon" disabled={datos.requisitos.length === 1}
                  onClick={() => cambiar({ requisitos: datos.requisitos.filter((_, i) => i !== indice) })} aria-label={`Quitar el requisito ${indice + 1}`}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <Button type="button" variant="outline" size="sm" onClick={() => cambiar({ requisitos: [...datos.requisitos, { requisito: "", peso: 0 }] })}>
            <Plus aria-hidden="true" />Agregar requisito
          </Button>
        </fieldset>

        {!nuevo && (
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <Label htmlFor={`${id}-activo`} className="cursor-pointer">Activo</Label>
              <p id={`${id}-activo-ayuda`} className="mt-1 text-body-sm text-muted-foreground">Apagado: el puesto deja de mostrar perfil; lo ya capturado no cambia.</p>
            </div>
            <Switch id={`${id}-activo`} checked={datos.activo} onCheckedChange={activo => cambiar({ activo })} aria-describedby={`${id}-activo-ayuda`} />
          </div>
        )}
        <InlineError>{error}</InlineError>
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} confirmLabel={nuevo ? "Agregar" : "Guardar"} saving={guardando} />
    </ResponsiveShell>
  )
}
