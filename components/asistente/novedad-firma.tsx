"use client"

import { BadgeCheck, ClipboardCheck, FolderCheck, Gauge, KeyRound, LayoutGrid, Leaf, ListChecks, PenLine, Printer, Shirt, Timer, Zap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SignaturePad } from "@/components/ui/signature-pad"
import { NovedadConversada, type TemaConversado } from "./novedad-conversada"

/** Invitación a proponer procesos para integrar, con lo que se gana al hacerlo. */
function MuestraMenosPapel() {
  const beneficios = [
    { icon: Zap, texto: "Más automático" },
    { icon: Gauge, texto: "Más eficiente" },
    { icon: Timer, texto: "Menos tiempo" },
    { icon: LayoutGrid, texto: "Todo en un lugar" },
    { icon: FolderCheck, texto: "Más orden" },
    { icon: ListChecks, texto: "Más control" },
  ]
  return (
    <div className="space-y-2.5 rounded-md border bg-card p-2.5">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-body-sm text-foreground">
        {beneficios.map(({ icon: Icono, texto }) => (
          <li key={texto} className="flex items-center gap-2">
            <Icono className="size-4 shrink-0 text-success" aria-hidden="true" />{texto}
          </li>
        ))}
      </ul>
      {/* Preguntas para pensar en el proceso a proponer. */}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5 border-t pt-2.5 text-body-sm font-medium text-foreground">
        {["¿Qué te quita más tiempo?", "¿Dónde capturas más?", "¿Qué tardas en buscar?", "¿Qué sigue en papel o Excel?"].map(pregunta => (
          <li key={pregunta}>{pregunta}</li>
        ))}
      </ul>
      <p className="text-body-sm text-muted-foreground">Cuentanos tu idea y la volvemos real.</p>
    </div>
  )
}

/** Cuadro de firma real para probar con el dedo o el mouse; no se guarda nada. */
function MuestraFirma() {
  return <SignaturePad label="Prueba aquí tu firma" onChange={() => {}} className="max-w-xs" />
}

/** Fila de Cumplimiento con el botón de firma de Recursos Humanos. */
function MuestraCumplimiento() {
  return (
    <div className="flex items-center gap-3 rounded-md border bg-card px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-label-sm text-foreground">Mariana López · #1234</p>
        <p className="text-body-sm text-muted-foreground">92% · Firmada</p>
      </div>
      <Button type="button" variant="outline" size="sm" tabIndex={-1} aria-hidden="true" className="pointer-events-none">
        <PenLine aria-hidden="true" />Firmar
      </Button>
    </div>
  )
}

/** Línea de firmas del formato impreso con una firmada en pantalla y dos por firmar. */
function MuestraFormato() {
  return (
    <div className="grid grid-cols-3 gap-3 rounded-md border bg-card px-3 pb-2 pt-6 text-center text-body-sm text-muted-foreground">
      {["Evaluador", "Evaluado", "Recursos Humanos"].map((rol, i) => (
        <div key={rol} className="relative border-t pt-1">
          {i === 0 && (
            <svg aria-hidden="true" viewBox="0 0 120 30" className="absolute inset-x-0 bottom-full mx-auto h-6 text-foreground">
              <path d="M8 22 Q20 4 30 18 T52 14 Q62 8 70 20 T100 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          )}
          {rol}
        </div>
      ))}
    </div>
  )
}

/** Vista compacta de distribución de lockers (ocupado y disponible automático). */
function MuestraLockers() {
  return (
    <div className="space-y-1.5 rounded-md border bg-card px-3 py-2">
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="tabular-nums text-foreground">Locker 67 · Playera L · Calzado 24</span>
        <Badge variant="success" size="sm">Ocupado</Badge>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-1.5 text-body-sm">
        <span className="tabular-nums text-muted-foreground">Locker 19 · Liberado por baja</span>
        <Badge variant="info" size="sm">Disponible</Badge>
      </div>
    </div>
  )
}

/** Vista compacta de dotación de uniformes (3 inventarios, firma y requisición). */
function MuestraUniformes() {
  return (
    <div className="space-y-1.5 rounded-md border bg-card px-3 py-2">
      <div className="flex items-center justify-between gap-2 text-body-sm">
        <span className="tabular-nums text-foreground">Nuevo ingreso (30 días) · Cuello redondo</span>
        <Badge variant="warning" size="sm">Pendiente</Badge>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-1.5 text-body-sm text-muted-foreground">
        <span>Aniversario · Polo H/M (3 playeras, 1 calzado)</span>
        <span className="inline-flex shrink-0 items-center gap-1 text-success">
          <BadgeCheck className="size-3.5" aria-hidden="true" />
          Con firma
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t pt-1.5 text-body-sm text-muted-foreground">
        <span>Requisición RG-PRO-003 con anexo de tallas</span>
        <Badge variant="secondary" size="sm">Carta B/N</Badge>
      </div>
    </div>
  )
}

const TEMAS: readonly TemaConversado[] = [
  {
    id: "menos-papel",
    icon: Leaf,
    titulo: "Menos papel",
    pregunta: "¿Qué es Menos papel?",
    respuesta: "Es la iniciativa por el medio ambiente: queremos que tus procesos sean digitales y automáticos, para que ahorres tiempo y tengas todo en un lugar.",
    entrega: <MuestraMenosPapel />,
  },
  {
    id: "firmar",
    icon: PenLine,
    titulo: "Firmar al guardar",
    pregunta: "¿Puedo firmar la evaluación sin imprimir?",
    respuesta: "Sí. Al guardarla toca Firmar: firmas tú y luego le pasas el equipo al colaborador para que firme.",
    entrega: <MuestraFirma />,
  },
  {
    id: "rh",
    icon: ClipboardCheck,
    titulo: "Firma de RH",
    pregunta: "¿Y Recursos Humanos?",
    respuesta: "Firma después en Cumplimiento y la evaluación cuenta como recibida.",
    entrega: <MuestraCumplimiento />,
  },
  {
    id: "imprimir",
    icon: Printer,
    titulo: "Imprimir sigue igual",
    pregunta: "¿Ya no se imprime?",
    respuesta: "Puedes seguir imprimiendo como siempre. Si se firmó en pantalla, el formato sale con las firmas.",
    entrega: <MuestraFormato />,
  },
  {
    id: "lockers",
    icon: KeyRound,
    titulo: "Lockers y tallas",
    pregunta: "¿Cómo se controlan los lockers?",
    respuesta: "En Seguridad e Higiene, Lockers y Uniformes editas locker, playera y calzado directo en la tabla. Al dar de baja un empleado, su locker pasa solo a disponible.",
    entrega: <MuestraLockers />,
  },
  {
    id: "uniformes",
    icon: Shirt,
    titulo: "Stock y entregas",
    pregunta: "¿Cómo funcionan las entregas de uniformes?",
    respuesta: "Lleva 3 inventarios (nuevo ingreso, aniversario y ventas/desgaste), registra entregas con firma en pantalla y genera la requisición RG-PRO-003 en carta con detalle de tallas.",
    entrega: <MuestraUniformes />,
  },
]

/** Novedad del 8 de diciembre: campaña Menos papel y firma en pantalla de las evaluaciones de desempeño. */
export function NovedadFirma({ onProbar }: { onProbar: (consulta?: string) => void }) {
  return <NovedadConversada etiqueta="Menos papel y firma en pantalla" temas={TEMAS} onProbar={onProbar} />
}
