/** Espera a que carguen las imágenes del formato (logo) para no imprimir la hoja sin ellas. */
export async function imagenesListas(root: HTMLElement) {
  await Promise.all([...root.querySelectorAll("img")].map(img => img.complete ? null : img.decode().catch(() => null)))
}
