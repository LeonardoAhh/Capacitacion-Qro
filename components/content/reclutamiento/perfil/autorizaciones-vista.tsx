"use client"

import { BadgeAlert, BadgeCheck, Clock3, ShieldAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { SectionTitle } from "@/components/ui/section-title"
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  ETIQUETA_BLOQUE,
  permisoDeProceso,
  type IluoEvaluacion,
  type IluoLineaRoja,
  type IluoProceso,
  type IluoPrueba,
  type IluoReglaOperativa,
} from "@/lib/reclutamiento/perfil"

export function AutorizacionesVista({
  procesos,
  evaluaciones,
  lineasRojas,
  pruebas,
  reglasOperativas,
  onAbrirProceso,
}: {
  procesos: readonly IluoProceso[]
  evaluaciones: ReadonlyMap<string, IluoEvaluacion>
  lineasRojas: readonly IluoLineaRoja[]
  pruebas: readonly IluoPrueba[]
  reglasOperativas: readonly IluoReglaOperativa[]
  onAbrirProceso: (proceso: IluoProceso) => void
}) {
  const sinAutorizacion: Array<{ proceso: IluoProceso; nivel: "U" | "O" }> = []
  const conAutorizacion: Array<{ proceso: IluoProceso; etiqueta: string }> = []
  const enInduccion: Array<{ proceso: IluoProceso; etiqueta: string }> = []

  for (const proceso of procesos) {
    const nivel = evaluaciones.get(proceso.id)?.nivel ?? null
    const permiso = permisoDeProceso(proceso, nivel)
    if (permiso.tipo === "sin_autorizacion" || permiso.tipo === "entrena") {
      sinAutorizacion.push({ proceso, nivel: nivel === "O" ? "O" : "U" })
    } else if (permiso.tipo === "con_autorizacion") {
      conAutorizacion.push({ proceso, etiqueta: permiso.etiqueta })
    } else {
      enInduccion.push({ proceso, etiqueta: permiso.etiqueta })
    }
  }

  const reglasActivas = lineasRojas.filter(r => r.activo)
  const pruebasActivas = pruebas.filter(p => p.activo)
  const ritmoActivo = reglasOperativas.filter(r => r.activo)

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader divided>
            <SectionTitle as="h3" count={sinAutorizacion.length}>
              Puedes ejecutar sin autorización
            </SectionTitle>
            <p className="text-body-sm text-muted-foreground">
              Procesos en nivel U u O validados para operar de principio a fin respetando tiempos compromiso y líneas rojas.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            {sinAutorizacion.length === 0 ? (
              <EmptyState
                size="sm"
                className="rounded-none border-0"
                title="Aún sin procesos en autonomía"
                description="Conforme el Coordinador valide nivel U u O en la matriz ILUO, aparecerán listados aquí."
              />
            ) : (
              <ul className="divide-y">
                {sinAutorizacion.map(({ proceso, nivel }) => (
                  <li key={proceso.id}>
                    <button
                      type="button"
                      onClick={() => onAbrirProceso(proceso)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-(--card-padding) py-2.5 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-md text-foreground">{proceso.nombre}</span>
                        <span className="block text-body-sm text-muted-foreground">{ETIQUETA_BLOQUE[proceso.bloque]}</span>
                      </span>
                      <Badge variant={nivel === "O" ? "info" : "success"} size="sm">
                        {nivel === "O" ? "O · Entrena" : "U · Autónomo"}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader divided>
            <SectionTitle as="h3" count={conAutorizacion.length + enInduccion.length}>
              Requieren visto bueno o supervisión
            </SectionTitle>
            <p className="text-body-sm text-muted-foreground">
              En nivel L ejecutas con revisión previa del Coordinador; en nivel I o sin evaluar solo observas y practicas.
            </p>
          </CardHeader>
          <CardContent className="p-0">
            {conAutorizacion.length === 0 && enInduccion.length === 0 ? (
              <EmptyState
                size="sm"
                className="rounded-none border-0"
                title="Todo tu catálogo está en autonomía"
                description="Recuerda revisar siempre las líneas rojas del bloque inferior antes de casos atípicos."
              />
            ) : (
              <ul className="divide-y">
                {conAutorizacion.map(({ proceso, etiqueta }) => (
                  <li key={proceso.id}>
                    <button
                      type="button"
                      onClick={() => onAbrirProceso(proceso)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-(--card-padding) py-2.5 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-md text-foreground">{proceso.nombre}</span>
                        <span className="block text-body-sm text-muted-foreground">{ETIQUETA_BLOQUE[proceso.bloque]}</span>
                      </span>
                      <Badge variant="warning" size="sm">{etiqueta}</Badge>
                    </button>
                  </li>
                ))}
                {enInduccion.map(({ proceso, etiqueta }) => (
                  <li key={proceso.id}>
                    <button
                      type="button"
                      onClick={() => onAbrirProceso(proceso)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-(--card-padding) py-2.5 text-left transition-colors duration-(--motion-fast-duration) hover:bg-row-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-body-md text-foreground">{proceso.nombre}</span>
                        <span className="block text-body-sm text-muted-foreground">{ETIQUETA_BLOQUE[proceso.bloque]}</span>
                      </span>
                      <Badge variant="outline" size="sm">{etiqueta}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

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
          <SectionTitle as="h3">Guía operativa y batería psicométrica</SectionTitle>
          <p className="text-body-sm text-muted-foreground">
            Operativos solo presentan Matemáticas y Machover; administrativos, técnicos, jefes y gerencias presentan la batería completa.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-padding)">
          {ritmoActivo.length > 0 && (
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {ritmoActivo.map(dato => (
                <div key={dato.id} className="rounded-md border px-3 py-2.5">
                  <dt className="text-eyebrow uppercase text-muted-foreground">{dato.titulo}</dt>
                  <dd className="mt-0.5 text-label-sm text-foreground">{dato.valor}</dd>
                </div>
              ))}
            </dl>
          )}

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
