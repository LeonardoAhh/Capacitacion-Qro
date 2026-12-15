"use client"

import { useState } from "react"
import { Plus, SquarePen, Trash2 } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { ChoiceToggle, type ChoiceOption } from "@/components/ui/choice-toggle"
import { confirm } from "@/components/ui/confirm-dialog"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SectionTitle } from "@/components/ui/section-title"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TabsBar, TabsToolbar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { Textarea } from "@/components/ui/textarea"
import { Pista } from "@/components/ui/tooltip"
import type {
  DatosLineaRoja,
  DatosPreguntaIluo,
  DatosProcesoIluo,
  DatosPruebaIluo,
} from "@/lib/reclutamiento/perfil-datos"
import {
  BLOQUES_ORDEN,
  ETAPAS_CORTE,
  ETIQUETA_ALCANCE,
  ETIQUETA_BLOQUE,
  ETIQUETA_ETAPA,
  NIVELES_ILUO,
  type AlcanceProceso,
  type BloqueProceso,
  type EtapaCorte,
  type IluoLineaRoja,
  type IluoPregunta,
  type IluoProceso,
  type IluoPrueba,
  type NivelIluo,
} from "@/lib/reclutamiento/perfil"

type TabCatalogo = "procesos" | "preguntas" | "lineas" | "pruebas"

const OPCIONES_NIVEL_META: readonly ChoiceOption<NivelIluo>[] = NIVELES_ILUO.map(n => ({
  value: n,
  label: n,
}))

const OPCIONES_ALCANCE: readonly ChoiceOption<AlcanceProceso>[] = [
  { value: "ambos", label: "A y B" },
  { value: "analista_b", label: "Solo B" },
  { value: "analista_a", label: "Solo A" },
]

const OPCIONES_ETAPA: readonly ChoiceOption<string>[] = ETAPAS_CORTE.map(e => ({
  value: String(e),
  label: `${e} días`,
}))

const LETRAS = ["A", "B", "C", "D"] as const

export function CatalogoVista({
  procesos,
  preguntas,
  lineasRojas,
  pruebas,
  onGuardarProceso,
  onEliminarProceso,
  onGuardarPregunta,
  onEliminarPregunta,
  onGuardarLineaRoja,
  onEliminarLineaRoja,
  onGuardarPrueba,
  onEliminarPrueba,
}: {
  procesos: readonly IluoProceso[]
  preguntas: readonly IluoPregunta[]
  lineasRojas: readonly IluoLineaRoja[]
  pruebas: readonly IluoPrueba[]
  onGuardarProceso: (id: string | null, datos: DatosProcesoIluo) => Promise<void>
  onEliminarProceso: (id: string) => Promise<void>
  onGuardarPregunta: (id: string | null, datos: DatosPreguntaIluo) => Promise<void>
  onEliminarPregunta: (id: string) => Promise<void>
  onGuardarLineaRoja: (id: string | null, datos: DatosLineaRoja) => Promise<void>
  onEliminarLineaRoja: (id: string) => Promise<void>
  onGuardarPrueba: (id: string | null, datos: DatosPruebaIluo) => Promise<void>
  onEliminarPrueba: (id: string) => Promise<void>
}) {
  const [tab, setTab] = useState<TabCatalogo>("procesos")
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null)

  const [editProceso, setEditProceso] = useState<IluoProceso | "nuevo" | null>(null)
  const [pBloque, setPBloque] = useState<BloqueProceso>("seleccion")
  const [pOrden, setPOrden] = useState("10")
  const [pNombre, setPNombre] = useState("")
  const [pDescripcion, setPDescripcion] = useState("")
  const [pAlcance, setPAlcance] = useState<AlcanceProceso>("ambos")
  const [pMeta30, setPMeta30] = useState<NivelIluo>("L")
  const [pMeta60, setPMeta60] = useState<NivelIluo>("U")
  const [pMeta90, setPMeta90] = useState<NivelIluo>("U")
  const [pSiempreAut, setPSiempreAut] = useState(false)
  const [pActivo, setPActivo] = useState(true)

  const [editPregunta, setEditPregunta] = useState<IluoPregunta | "nueva" | null>(null)
  const [qBloque, setQBloque] = useState<BloqueProceso>("seleccion")
  const [qEtapa, setQEtapa] = useState<string>("30")
  const [qOrden, setQOrden] = useState("10")
  const [qTexto, setQTexto] = useState("")
  const [qOpciones, setQOpciones] = useState<string[]>(["", "", "", ""])
  const [qCorrecta, setQCorrecta] = useState<string>("0")
  const [qExplicacion, setQExplicacion] = useState("")
  const [qActivo, setQActivo] = useState(true)

  const [editLinea, setEditLinea] = useState<IluoLineaRoja | "nueva" | null>(null)
  const [lOrden, setLOrden] = useState("10")
  const [lTitulo, setLTitulo] = useState("")
  const [lDetalle, setLDetalle] = useState("")
  const [lActivo, setLActivo] = useState(true)

  const [editPrueba, setEditPrueba] = useState<IluoPrueba | "nueva" | null>(null)
  const [tOrden, setTOrden] = useState("10")
  const [tNombre, setTNombre] = useState("")
  const [tCodigo, setTCodigo] = useState("")
  const [tEnfoque, setTEnfoque] = useState("")
  const [tOperativos, setTOperativos] = useState(false)
  const [tAdmin, setTAdmin] = useState(true)
  const [tActivo, setTActivo] = useState(true)

  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function abrirProceso(item: IluoProceso | "nuevo") {
    setError(null)
    if (item === "nuevo") {
      setPBloque("seleccion")
      setPOrden(String((procesos.length + 1) * 10))
      setPNombre("")
      setPDescripcion("")
      setPAlcance("ambos")
      setPMeta30("L")
      setPMeta60("U")
      setPMeta90("U")
      setPSiempreAut(false)
      setPActivo(true)
    } else {
      setPBloque(item.bloque)
      setPOrden(String(item.orden))
      setPNombre(item.nombre)
      setPDescripcion(item.descripcion ?? "")
      setPAlcance(item.alcance)
      setPMeta30(item.meta_30)
      setPMeta60(item.meta_60)
      setPMeta90(item.meta_90)
      setPSiempreAut(item.requiere_autorizacion_siempre)
      setPActivo(item.activo)
    }
    setEditProceso(item)
  }

  function abrirPregunta(item: IluoPregunta | "nueva") {
    setError(null)
    if (item === "nueva") {
      setQBloque("normatividad")
      setQEtapa("30")
      setQOrden(String((preguntas.length + 1) * 10))
      setQTexto("")
      setQOpciones(["", "", "", ""])
      setQCorrecta("0")
      setQExplicacion("")
      setQActivo(true)
    } else {
      setQBloque(item.bloque)
      setQEtapa(String(item.etapa))
      setQOrden(String(item.orden))
      setQTexto(item.pregunta)
      setQOpciones([
        item.opciones[0] ?? "",
        item.opciones[1] ?? "",
        item.opciones[2] ?? "",
        item.opciones[3] ?? "",
      ])
      setQCorrecta(String(item.respuesta_correcta))
      setQExplicacion(item.explicacion ?? "")
      setQActivo(item.activo)
    }
    setEditPregunta(item)
  }

  function abrirLinea(item: IluoLineaRoja | "nueva") {
    setError(null)
    if (item === "nueva") {
      setLOrden(String((lineasRojas.length + 1) * 10))
      setLTitulo("")
      setLDetalle("")
      setLActivo(true)
    } else {
      setLOrden(String(item.orden))
      setLTitulo(item.titulo)
      setLDetalle(item.detalle)
      setLActivo(item.activo)
    }
    setEditLinea(item)
  }

  function abrirPrueba(item: IluoPrueba | "nueva") {
    setError(null)
    if (item === "nueva") {
      setTOrden(String((pruebas.length + 1) * 10))
      setTNombre("")
      setTCodigo("")
      setTEnfoque("")
      setTOperativos(false)
      setTAdmin(true)
      setTActivo(true)
    } else {
      setTOrden(String(item.orden))
      setTNombre(item.nombre)
      setTCodigo(item.codigo)
      setTEnfoque(item.enfoque)
      setTOperativos(item.aplica_operativos)
      setTAdmin(item.aplica_administrativos)
      setTActivo(item.activo)
    }
    setEditPrueba(item)
  }

  async function guardarProceso() {
    setGuardando(true)
    setError(null)
    try {
      await onGuardarProceso(editProceso === "nuevo" || !editProceso ? null : editProceso.id, {
        bloque: pBloque,
        orden: Number(pOrden) || 0,
        nombre: pNombre,
        descripcion: pDescripcion || null,
        alcance: pAlcance,
        meta_30: pMeta30,
        meta_60: pMeta60,
        meta_90: pMeta90,
        requiere_autorizacion_siempre: pSiempreAut,
        activo: pActivo,
      })
      setEditProceso(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el proceso")
    } finally {
      setGuardando(false)
    }
  }

  async function guardarPregunta() {
    setGuardando(true)
    setError(null)
    try {
      const limpias = qOpciones.map(o => o.trim()).filter(Boolean)
      const indiceOriginal = Number(qCorrecta)
      const textoCorrecta = qOpciones[indiceOriginal]?.trim() ?? ""
      const indiceFinal = limpias.findIndex(o => o === textoCorrecta)
      await onGuardarPregunta(editPregunta === "nueva" || !editPregunta ? null : editPregunta.id, {
        bloque: qBloque,
        etapa: Number(qEtapa) as EtapaCorte,
        orden: Number(qOrden) || 0,
        pregunta: qTexto,
        opciones: limpias,
        respuesta_correcta: indiceFinal >= 0 ? indiceFinal : 0,
        explicacion: qExplicacion || null,
        activo: qActivo,
      })
      setEditPregunta(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la pregunta")
    } finally {
      setGuardando(false)
    }
  }

  async function guardarLinea() {
    setGuardando(true)
    setError(null)
    try {
      await onGuardarLineaRoja(editLinea === "nueva" || !editLinea ? null : editLinea.id, {
        orden: Number(lOrden) || 0,
        titulo: lTitulo,
        detalle: lDetalle,
        activo: lActivo,
      })
      setEditLinea(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la línea roja")
    } finally {
      setGuardando(false)
    }
  }

  async function guardarPrueba() {
    setGuardando(true)
    setError(null)
    try {
      await onGuardarPrueba(editPrueba === "nueva" || !editPrueba ? null : editPrueba.id, {
        orden: Number(tOrden) || 0,
        nombre: tNombre,
        codigo: tCodigo,
        enfoque: tEnfoque,
        aplica_operativos: tOperativos,
        aplica_administrativos: tAdmin,
        activo: tActivo,
      })
      setEditPrueba(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la prueba")
    } finally {
      setGuardando(false)
    }
  }

  async function pedirEliminar(tipo: "proceso" | "pregunta" | "linea" | "prueba", id: string, nombre: string) {
    const titulos = {
      proceso: "¿Eliminar proceso?",
      pregunta: "¿Eliminar pregunta?",
      linea: "¿Eliminar línea roja?",
      prueba: "¿Eliminar prueba psicométrica?",
    }
    const ok = await confirm({
      title: titulos[tipo],
      description: `Se eliminará «${nombre}». Si prefieres conservar historial, edítalo y márcalo como inactivo. No se puede deshacer.`,
      confirmLabel: "Eliminar",
      tone: "destructive",
    })
    if (!ok) return
    if (tipo === "proceso") await onEliminarProceso(id)
    else if (tipo === "pregunta") await onEliminarPregunta(id)
    else if (tipo === "linea") await onEliminarLineaRoja(id)
    else await onEliminarPrueba(id)
  }

  const procesosOrdenados = [...procesos].sort((a, b) => {
    const idxA = BLOQUES_ORDEN.indexOf(a.bloque)
    const idxB = BLOQUES_ORDEN.indexOf(b.bloque)
    if (idxA !== idxB) return idxA - idxB
    return a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es")
  })

  const opcionesCorrectasDisponibles: ChoiceOption<string>[] = qOpciones
    .map((texto, i) => ({ value: String(i), label: LETRAS[i], texto: texto.trim() }))
    .filter(item => item.texto.length > 0)
    .map(({ value, label }) => ({ value, label }))

  return (
    <div>
      <TabsToolbarProvider value={toolbarSlot}>
        <Tabs value={tab} onValueChange={v => setTab(v as TabCatalogo)}>
          <TabsBar slotRef={setToolbarSlot}>
            <TabsList>
              <TabsTrigger value="procesos">Procesos ({procesos.length})</TabsTrigger>
              <TabsTrigger value="preguntas">Preguntas ({preguntas.length})</TabsTrigger>
              <TabsTrigger value="lineas">Líneas rojas ({lineasRojas.length})</TabsTrigger>
              <TabsTrigger value="pruebas">Pruebas ({pruebas.length})</TabsTrigger>
            </TabsList>
          </TabsBar>

          <TabsContent value="procesos" className="mt-0 space-y-4">
            <TabsToolbar>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={() => abrirProceso("nuevo")}>
                <Plus aria-hidden="true" />
                Agregar proceso
              </Button>
            </TabsToolbar>

            <Card className="overflow-hidden">
              <CardHeader divided>
                <SectionTitle as="h3" count={procesosOrdenados.length}>Catálogo editable de procesos</SectionTitle>
                <p className="text-body-sm text-muted-foreground">
                  Los cambios se aplican de inmediato a todos los analistas sin desplegar código.
                </p>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Proceso</TableHead>
                    <TableHead className="hidden w-32 md:table-cell">Alcance</TableHead>
                    <TableHead className="hidden w-32 sm:table-cell">Metas 30/60/90</TableHead>
                    <TableHead className="hidden w-24 md:table-cell">Estado</TableHead>
                    <TableHead className="w-24 text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {procesosOrdenados.length === 0 ? (
                    <TableEmptyRow colSpan={5}>Sin procesos registrados. Usa Agregar proceso para crear el primero.</TableEmptyRow>
                  ) : (
                    procesosOrdenados.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <span className="block font-medium text-foreground">{item.nombre}</span>
                          <span className="block text-body-sm text-muted-foreground">
                            {ETIQUETA_BLOQUE[item.bloque]}
                            {item.requiere_autorizacion_siempre ? " · Siempre con autorización" : ""}
                          </span>
                          <span className="mt-1 block text-body-sm text-muted-foreground sm:hidden">
                            {`${ETIQUETA_ALCANCE[item.alcance]} · Metas ${item.meta_30}/${item.meta_60}/${item.meta_90}${item.activo ? "" : " · Inactivo"}`}
                          </span>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground md:table-cell">
                          {ETIQUETA_ALCANCE[item.alcance]}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap font-medium text-foreground sm:table-cell">
                          {`${item.meta_30} / ${item.meta_60} / ${item.meta_90}`}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap md:table-cell">
                          <Badge variant={item.activo ? "success" : "outline"} size="sm">
                            {item.activo ? "Activo" : "Inactivo"}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-0 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Pista texto="Editar proceso">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Editar ${item.nombre}`}
                                onClick={() => abrirProceso(item)}
                              >
                                <SquarePen aria-hidden="true" />
                              </Button>
                            </Pista>
                            <Pista texto="Eliminar proceso">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                destructive
                                aria-label={`Eliminar ${item.nombre}`}
                                onClick={() => void pedirEliminar("proceso", item.id, item.nombre)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </Pista>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="preguntas" className="mt-0 space-y-4">
            <TabsToolbar>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={() => abrirPregunta("nueva")}>
                <Plus aria-hidden="true" />
                Agregar pregunta
              </Button>
            </TabsToolbar>

            <Card className="overflow-hidden">
              <CardHeader divided>
                <SectionTitle as="h3" count={preguntas.length}>Banco de preguntas clave (examen)</SectionTitle>
                <p className="text-body-sm text-muted-foreground">
                  Preguntas de opción múltiple por etapa (30, 60 y 90 días) para validar conocimiento real de procedimientos y criterios.
                </p>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pregunta</TableHead>
                    <TableHead className="hidden w-28 sm:table-cell">Etapa</TableHead>
                    <TableHead className="hidden w-24 md:table-cell">Estado</TableHead>
                    <TableHead className="w-24 text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preguntas.length === 0 ? (
                    <TableEmptyRow colSpan={4}>Sin preguntas registradas. Usa Agregar pregunta para crear la primera.</TableEmptyRow>
                  ) : (
                    preguntas.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <span className="block font-medium text-foreground">{item.pregunta}</span>
                          <span className="block text-body-sm text-muted-foreground">
                            {ETIQUETA_BLOQUE[item.bloque]}
                            <span className="sm:hidden">{` · ${ETIQUETA_ETAPA[item.etapa]}`}</span>
                          </span>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">
                          {`${item.etapa} días`}
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap md:table-cell">
                          <Badge variant={item.activo ? "success" : "outline"} size="sm">
                            {item.activo ? "Activa" : "Inactiva"}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-0 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Pista texto="Editar pregunta">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Editar ${item.pregunta}`}
                                onClick={() => abrirPregunta(item)}
                              >
                                <SquarePen aria-hidden="true" />
                              </Button>
                            </Pista>
                            <Pista texto="Eliminar pregunta">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                destructive
                                aria-label={`Eliminar ${item.pregunta}`}
                                onClick={() => void pedirEliminar("pregunta", item.id, item.pregunta)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </Pista>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="lineas" className="mt-0 space-y-4">
            <TabsToolbar>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={() => abrirLinea("nueva")}>
                <Plus aria-hidden="true" />
                Agregar línea roja
              </Button>
            </TabsToolbar>

            <Card className="overflow-hidden">
              <CardHeader divided>
                <SectionTitle as="h3" count={lineasRojas.length}>Reglas permanentes de autorización</SectionTitle>
                <p className="text-body-sm text-muted-foreground">
                  Decisiones que el equipo siempre debe escalar contigo sin importar su nivel ILUO.
                </p>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Regla</TableHead>
                    <TableHead className="hidden w-28 sm:table-cell">Estado</TableHead>
                    <TableHead className="w-24 text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lineasRojas.length === 0 ? (
                    <TableEmptyRow colSpan={3}>Sin líneas rojas. Usa Agregar línea roja para registrar la primera.</TableEmptyRow>
                  ) : (
                    lineasRojas.map(regla => (
                      <TableRow key={regla.id}>
                        <TableCell>
                          <span className="block font-medium text-foreground">{regla.titulo}</span>
                          <span className="block text-body-sm text-muted-foreground">{regla.detalle}</span>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap sm:table-cell">
                          <Badge variant={regla.activo ? "destructive" : "outline"} size="sm">
                            {regla.activo ? "Activa" : "Inactiva"}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-0 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Pista texto="Editar regla">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Editar ${regla.titulo}`}
                                onClick={() => abrirLinea(regla)}
                              >
                                <SquarePen aria-hidden="true" />
                              </Button>
                            </Pista>
                            <Pista texto="Eliminar regla">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                destructive
                                aria-label={`Eliminar ${regla.titulo}`}
                                onClick={() => void pedirEliminar("linea", regla.id, regla.titulo)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </Pista>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="pruebas" className="mt-0 space-y-4">
            <TabsToolbar>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={() => abrirPrueba("nueva")}>
                <Plus aria-hidden="true" />
                Agregar prueba
              </Button>
            </TabsToolbar>

            <Card className="overflow-hidden">
              <CardHeader divided>
                <SectionTitle as="h3" count={pruebas.length}>Batería psicométrica editable</SectionTitle>
                <p className="text-body-sm text-muted-foreground">
                  Define qué pruebas aplican a operativos y cuáles a administrativos, técnicos, jefes y gerencias.
                </p>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prueba</TableHead>
                    <TableHead className="hidden w-32 sm:table-cell">Formato</TableHead>
                    <TableHead className="hidden w-40 md:table-cell">Aplica a</TableHead>
                    <TableHead className="w-24 text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pruebas.length === 0 ? (
                    <TableEmptyRow colSpan={4}>Sin pruebas registradas.</TableEmptyRow>
                  ) : (
                    pruebas.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <span className="block font-medium text-foreground">{item.nombre}</span>
                          <span className="block text-body-sm text-muted-foreground">{item.enfoque}</span>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{item.codigo}</TableCell>
                        <TableCell className="hidden whitespace-nowrap text-body-sm text-muted-foreground md:table-cell">
                          {item.aplica_operativos && item.aplica_administrativos
                            ? "Todos los niveles"
                            : item.aplica_operativos
                              ? "Solo operativos"
                              : "Admin / Técnicos / Jefes"}
                        </TableCell>
                        <TableCell className="py-0 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <Pista texto="Editar prueba">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Editar ${item.nombre}`}
                                onClick={() => abrirPrueba(item)}
                              >
                                <SquarePen aria-hidden="true" />
                              </Button>
                            </Pista>
                            <Pista texto="Eliminar prueba">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                destructive
                                aria-label={`Eliminar ${item.nombre}`}
                                onClick={() => void pedirEliminar("prueba", item.id, item.nombre)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </Pista>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>
        </Tabs>
      </TabsToolbarProvider>

      <ResponsiveShell
        open={editProceso !== null}
        onClose={() => setEditProceso(null)}
        size="lg"
        title={editProceso === "nuevo" ? "Nuevo proceso ILUO" : "Editar proceso ILUO"}
      >
        <ModalHeader
          title={editProceso === "nuevo" ? "Nuevo proceso ILUO" : "Editar proceso ILUO"}
          onClose={() => setEditProceso(null)}
        />
        <ModalBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field id="proc-bloque" label="Bloque" required>
              <Select value={pBloque} onValueChange={v => setPBloque(v as BloqueProceso)}>
                <SelectTrigger id="proc-bloque"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BLOQUES_ORDEN.map(b => (
                    <SelectItem key={b} value={b}>{ETIQUETA_BLOQUE[b]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Orden">
              <Input type="number" min={0} value={pOrden} onChange={e => setPOrden(e.target.value)} />
            </Field>
          </div>

          <Field label="Nombre del proceso" required>
            <Input value={pNombre} onChange={e => setPNombre(e.target.value)} placeholder="Ejemplo: Pruebas operativas (Matemáticas y Machover)" />
          </Field>

          <Field label="Descripción o criterio de pase" hint="Explica herramientas, entregables o evidencia esperada para subir de nivel.">
            <Textarea rows={3} value={pDescripcion} onChange={e => setPDescripcion(e.target.value)} placeholder="Criterio concreto que el analista debe demostrar" />
          </Field>

          <ChoiceToggle id="proc-alcance" label="Aplica para" value={pAlcance} options={OPCIONES_ALCANCE} onChange={setPAlcance} className="grid-cols-3" />

          <div className="grid gap-4 sm:grid-cols-3">
            <ChoiceToggle id="proc-m30" label="Meta 30 días" value={pMeta30} options={OPCIONES_NIVEL_META} onChange={setPMeta30} className="grid-cols-4" />
            <ChoiceToggle id="proc-m60" label="Meta 60 días" value={pMeta60} options={OPCIONES_NIVEL_META} onChange={setPMeta60} className="grid-cols-4" />
            <ChoiceToggle id="proc-m90" label="Meta 90 días" value={pMeta90} options={OPCIONES_NIVEL_META} onChange={setPMeta90} className="grid-cols-4" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <div>
                <p className="text-label-sm text-foreground">Requiere autorización siempre</p>
                <p className="text-body-sm text-muted-foreground">Incluso si alcanza nivel U u O, se mostrará como proceso con visto bueno obligatorio.</p>
              </div>
              <Switch checked={pSiempreAut} onCheckedChange={setPSiempreAut} aria-label="Requiere autorización siempre" />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <div>
                <p className="text-label-sm text-foreground">Proceso activo</p>
                <p className="text-body-sm text-muted-foreground">Si lo desactivas, deja de contar en los avances sin borrar evaluaciones previas.</p>
              </div>
              <Switch checked={pActivo} onCheckedChange={setPActivo} aria-label="Proceso activo" />
            </div>
          </div>

          <InlineError>{error}</InlineError>
        </ModalBody>
        <ModalFooter onCancel={() => setEditProceso(null)} confirmLabel="Guardar proceso" onConfirm={() => void guardarProceso()} saving={guardando} />
      </ResponsiveShell>

      <ResponsiveShell
        open={editPregunta !== null}
        onClose={() => setEditPregunta(null)}
        size="lg"
        title={editPregunta === "nueva" ? "Nueva pregunta clave" : "Editar pregunta clave"}
      >
        <ModalHeader
          title={editPregunta === "nueva" ? "Nueva pregunta clave" : "Editar pregunta clave"}
          onClose={() => setEditPregunta(null)}
        />
        <ModalBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field id="preg-bloque" label="Bloque" required>
              <Select value={qBloque} onValueChange={v => setQBloque(v as BloqueProceso)}>
                <SelectTrigger id="preg-bloque"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BLOQUES_ORDEN.map(b => (
                    <SelectItem key={b} value={b}>{ETIQUETA_BLOQUE[b]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Orden">
              <Input type="number" min={0} value={qOrden} onChange={e => setQOrden(e.target.value)} />
            </Field>
          </div>

          <ChoiceToggle id="preg-etapa" label="Etapa" value={qEtapa} options={OPCIONES_ETAPA} onChange={setQEtapa} className="grid-cols-3" />

          <Field label="Pregunta" required>
            <Textarea rows={2} value={qTexto} onChange={e => setQTexto(e.target.value)} placeholder="Escribe el caso o pregunta de procedimiento" />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            {LETRAS.map((letra, idx) => (
              <Field key={letra} label={`Opción ${letra}`} required={idx < 2}>
                <Input
                  value={qOpciones[idx] ?? ""}
                  onChange={e => setQOpciones(prev => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                  placeholder={idx < 2 ? "Opción obligatoria" : "Opción opcional"}
                />
              </Field>
            ))}
          </div>

          {opcionesCorrectasDisponibles.length >= 2 && (
            <ChoiceToggle
              id="preg-correcta"
              label="Respuesta correcta"
              value={qCorrecta}
              options={opcionesCorrectasDisponibles}
              onChange={setQCorrecta}
              className="grid-cols-4"
            />
          )}

          <Field label="Explicación o referencia" hint="Se muestra al analista al responder para reforzar el procedimiento correcto.">
            <Textarea rows={2} value={qExplicacion} onChange={e => setQExplicacion(e.target.value)} placeholder="Ejemplo: según IT-ADM-003..." />
          </Field>

          <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
            <div>
              <p className="text-label-sm text-foreground">Pregunta activa</p>
              <p className="text-body-sm text-muted-foreground">Visible para el analista en el apartado Evaluación.</p>
            </div>
            <Switch checked={qActivo} onCheckedChange={setQActivo} aria-label="Pregunta activa" />
          </div>

          <InlineError>{error}</InlineError>
        </ModalBody>
        <ModalFooter onCancel={() => setEditPregunta(null)} confirmLabel="Guardar pregunta" onConfirm={() => void guardarPregunta()} saving={guardando} />
      </ResponsiveShell>

      <ResponsiveShell
        open={editLinea !== null}
        onClose={() => setEditLinea(null)}
        size="md"
        title={editLinea === "nueva" ? "Nueva línea roja" : "Editar línea roja"}
      >
        <ModalHeader
          title={editLinea === "nueva" ? "Nueva línea roja" : "Editar línea roja"}
          onClose={() => setEditLinea(null)}
        />
        <ModalBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Título de la regla" required>
              <Input value={lTitulo} onChange={e => setLTitulo(e.target.value)} placeholder="Ejemplo: Excepciones documentales" />
            </Field>
            <Field label="Orden">
              <Input type="number" min={0} value={lOrden} onChange={e => setLOrden(e.target.value)} />
            </Field>
          </div>

          <Field label="Detalle" required>
            <Textarea rows={4} value={lDetalle} onChange={e => setLDetalle(e.target.value)} placeholder="Explica qué requiere autorización previa del Coordinador" />
          </Field>

          <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
            <div>
              <p className="text-label-sm text-foreground">Regla activa</p>
              <p className="text-body-sm text-muted-foreground">Visible para todo el equipo en el apartado Autorizaciones.</p>
            </div>
            <Switch checked={lActivo} onCheckedChange={setLActivo} aria-label="Regla activa" />
          </div>

          <InlineError>{error}</InlineError>
        </ModalBody>
        <ModalFooter onCancel={() => setEditLinea(null)} confirmLabel="Guardar regla" onConfirm={() => void guardarLinea()} saving={guardando} />
      </ResponsiveShell>

      <ResponsiveShell
        open={editPrueba !== null}
        onClose={() => setEditPrueba(null)}
        size="md"
        title={editPrueba === "nueva" ? "Nueva prueba psicométrica" : "Editar prueba psicométrica"}
      >
        <ModalHeader
          title={editPrueba === "nueva" ? "Nueva prueba psicométrica" : "Editar prueba psicométrica"}
          onClose={() => setEditPrueba(null)}
        />
        <ModalBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
            <Field label="Nombre de la prueba" required>
              <Input value={tNombre} onChange={e => setTNombre(e.target.value)} placeholder="Ejemplo: Prueba de Machover" />
            </Field>
            <Field label="Orden">
              <Input type="number" min={0} value={tOrden} onChange={e => setTOrden(e.target.value)} />
            </Field>
          </div>

          <Field label="Código o formato" required>
            <Input value={tCodigo} onChange={e => setTCodigo(e.target.value)} placeholder="Ejemplo: RG-REC-008" />
          </Field>

          <Field label="Qué evalúa" required>
            <Textarea rows={2} value={tEnfoque} onChange={e => setTEnfoque(e.target.value)} placeholder="Breve descripción del objetivo de la prueba" />
          </Field>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <div>
                <p className="text-label-sm text-foreground">Aplica a operativos</p>
                <p className="text-body-sm text-muted-foreground">Puestos operativos de planta.</p>
              </div>
              <Switch checked={tOperativos} onCheckedChange={setTOperativos} aria-label="Aplica a operativos" />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <div>
                <p className="text-label-sm text-foreground">Aplica a administrativos, técnicos, jefes y gerencias</p>
                <p className="text-body-sm text-muted-foreground">Batería completa.</p>
              </div>
              <Switch checked={tAdmin} onCheckedChange={setTAdmin} aria-label="Aplica a administrativos, técnicos, jefes y gerencias" />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <div>
                <p className="text-label-sm text-foreground">Prueba activa</p>
                <p className="text-body-sm text-muted-foreground">Visible en la guía de Autorizaciones.</p>
              </div>
              <Switch checked={tActivo} onCheckedChange={setTActivo} aria-label="Prueba activa" />
            </div>
          </div>

          <InlineError>{error}</InlineError>
        </ModalBody>
        <ModalFooter onCancel={() => setEditPrueba(null)} confirmLabel="Guardar prueba" onConfirm={() => void guardarPrueba()} saving={guardando} />
      </ResponsiveShell>
    </div>
  )
}
