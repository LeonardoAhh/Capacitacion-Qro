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
