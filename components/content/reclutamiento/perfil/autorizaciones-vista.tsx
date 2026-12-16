"use client"

import { BadgeAlert, BadgeCheck, Clock3, ShieldAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { SectionTitle } from "@/components/ui/section-title"
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { IluoLineaRoja, IluoPrueba } from "@/lib/reclutamiento/perfil"

/** Lo que siempre pide autorización (líneas rojas) y qué pruebas aplica cada perfil. */
export function AutorizacionesVista({
  lineasRojas,
  pruebas,
}: {
  lineasRojas: readonly IluoLineaRoja[]
  pruebas: readonly IluoPrueba[]
}) {
  const reglasActivas = lineasRojas.filter(r => r.activo)
  const pruebasActivas = pruebas.filter(p => p.activo)

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <CardHeader divided>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle as="h3" count={reglasActivas.length}>
              Líneas rojas: siempre requieren autorización del Coordinador
            </SectionTitle>
            <Badge variant="destructive" size="sm" icon={ShieldAlert}>Sin excepción</Badge>
          </div>
          <p className="text-body-sm text-muted-foreground">
            Aplican a todos los analistas sin importar su antigüedad o nivel ILUO.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          {reglasActivas.length === 0 ? (
            <EmptyState
              size="sm"
              className="rounded-none border-0"
              title="Sin líneas rojas registradas"
              description="El Coordinador puede agregar reglas de autorización permanente desde el apartado Catálogo."
            />
          ) : (
            <ul className="divide-y">
              {reglasActivas.map(regla => (
                <li key={regla.id} className="flex items-start gap-3 px-(--card-padding) py-3">
                  <BadgeAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-label-sm text-foreground">{regla.titulo}</p>
                    <p className="text-body-md text-muted-foreground">{regla.detalle}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader divided>
          <SectionTitle as="h3">Batería psicométrica</SectionTitle>
          <p className="text-body-sm text-muted-foreground">
            Operativos solo presentan Matemáticas y Machover; administrativos, técnicos, jefes y gerencias presentan la batería completa.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-padding)">
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prueba</TableHead>
                  <TableHead className="hidden md:table-cell">Formato</TableHead>
                  <TableHead className="hidden sm:table-cell">Operativos</TableHead>
                  <TableHead className="hidden sm:table-cell">Admin / Técnicos / Jefes / Gerencias</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pruebasActivas.length === 0 ? (
                  <TableEmptyRow colSpan={4}>Sin pruebas registradas en el catálogo.</TableEmptyRow>
                ) : (
                  pruebasActivas.map(prueba => (
                    <TableRow key={prueba.id}>
                      <TableCell>
                        <span className="block font-medium text-foreground">{prueba.nombre}</span>
                        <span className="block text-body-sm text-muted-foreground">{prueba.enfoque}</span>
                        <span className="mt-1 block text-body-sm text-muted-foreground sm:hidden">
                          {`${prueba.codigo} · ${prueba.aplica_operativos ? "Operativos y Admin/Técnicos/Jefes/Gerencias" : "Solo Admin/Técnicos/Jefes/Gerencias"}`}
                        </span>
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{prueba.codigo}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {prueba.aplica_operativos ? (
                          <Badge variant="success" size="sm" icon={BadgeCheck}>Aplica</Badge>
                        ) : (
                          <span className="text-body-sm text-muted-foreground">No aplica</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {prueba.aplica_administrativos ? (
                          <Badge variant="success" size="sm" icon={BadgeCheck}>Aplica</Badge>
                        ) : (
                          <span className="text-body-sm text-muted-foreground">No aplica</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <p className="flex items-start gap-1.5 text-body-sm text-muted-foreground">
            <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>Las pruebas de perfiles clave se integran en el informe de evaluación antes de presentar la terna al líder de área.</span>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
