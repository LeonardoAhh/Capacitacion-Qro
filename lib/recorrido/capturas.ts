/**
 * Fotos del recorrido de Seguridad e Higiene. Se guardan primero en el teléfono y una cola
 * las sube a la bandeja del equipo (safety_captures); en la PC se convierten en hallazgos.
 */

/** "pendiente": solo en el teléfono, falta subirla. "subida": ya está en la bandeja. */
export type EstadoCaptura = "pendiente" | "subida"

/** Límite de la nota corta de piso; coincide con el CHECK de safety_captures.note. */
export const MAX_NOTA_CAPTURA = 240

export interface Captura {
  id: string
  /** Momento de la foto (ISO con hora): será la fecha del hallazgo. */
  tomadaEn: string
  /** Departamento del hallazgo, de FINDING_DEPARTMENTS. */
  area: string
  /** Nota opcional tomada en piso (dictado o texto) para prellenar la descripción en PC. */
  nota?: string
  foto: Blob
  estado: EstadoCaptura
}

/** Copia de las capturas en el teléfono: aguanta recargas y falta de señal. */
export interface CapturesRepository {
  /** De la más reciente a la más antigua. */
  listar(): Promise<Captura[]>
  agregar(captura: Captura): Promise<void>
  cambiarArea(id: string, area: string): Promise<void>
  cambiarNota(id: string, nota: string): Promise<void>
  marcarSubida(id: string): Promise<void>
  borrar(id: string): Promise<void>
  /** Borra del teléfono las ya subidas tomadas antes de `antesDe` (ISO): la bandeja ya las tiene. */
  purgarSubidas(antesDe: string): Promise<void>
}
