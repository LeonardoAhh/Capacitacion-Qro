"use client"

import { useEffect, useRef, type ImgHTMLAttributes } from "react"

/**
 * Imagen de un Blob local (p. ej. una foto guardada en el teléfono). Crea su URL temporal
 * al montarse y la libera al cambiar o desmontarse, para no acumular memoria con muchas fotos.
 */
export function BlobImage({ blob, alt, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { blob: Blob; alt: string }) {
  const ref = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (ref.current) ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])

  // eslint-disable-next-line @next/next/no-img-element -- next/image no acepta URLs blob: locales
  return <img ref={ref} alt={alt} {...props} />
}
