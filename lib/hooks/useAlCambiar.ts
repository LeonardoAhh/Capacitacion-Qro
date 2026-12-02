import { useState } from "react"

/**
 * Llama a `alCambiar` durante el render en cuanto `valor` deja de ser el del render anterior
 * (comparado con Object.is). Sirve para reiniciar estado al abrir un diálogo, filtrar o cambiar
 * de registro sin un efecto que pinte primero el estado viejo.
 * `alCambiar` solo debe actualizar estado de este mismo componente.
 */
export function useAlCambiar<T>(valor: T, alCambiar: (valor: T) => void): void {
  const [anterior, setAnterior] = useState(valor)
  if (!Object.is(anterior, valor)) {
    setAnterior(valor)
    alCambiar(valor)
  }
}
