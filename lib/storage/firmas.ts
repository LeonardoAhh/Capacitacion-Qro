import { supabase } from "@/lib/supabase/client"

/**
 * Enlaces firmados de Storage que se reutilizan mientras sigan vigentes.
 *
 * Cada firma nueva trae un token distinto y el navegador la trata como otro archivo: sin esto, cada
 * visita volvía a descargar todas las fotos aunque ya estuvieran en su caché (lo que más gastaba
 * del egress de Supabase). Se guardan en este navegador y se borran al cerrar sesión.
 */

/** Vigencia de cada firma. */
const VIGENCIA_S = 6 * 60 * 60
/** Una firma que vence antes de esto se renueva, para no mostrar una foto que deje de cargar. */
const MARGEN_MS = 30 * 60 * 1000
/** Lote máximo por petición de firmado. */
const LOTE = 200
const CLAVE = "storage-firmas:v1"

type Firma = { url: string; vence: number }

let cache: Map<string, Firma> | null = null

function leer(): Map<string, Firma> {
  if (cache) return cache
  cache = new Map()
  try {
    const guardado = window.localStorage.getItem(CLAVE)
    const ahora = Date.now()
    for (const [clave, firma] of Object.entries(guardado ? JSON.parse(guardado) as Record<string, Firma> : {})) {
      if (firma.vence - MARGEN_MS > ahora) cache.set(clave, firma)
    }
  } catch {
    // Sin almacenamiento: la caché vive solo en esta pestaña.
  }
  return cache
}

function guardar(firmas: Map<string, Firma>) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(Object.fromEntries(firmas)))
  } catch {
    // Sin espacio o sin almacenamiento: se queda en memoria.
  }
}

// Las firmas son de quien inició sesión: al salir se olvidan.
if (typeof window !== "undefined") {
  supabase.auth.onAuthStateChange(evento => {
    if (evento !== "SIGNED_OUT") return
    cache = new Map()
    try { window.localStorage.removeItem(CLAVE) } catch { /* sin almacenamiento */ }
  })
}

/**
 * Firma las rutas del bucket con pocas peticiones, reutilizando las firmas vigentes. Una ruta que
 * no se pudo firmar (p. ej. una miniatura que no existe en fotos antiguas) queda fuera del mapa.
 */
export async function firmarRutas(bucket: string, rutas: readonly string[]): Promise<Map<string, string>> {
  const firmas = leer()
  const ahora = Date.now()
  const resultado = new Map<string, string>()
  const faltan: string[] = []
  for (const ruta of new Set(rutas)) {
    const firma = firmas.get(`${bucket}/${ruta}`)
    if (firma && firma.vence - MARGEN_MS > ahora) resultado.set(ruta, firma.url)
    else faltan.push(ruta)
  }

  let nuevas = false
  for (let inicio = 0; inicio < faltan.length; inicio += LOTE) {
    const lote = faltan.slice(inicio, inicio + LOTE)
    const { data, error } = await supabase.storage.from(bucket).createSignedUrls(lote, VIGENCIA_S)
    if (error) {
      console.warn(`No se pudieron firmar archivos de ${bucket}:`, error)
      continue
    }
    const vence = Date.now() + VIGENCIA_S * 1000
    for (const item of data ?? []) {
      if (!item.path || !item.signedUrl || item.error) continue
      resultado.set(item.path, item.signedUrl)
      firmas.set(`${bucket}/${item.path}`, { url: item.signedUrl, vence })
      nuevas = true
    }
  }
  if (nuevas) {
    // Limpia las vencidas para que lo guardado no crezca sin fin.
    for (const [clave, firma] of firmas) if (firma.vence - MARGEN_MS <= Date.now()) firmas.delete(clave)
    guardar(firmas)
  }
  return resultado
}
