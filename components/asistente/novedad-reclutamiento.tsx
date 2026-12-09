"use client"

import { Bus, ClipboardList, MessageCircle, UserSearch, UsersRound, UserRoundPlus } from "lucide-react"
import { NovedadConversada, type TemaConversado } from "./novedad-conversada"

// Sin muestras de ejemplo: donde aplica, "Probar ahora" abre el asistente con la pregunta real.
const TEMAS: readonly TemaConversado[] = [
  {
    id: "espacio",
    icon: UserSearch,
    titulo: "Reclutamiento",
    pregunta: "¿Qué hay en Reclutamiento?",
    respuesta: "Es el nuevo espacio de Reclutamiento: candidatos, vacantes, rutas, ausencias, indicadores y reporte diario en un solo lugar.",
  },
  {
    id: "candidatos",
    icon: UserRoundPlus,
    titulo: "Candidatos",
    pregunta: "¿Cómo sigo a un candidato?",
    respuesta: "Regístralo en Candidatos y ve en qué etapa va. Desde su ficha compartes su pase de entrevista como imagen.",
    consulta: "¿Qué candidatos hay en proceso?",
  },
  {
    id: "vacantes",
    icon: ClipboardList,
    titulo: "Vacantes",
    pregunta: "¿Qué puestos necesitan gente?",
    respuesta: "En Vacantes ves cada puesto con cuántas personas faltan.",
    consulta: "¿Qué vacantes hay?",
  },
  {
    id: "rutas",
    icon: Bus,
    titulo: "Rutas",
    pregunta: "¿Dónde veo los ingresos de la semana?",
    respuesta: "En Rutas: cada ingreso con su ruta y parada, y las hojas de credencial y entrega de contratos listas para imprimir.",
  },
  {
    id: "plantilla",
    icon: UsersRound,
    titulo: "Plantilla",
    pregunta: "¿Qué cambió en Plantilla?",
    respuesta: "El alta y la ficha del empleado van por pasos e incluyen su ruta, parada y horario. Ahora también filtras por área y puesto.",
  },
  {
    id: "asistente",
    icon: MessageCircle,
    titulo: "Pregúntale",
    pregunta: null,
    respuesta: "Pregúntame cómo va un puesto: autorizados, vacantes, quién está por ingresar y qué candidatos hay. También te preparo los mensajes para WhatsApp.",
    consulta: "¿Cómo van las vacantes de este mes?",
  },
]

/** Novedad del 9 de diciembre: el nuevo espacio de Reclutamiento. */
export function NovedadReclutamiento({ onProbar }: { onProbar: (consulta?: string) => void }) {
  return <NovedadConversada etiqueta="Reclutamiento, ahora aquí" temas={TEMAS} onProbar={onProbar} />
}
