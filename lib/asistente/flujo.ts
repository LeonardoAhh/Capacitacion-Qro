/**
 * Formato del flujo que manda /api/asistente: texto de la respuesta, pasos de actividad entre
 * \u001f{"label": …}\u001f y, al final, los widgets en JSON después de \u001e.
 */
const WIDGET_SEPARATOR = "\u001e"
const STATUS_SEPARATOR = "\u001f"

/** Separa el texto visible, los pasos de actividad y el JSON de widgets sin dejar caracteres de control en el texto. */
export function analizarFlujo(raw: string): { text: string; steps: string[]; widgetsRaw: string | null } {
  const widgetIdx = raw.indexOf(WIDGET_SEPARATOR)
  const cuerpo = widgetIdx >= 0 ? raw.slice(0, widgetIdx) : raw
  const widgetsRaw = widgetIdx >= 0 ? raw.slice(widgetIdx + 1) : null

  const steps: string[] = []
  let text = ""
  let cursor = 0
  while (cursor < cuerpo.length) {
    const start = cuerpo.indexOf(STATUS_SEPARATOR, cursor)
    if (start < 0) {
      text += cuerpo.slice(cursor)
      break
    }
    text += cuerpo.slice(cursor, start)
    const end = cuerpo.indexOf(STATUS_SEPARATOR, start + 1)
    if (end < 0) break // Marco incompleto: llega en el siguiente fragmento.
    try {
      const parsed = JSON.parse(cuerpo.slice(start + 1, end)) as { label?: string }
      if (parsed.label && steps[steps.length - 1] !== parsed.label) {
        steps.push(parsed.label)
      }
    } catch {
      // Marco mal formado: se ignora.
    }
    cursor = end + 1
  }
  return { text, steps, widgetsRaw }
}
