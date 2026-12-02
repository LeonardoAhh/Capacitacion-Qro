/**
 * Reduce una foto del celular antes de guardarla: lado largo máximo y JPEG (lo admiten
 * todos los navegadores al exportar desde canvas, incluido Safari en iOS). Una foto de
 * 4 MB queda en unos cientos de KB, que sube rápido aun con mala señal.
 */
export const IMAGEN_LADO_MAXIMO = 1600
export const IMAGEN_CALIDAD_JPEG = 0.8

export async function comprimirImagen(
  archivo: Blob,
  ladoMaximo = IMAGEN_LADO_MAXIMO,
  calidad = IMAGEN_CALIDAD_JPEG,
): Promise<Blob> {
  // imageOrientation respeta la rotación EXIF: sin ella, las fotos verticales salen acostadas.
  const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" })
  try {
    const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height))
    const ancho = Math.round(bitmap.width * escala)
    const alto = Math.round(bitmap.height * escala)
    const canvas = document.createElement("canvas")
    canvas.width = ancho
    canvas.height = alto
    const contexto = canvas.getContext("2d")
    if (!contexto) throw new Error("El navegador no pudo procesar la foto.")
    contexto.drawImage(bitmap, 0, 0, ancho, alto)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", calidad))
    if (!blob) throw new Error("El navegador no pudo procesar la foto.")
    return blob
  } finally {
    bitmap.close()
  }
}

/** Miniatura para cuadrículas y tiras de fotos: unos 30–50 KB en lugar de la foto completa. */
export const MINIATURA_LADO_MAXIMO = 480
export const MINIATURA_CALIDAD_JPEG = 0.7

/**
 * Ruta de la miniatura junto a su foto: `.../<id>.jpg` → `.../<id>.min.jpg`. Las fotos subidas
 * antes de las miniaturas no la tienen; quien la muestra cae a la foto completa.
 */
export function rutaMiniatura(ruta: string): string {
  return ruta.replace(/\.[^./]+$/, "") + ".min.jpg"
}

/**
 * Foto lista para subir: comprimida y con su miniatura. Si el navegador no puede leerla (p. ej.
 * HEIC en algunos equipos), devuelve null y se sube el archivo original sin miniatura.
 */
export async function prepararFoto(archivo: Blob): Promise<{ foto: Blob; miniatura: Blob } | null> {
  try {
    const [foto, miniatura] = await Promise.all([
      comprimirImagen(archivo),
      comprimirImagen(archivo, MINIATURA_LADO_MAXIMO, MINIATURA_CALIDAD_JPEG),
    ])
    return { foto, miniatura }
  } catch {
    return null
  }
}
