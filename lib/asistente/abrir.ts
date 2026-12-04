"use client"

/**
 * Abrir el asistente desde cualquier parte de la app (por ejemplo, desde Novedades), con una
 * pregunta opcional que se envía al abrir. El asistente vive en el layout y escucha este evento.
 */
const EVENTO = "asistente:abrir"

export function abrirAsistente(consulta?: string) {
  window.dispatchEvent(new CustomEvent<{ consulta?: string }>(EVENTO, { detail: { consulta } }))
}

/** Lo usa el asistente para escuchar las peticiones; devuelve la función para dejar de escuchar. */
export function escucharAbrirAsistente(alPedir: (consulta?: string) => void) {
  const manejar = (evento: Event) => alPedir((evento as CustomEvent<{ consulta?: string }>).detail?.consulta)
  window.addEventListener(EVENTO, manejar)
  return () => window.removeEventListener(EVENTO, manejar)
}
