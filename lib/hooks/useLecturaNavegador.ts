import { useSyncExternalStore } from "react"

/** Estos valores no avisan de cambios: se leen al hidratar y en cada render posterior. */
const sinSuscripcion = () => () => {}

/**
 * Valor que solo existe en el navegador (localStorage, navigator, APIs opcionales).
 * En el servidor y durante la hidratación vale `servidor`; después, lo que devuelva `leer`.
 * `leer` debe devolver un valor primitivo (o el mismo objeto) mientras no cambie.
 */
export function useLecturaNavegador<T>(leer: () => T, servidor: T): T {
  return useSyncExternalStore(sinSuscripcion, leer, () => servidor)
}
