import type { Captura, CapturesRepository } from "./capturas"

/**
 * Capturas guardadas en el teléfono con IndexedDB (la API del navegador, sin dependencias):
 * aguantan recargas, cierres de la app y falta de señal hasta que se suban.
 */
const BASE = "vinoplastic-recorrido"
const VERSION = 1
const ALMACEN = "capturas"

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Este navegador no permite guardar fotos en el teléfono."))
      return
    }
    const solicitud = indexedDB.open(BASE, VERSION)
    solicitud.onupgradeneeded = () => {
      if (!solicitud.result.objectStoreNames.contains(ALMACEN)) {
        solicitud.result.createObjectStore(ALMACEN, { keyPath: "id" })
      }
    }
    solicitud.onsuccess = () => resolve(solicitud.result)
    solicitud.onerror = () => reject(solicitud.error ?? new Error("No se pudo abrir el almacén de fotos."))
  })
}

/** Una operación en su propia transacción; cierra la base al terminar. */
async function operar<T>(modo: IDBTransactionMode, accion: (almacen: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await abrir()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaccion = base.transaction(ALMACEN, modo)
      const solicitud = accion(transaccion.objectStore(ALMACEN))
      transaccion.oncomplete = () => resolve(solicitud.result)
      transaccion.onerror = () => reject(transaccion.error ?? new Error("No se pudo guardar la foto en el teléfono."))
      transaccion.onabort = () => reject(transaccion.error ?? new Error("Se canceló el guardado de la foto."))
    })
  } finally {
    base.close()
  }
}

async function actualizar(id: string, cambio: (actual: Captura) => Captura): Promise<void> {
  const actual = await operar<Captura | undefined>("readonly", almacen => almacen.get(id) as IDBRequest<Captura | undefined>)
  if (!actual) throw new Error("La foto ya no está en el teléfono.")
  await operar("readwrite", almacen => almacen.put(cambio(actual)))
}

export const almacenLocal: CapturesRepository = {
  async listar() {
    const capturas = await operar<Captura[]>("readonly", almacen => almacen.getAll() as IDBRequest<Captura[]>)
    return capturas.sort((a, b) => b.tomadaEn.localeCompare(a.tomadaEn))
  },
  async agregar(captura) {
    await operar("readwrite", almacen => almacen.add(captura))
  },
  async cambiarArea(id, area) {
    await actualizar(id, actual => ({ ...actual, area }))
  },
  async cambiarNota(id, nota) {
    await actualizar(id, actual => ({ ...actual, nota }))
  },
  async marcarSubida(id) {
    await actualizar(id, actual => ({ ...actual, estado: "subida" }))
  },
  async borrar(id) {
    await operar("readwrite", almacen => almacen.delete(id))
  },
  async purgarSubidas(antesDe) {
    const viejas = (await almacenLocal.listar()).filter(captura => captura.estado === "subida" && captura.tomadaEn < antesDe)
    for (const captura of viejas) await almacenLocal.borrar(captura.id)
  },
}
