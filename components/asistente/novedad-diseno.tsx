"use client"

import { Cake, ChevronDown, ChevronsUpDown, LayoutDashboard, LayoutPanelTop, LogOut, Megaphone, Search, Settings, Smartphone, SquareKanban, Target, UserCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { IconoRana } from "./icono-rana"
import { NovedadConversada, type TemaConversado } from "./novedad-conversada"

// Las muestras imitan la barra real con sus mismas piezas: tecla levantada para lo elegido y gris para lo demás.
const TECLA = "ui-seleccion flex h-8 items-center gap-1.5 rounded-md px-2.5 text-body-sm font-medium text-primary-text"
const ICONO = "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground"

/** La barra de arriba: espacio, páginas con ícono, la actual con su nombre y un menú. */
function MuestraBarra() {
  return (
    <div className="flex items-center gap-1 overflow-hidden rounded-md border bg-card px-1.5 py-1">
      <span className={TECLA}>Capacitación<ChevronsUpDown className="size-3.5" aria-hidden="true" /></span>
      <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />
      <span className={ICONO}><LayoutDashboard className="size-4" aria-hidden="true" /></span>
      <span className={TECLA}><SquareKanban className="size-4" aria-hidden="true" />Kanban</span>
      <span className="flex h-8 shrink-0 items-center gap-1 px-2 text-body-sm text-muted-foreground">Desempeño<ChevronDown className="size-3.5" aria-hidden="true" /></span>
    </div>
  )
}

/** Toda la pantalla para tu página: antes la barra lateral se llevaba un buen pedazo. */
function MuestraEspacio() {
  return (
    <div className="grid grid-cols-2 gap-2 text-body-sm">
      {[
        { titulo: "Antes", lateral: true },
        { titulo: "Ahora", lateral: false },
      ].map(({ titulo, lateral }) => (
        <div key={titulo} className="space-y-1">
          <p className="text-muted-foreground">{titulo}</p>
          <div className="flex h-20 overflow-hidden rounded-md border bg-card">
            {lateral && <div className="w-1/3 border-r bg-background" />}
            <div className="flex flex-1 flex-col">
              {!lateral && <div className="h-3 border-b bg-background" />}
              <div className={cn("m-1.5 flex-1 rounded-sm border border-dashed", !lateral && "border-primary")} />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

/** El menú de la foto: Perfil, Ajustes, Novedades y Cerrar sesión. */
function MuestraCuenta() {
  const opciones = [
    { icon: UserCheck, texto: "Perfil" },
    { icon: Settings, texto: "Ajustes" },
    { icon: Megaphone, texto: "Novedades" },
    { icon: LogOut, texto: "Cerrar sesión" },
  ] as const
  return (
    <ul className="w-48 space-y-0.5 rounded-md border bg-card p-1 text-body-sm text-foreground">
      {opciones.map(({ icon: Icon, texto }) => (
        <li key={texto} className="flex h-8 items-center gap-2 rounded-md px-2">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{texto}
        </li>
      ))}
    </ul>
  )
}

/** La lupa de arriba que se vuelve campo al tocarla. */
function MuestraBusqueda() {
  return (
    <div className="flex items-center gap-2 text-body-sm">
      <span className={cn(ICONO, "border bg-card")}><Search className="size-4" aria-hidden="true" /></span>
      <span className="text-muted-foreground" aria-hidden="true">→</span>
      <span className="flex h-8 flex-1 items-center gap-2 rounded-md border bg-background px-2.5 text-muted-foreground">
        <Search className="size-4 shrink-0" aria-hidden="true" />Buscar…
      </span>
    </div>
  )
}

/** En el celular, los apartados de cada página se deslizan de lado. */
function MuestraCelular() {
  return (
    <div className="mx-auto w-56 overflow-hidden rounded-md border bg-card p-1.5">
      <div className="flex gap-1">
        <span className={cn(TECLA, "shrink-0")}><Target className="size-4" aria-hidden="true" />Objetivos</span>
        <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-body-sm text-muted-foreground">
          <Cake className="size-4" aria-hidden="true" />Cumpleaños
        </span>
      </div>
    </div>
  )
}

const TEMAS: readonly TemaConversado[] = [
  {
    id: "menu-arriba",
    icon: LayoutPanelTop,
    titulo: "El menú, arriba",
    pregunta: "¿Dónde quedó el menú?",
    respuesta: "Ahora está arriba, en una sola línea. Ves el ícono de cada página y el nombre solo de donde estás; pasa el mouse sobre un ícono para ver a dónde lleva.",
    entrega: <MuestraBarra />,
  },
  {
    id: "espacio",
    icon: LayoutDashboard,
    titulo: "Más espacio",
    pregunta: "¿Por qué se ve más amplio?",
    respuesta: "Tu página usa todo el ancho de la pantalla. En monitores pequeños caben más columnas y renglones sin moverte.",
    entrega: <MuestraEspacio />,
  },
  {
    id: "cuenta",
    icon: Settings,
    titulo: "Tu cuenta",
    pregunta: "¿Y Ajustes y Cerrar sesión?",
    respuesta: "Toca tu foto, arriba a la derecha. Ahí están Perfil, Ajustes, Novedades y Cerrar sesión.",
    entrega: <MuestraCuenta />,
  },
  {
    id: "busqueda",
    icon: Search,
    titulo: "Buscar",
    pregunta: "¿Dónde busco?",
    respuesta: "Es la lupa de arriba: tócala o presiona Ctrl K y escribe. Si la dejas vacía, vuelve a ser lupa.",
    entrega: <MuestraBusqueda />,
  },
  {
    id: "celular",
    icon: Smartphone,
    titulo: "En el celular",
    pregunta: "¿Cambió algo en el celular?",
    respuesta: "Los apartados de cada página ahora son botones que deslizas de lado, y el que estás viendo queda al centro.",
    entrega: <MuestraCelular />,
  },
  {
    id: "concentracion",
    icon: IconoRana,
    titulo: "Menos distracciones",
    pregunta: null,
    respuesta: "Quitamos lo que no hacía falta, como la campana de avisos, para que te concentres en tu trabajo. Yo sigo arriba: tócame cuando me necesites.",
    consulta: "¿Qué puedes hacer por mí?",
  },
]

/** Novedad del nuevo diseño: menú arriba, más espacio y menos distracciones, contado por Darío. */
export function NovedadDiseno({ onProbar }: { onProbar: (consulta?: string) => void }) {
  return <NovedadConversada etiqueta="Nuevo diseño" temas={TEMAS} onProbar={onProbar} />
}
