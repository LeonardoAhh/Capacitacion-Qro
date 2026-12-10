import { PostLoginLoading } from "@/components/post-login-loading"

/**
 * Entrada: después del login y al abrir la raíz. Muestra la transición, resuelve el rol y lleva al
 * último espacio usado (o al primero del rol); el evaluador va a su inicio fijo (/desempeno).
 */
export default function AuthRedirectPage() {
  return <PostLoginLoading />
}
