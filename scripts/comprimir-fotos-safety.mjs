/**
 * Comprime una sola vez las fotos que se subieron a Safe Walk antes de la compresión automática y
 * les crea su miniatura (`<id>.min.jpg`), con los mismos tamaños que la app (lib/imagen/comprimir.ts).
 *
 * Cada foto se reemplaza en su misma ruta: los hallazgos y las fotos del recorrido siguen apuntando
 * a ella sin cambiar la base de datos. Los PDF no se tocan. Una foto que ya es pequeña solo recibe
 * su miniatura; una que el script no puede leer (p. ej. HEIC) se deja como está.
 *
 * Uso (desde la raíz del proyecto, con SUPABASE_SERVICE_ROLE_KEY en .env.local):
 *   node scripts/comprimir-fotos-safety.mjs            → solo muestra qué haría, no cambia nada
 *   node scripts/comprimir-fotos-safety.mjs --aplicar  → comprime y sube
 */
import dotenv from "dotenv"
import sharp from "sharp"
import { createClient } from "@supabase/supabase-js"

dotenv.config({ path: ".env.local" })
dotenv.config({ path: ".env" })

const BUCKET = "safety-findings"
const LADO_MAXIMO = 1600
const CALIDAD = 80
const MINIATURA_LADO = 480
const MINIATURA_CALIDAD = 70
const CACHE_ARCHIVO = "604800"
/** Por debajo de esto la foto ya está comprimida: solo se le crea la miniatura. */
const YA_PEQUENA_BYTES = 600 * 1024
const APLICAR = process.argv.includes("--aplicar")

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env.local antes de continuar.")
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const esMiniatura = ruta => ruta.endsWith(".min.jpg")
const rutaMiniatura = ruta => ruta.replace(/\.[^./]+$/, "") + ".min.jpg"
const megas = bytes => `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Todos los archivos del bucket, recorriendo carpetas (list devuelve las carpetas sin id). */
async function listarTodo(prefijo = "") {
  const archivos = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(BUCKET).list(prefijo, { limit: 1000, offset })
    if (error) throw new Error(`No se pudo listar ${prefijo || "/"}: ${error.message}`)
    for (const item of data ?? []) {
      const ruta = prefijo ? `${prefijo}/${item.name}` : item.name
      if (item.id === null) archivos.push(...await listarTodo(ruta))
      else archivos.push({ ruta, tamano: item.metadata?.size ?? 0, tipo: item.metadata?.mimetype ?? "" })
    }
    if (!data || data.length < 1000) break
  }
  return archivos
}

async function subir(ruta, cuerpo) {
  const { error } = await supabase.storage.from(BUCKET)
    .upload(ruta, cuerpo, { contentType: "image/jpeg", cacheControl: CACHE_ARCHIVO, upsert: true })
  if (error) throw new Error(`No se pudo subir ${ruta}: ${error.message}`)
}

const archivos = await listarTodo()
const existentes = new Set(archivos.map(archivo => archivo.ruta))
const fotos = archivos.filter(archivo => !esMiniatura(archivo.ruta) && archivo.tipo.startsWith("image/"))

console.log(`${APLICAR ? "Aplicando" : "Simulación (sin cambios)"}: ${fotos.length} fotos en ${BUCKET}.\n`)

let antes = 0
let despues = 0
let comprimidas = 0
let miniaturas = 0
let omitidas = 0

for (const [indice, foto] of fotos.entries()) {
  const prefijo = `[${indice + 1}/${fotos.length}] ${foto.ruta}`
  const comprimir = foto.tamano > YA_PEQUENA_BYTES
  const faltaMiniatura = !existentes.has(rutaMiniatura(foto.ruta))
  if (!comprimir && !faltaMiniatura) continue

  try {
    const { data, error } = await supabase.storage.from(BUCKET).download(foto.ruta)
    if (error) throw new Error(error.message)
    const original = Buffer.from(await data.arrayBuffer())
    // rotate() sin argumentos aplica la orientación EXIF, como la app.
    const base = () => sharp(original).rotate()

    if (comprimir) {
      const reducida = await base()
        .resize({ width: LADO_MAXIMO, height: LADO_MAXIMO, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: CALIDAD })
        .toBuffer()
      if (reducida.length < original.length) {
        antes += original.length
        despues += reducida.length
        comprimidas += 1
        console.log(`${prefijo}: ${megas(original.length)} → ${megas(reducida.length)}`)
        if (APLICAR) await subir(foto.ruta, reducida)
      }
    }

    if (faltaMiniatura) {
      const miniatura = await base()
        .resize({ width: MINIATURA_LADO, height: MINIATURA_LADO, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: MINIATURA_CALIDAD })
        .toBuffer()
      miniaturas += 1
      if (!comprimir) console.log(`${prefijo}: solo miniatura`)
      if (APLICAR) await subir(rutaMiniatura(foto.ruta), miniatura)
    }
  } catch (causa) {
    omitidas += 1
    console.warn(`${prefijo}: se deja como está (${causa instanceof Error ? causa.message : causa})`)
  }
}

console.log(`
Fotos comprimidas: ${comprimidas} (${megas(antes)} → ${megas(despues)}, se ahorran ${megas(antes - despues)})
Miniaturas creadas: ${miniaturas}
Omitidas: ${omitidas}
${APLICAR ? "Listo." : "Nada cambió. Para aplicarlo: node scripts/comprimir-fotos-safety.mjs --aplicar"}`)
