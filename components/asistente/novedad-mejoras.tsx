"use client"

import { useState } from "react"
import { BadgeCheck, Bell, CalendarDays, Eye, Fingerprint, Flag, Gauge, Plus, SquareKanban } from "lucide-react"
import { BrandLogo } from "@/components/brand-splash"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { IconoRana } from "./icono-rana"
import { NovedadConversada, type TemaConversado } from "./novedad-conversada"

/** Arriba a la derecha: el +, 다리오 (marcado) y la campana. */
function MuestraBotones() {
  const boton = "grid size-8 place-items-center rounded-md text-muted-foreground"
  return (
    <div className="flex w-fit items-center gap-1 rounded-md border bg-card px-1.5 py-1">
      <span className={boton}><Plus className="size-4" aria-hidden="true" /></span>
      <span className={cn(boton, "bg-muted text-foreground")}><IconoRana /></span>
      <span className={boton}><Bell className="size-4" aria-hidden="true" /></span>
    </div>
  )
}

/** La página sigue a la vista y los avisos se abren a su derecha. */
function MuestraLado() {
  return (
    <div className="flex h-20 overflow-hidden rounded-md border bg-card text-body-sm">
      <div className="flex flex-1 items-center justify-center bg-background text-muted-foreground">Tu página</div>
      <div className="w-2/5 space-y-1.5 border-l bg-muted/40 p-2.5">
        <p className="text-label-sm text-foreground">Avisos</p>
        <p className="truncate text-muted-foreground">2 contratos por vencer</p>
        <p className="truncate text-muted-foreground">1 tarjeta vence hoy</p>
      </div>
    </div>
  )
}

/** Ficha de ejemplo: primero se lee; Editar la vuelve campos y Listo regresa. */
function MuestraFicha() {
  const [editando, setEditando] = useState(false)
  const filas = [["Estado", "Por hacer"], ["Responsable", "Yajaira"]] as const
  return (
    <div className="rounded-md border bg-card p-2.5">
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-body-sm">
        {filas.map(([etiqueta, valor]) => (
          <div key={etiqueta} className="contents">
            <dt className="text-muted-foreground">{etiqueta}</dt>
            <dd className={cn("text-foreground", editando && "rounded-md border px-2 py-0.5")}>{valor}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex justify-end">
        <Button type="button" size="sm" onClick={() => setEditando(actual => !actual)}>
          {editando ? "Listo" : "Editar"}
        </Button>
      </div>
    </div>
  )
}

/** Tarjeta de Kanban como se ve ahora. */
function MuestraTarjeta() {
  return (
    <div className="space-y-1.5">
      <div className="grid gap-1 rounded-md border bg-card p-2.5">
        <p className="text-label-sm font-semibold text-foreground">REVISAR EVALUACIONES</p>
        <p className="truncate text-body-sm text-muted-foreground">ENVIAR CONCENTRADO A CALIDAD</p>
        <div className="flex items-center gap-2">
          <Badge variant="destructive" size="sm" icon={CalendarDays}>Vencida · 30 nov</Badge>
          <span className="ml-auto flex items-center gap-1 text-body-sm text-muted-foreground">
            <Flag className="size-3.5 fill-current text-destructive" aria-hidden="true" />Alta
          </span>
        </div>
      </div>
      <p className="text-body-sm text-muted-foreground">Ya no están: checklist, comentarios, plantillas, Mi día y pedir apoyo.</p>
    </div>
  )
}

/** El mismo logo de la bienvenida: se arma cada vez que se elige el tema. */
function MuestraBienvenida() {
  return (
    <div className="dot-grid flex h-28 items-center justify-center rounded-md border bg-card px-4">
      <BrandLogo className="w-full max-w-48" />
    </div>
  )
}

function MuestraArreglos() {
  return (
    <ul className="space-y-1 rounded-md border bg-card p-2.5 text-body-sm text-foreground">
      {["Se ve bien en celular, tablet y computadora", "Cargar cursos ya no se queda cargando", "Kanban acomoda sus columnas al espacio que tienes", "Nueva barra para desplazarte, con puntos"].map(texto => (
        <li key={texto} className="flex items-center gap-2">
          <BadgeCheck className="size-4 shrink-0 text-success" aria-hidden="true" />{texto}
        </li>
      ))}
    </ul>
  )
}

const TEMAS: readonly TemaConversado[] = [
  {
    id: "asistente",
    icon: IconoRana,
    titulo: "다리오 arriba",
    pregunta: "¿Dónde quedó la rana?",
    respuesta: "Ahora estoy arriba, junto a la campana. Tócame y me abro a un lado sin tapar tu página.",
    entrega: <MuestraBotones />,
    consulta: "¿Qué puedes hacer por mí?",
  },
  {
    id: "avisos",
    icon: Bell,
    titulo: "Avisos a un lado",
    pregunta: "¿Y mis avisos?",
    respuesta: "La campana los abre en el mismo lugar, a la derecha. Si abres uno, el otro se cierra.",
    entrega: <MuestraLado />,
  },
  {
    id: "ver-editar",
    icon: Eye,
    titulo: "Ver antes de editar",
    pregunta: "Abrí una tarjeta y no puedo escribir",
    respuesta: "Primero ves todo para leerlo con calma. Toca Editar para cambiar algo y Listo al terminar; se guarda solo. Igual en Plantilla, Plan Anual, DNC y accidentes.",
    entrega: <MuestraFicha />,
  },
  {
    id: "kanban",
    icon: SquareKanban,
    titulo: "Kanban más claro",
    pregunta: "¿Qué cambió en Kanban?",
    respuesta: "Las tarjetas se leen más fácil: lo vencido resalta y la bandera roja solo marca lo urgente. Para cambiar de columna, arrastra la tarjeta.",
    entrega: <MuestraTarjeta />,
  },
  {
    id: "bienvenida",
    icon: Fingerprint,
    titulo: "Nueva bienvenida",
    pregunta: "¿Qué aparece antes de entrar?",
    respuesta: "Es la nueva bienvenida: el logo de ViñoPlastic se arma al abrir el sistema. Sale una vez y la saltas tocando la pantalla.",
    entrega: <MuestraBienvenida />,
  },
  {
    id: "fluido",
    icon: Gauge,
    titulo: "Más fluido",
    pregunta: null,
    respuesta: "También mejoramos cómo se ve en cada pantalla y arreglamos detalles para que todo se sienta más ligero.",
    entrega: <MuestraArreglos />,
  },
]

/** Novedad del 7 de diciembre: mejoras del sistema contadas por 다리오, con ejemplos que se pueden tocar. */
export function NovedadMejoras({ onProbar }: { onProbar: (consulta?: string) => void }) {
  return <NovedadConversada etiqueta="Mejoras" temas={TEMAS} onProbar={onProbar} />
}
