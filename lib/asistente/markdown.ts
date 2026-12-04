/**
 * Markdown corto de las respuestas del asistente, convertido a bloques sin HTML crudo: párrafos,
 * títulos, listas (con o sin numerar), tablas y mensajes para copiar (```mensaje … ```). Un mismo
 * bloque puede mezclar una frase y una lista ("Los más atrasados:" seguido de viñetas); cada parte
 * sale con su forma.
 */
export type BloqueMarkdown =
  | { tipo: "parrafo"; lineas: string[] }
  | { tipo: "titulo"; texto: string }
  | { tipo: "lista"; numerada: boolean; items: string[] }
  | { tipo: "tabla"; encabezados: string[]; filas: string[][]; numericas: boolean[] }
  /** Texto listo para pegar en un correo o chat, tal cual (sin formato). */
  | { tipo: "mensaje"; texto: string }

const VINETA = /^\s*[-*•]\s+/
const NUMERO = /^\s*\d+[.)]\s+/
const TITULO = /^\s*#{1,4}\s+/
const FILA_TABLA = /^\s*\|.*\|\s*$/
const SEPARADOR_TABLA = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const CERCA = /^\s*```/
const CIFRA = /^[\s$+\-−]*[\d.,]+\s*%?\s*$/

/** [texto](dirección), también con un espacio antes del paréntesis. */
const ENLACE = /\[([^\]\n]+)\]\s*\(([^)\s]*)\)/g
const SOLO_ENLACE = /^\s*\[[^\]\n]+\]\s*\([^)\s]*\)\s*[.:]?\s*$/

/**
 * El chat no muestra enlaces de markdown: las descargas y los atajos ya salen como botones (y el
 * modelo a veces escribe direcciones de ejemplo como "url_descarga"). Un renglón que solo era un
 * enlace se quita; dentro de una frase queda solo su texto. Lo que va entre ``` no se toca.
 */
function sinEnlaces(texto: string): string {
  // El modelo a veces parte el enlace en dos renglones: "[texto]" y "(dirección)".
  const unido = texto.replace(/\]\s*\n\s*\(/g, "](")
  let enCerca = false
  return unido.split("\n").flatMap(linea => {
    if (CERCA.test(linea)) {
      enCerca = !enCerca
      return [linea]
    }
    if (enCerca) return [linea]
    if (SOLO_ENLACE.test(linea)) return []
    return [linea.replace(ENLACE, "$1")]
  }).join("\n")
}

const celdas = (linea: string) =>
  linea.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(celda => celda.trim())

export function analizarMarkdown(texto: string): BloqueMarkdown[] {
  const lineas = sinEnlaces(texto.replace(/\r\n?/g, "\n")).split("\n")
  const bloques: BloqueMarkdown[] = []

  for (let i = 0; i < lineas.length;) {
    const linea = lineas[i]
    if (!linea.trim()) { i++; continue }

    // Bloque entre ``` (con o sin etiqueta): se conserva tal cual. Si no se cierra (respuesta aún
    // llegando), toma lo que hay hasta el final.
    if (CERCA.test(linea)) {
      const contenido: string[] = []
      i++
      while (i < lineas.length && !CERCA.test(lineas[i])) contenido.push(lineas[i++])
      i++
      const texto = contenido.join("\n").replace(/^\n+|\s+$/g, "")
      if (texto) bloques.push({ tipo: "mensaje", texto })
      continue
    }

    if (TITULO.test(linea)) {
      bloques.push({ tipo: "titulo", texto: linea.replace(TITULO, "").trim() })
      i++
      continue
    }

    // Tabla: encabezado, separador |---| y al menos una fila.
    if (FILA_TABLA.test(linea) && i + 1 < lineas.length && SEPARADOR_TABLA.test(lineas[i + 1])) {
      const encabezados = celdas(linea)
      const filas: string[][] = []
      i += 2
      while (i < lineas.length && FILA_TABLA.test(lineas[i])) {
        const fila = celdas(lineas[i])
        filas.push(encabezados.map((_, col) => fila[col] ?? ""))
        i++
      }
      const numericas = encabezados.map((_, col) =>
        filas.length > 0 && filas.every(fila => !fila[col] || CIFRA.test(fila[col].replace(/\*\*/g, ""))),
      )
      bloques.push({ tipo: "tabla", encabezados, filas, numericas })
      continue
    }

    const numerada = NUMERO.test(linea)
    if (numerada || VINETA.test(linea)) {
      const patron = numerada ? NUMERO : VINETA
      const items: string[] = []
      while (i < lineas.length && patron.test(lineas[i])) {
        items.push(lineas[i].replace(patron, "").trim())
        i++
      }
      bloques.push({ tipo: "lista", numerada, items })
      continue
    }

    const parrafo: string[] = []
    while (
      i < lineas.length && lineas[i].trim() && !CERCA.test(lineas[i]) &&
      !TITULO.test(lineas[i]) && !VINETA.test(lineas[i]) && !NUMERO.test(lineas[i]) && !FILA_TABLA.test(lineas[i])
    ) {
      parrafo.push(lineas[i].trimEnd())
      i++
    }
    if (parrafo.length) bloques.push({ tipo: "parrafo", lineas: parrafo })
    else {
      // Una fila suelta con | que no forma tabla se muestra como texto.
      bloques.push({ tipo: "parrafo", lineas: [linea.trim()] })
      i++
    }
  }
  return bloques
}

/** Texto de toda la respuesta para el portapapeles: sin las marcas ``` de los mensajes. */
export const textoParaCopiar = (texto: string) =>
  texto.split("\n").filter(linea => !CERCA.test(linea)).join("\n").replace(/\n{3,}/g, "\n\n").trim()

/**
 * Mientras la respuesta llega: guarda un bloque ``` que no se ha cerrado y las filas de una tabla
 * que todavía no termina, para que aparezcan completos y no cambien de forma frente al lector.
 */
export function textoEstable(texto: string): string {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n")
  const cercas = lineas.flatMap((linea, i) => (CERCA.test(linea) ? [i] : []))
  if (cercas.length % 2 === 1) return lineas.slice(0, cercas[cercas.length - 1]).join("\n").trimEnd()
  let fin = lineas.length
  while (fin > 0 && !lineas[fin - 1].trim()) fin--
  while (fin > 0 && lineas[fin - 1].trim().startsWith("|")) fin--
  return lineas.slice(0, fin).join("\n").trimEnd()
}

/** Encabezados de columnas que son claves y no cantidades: sus números no llevan separador. */
const COLUMNA_CLAVE = /^(no\.?|n[uú]m(ero)?|#|a[nñ]o|clave|id|c[oó]digo|folio)\b/i

/** Cantidad con separador de miles (1,240) si la celda es solo un número de 4 cifras o más. */
export function formatearCantidad(celda: string, encabezado: string): string {
  if (COLUMNA_CLAVE.test(encabezado.trim())) return celda
  const match = /^(\*\*)?(-?\d{4,}(?:\.\d+)?)(\*\*)?$/.exec(celda.trim())
  if (!match) return celda
  const valor = Number(match[2])
  if (!Number.isFinite(valor)) return celda
  const decimales = match[2].split(".")[1]?.length ?? 0
  const texto = valor.toLocaleString("es-MX", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
  return `${match[1] ?? ""}${texto}${match[3] ?? ""}`
}
