import { cn } from "@/lib/utils"

/**
 * Cara de la rana (Darío) en trazo de 24px, como Lucide: el acceso al asistente en el header
 * sin cargar la mascota 3D en cada página.
 */
export function IconoRana({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className={cn("size-4", className)}>
      <path d="M5.04 9.22A3 3 0 1 1 10.32 8.53Q12 9.4 13.68 8.53A3 3 0 1 1 18.96 9.22C21 11 21.5 14.5 19.5 16.8C17.5 19 14.5 19.8 12 19.8C9.5 19.8 6.5 19 4.5 16.8C2.5 14.5 3 11 5.04 9.22Z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <path d="M9 14.5Q12 16.5 15 14.5" />
    </svg>
  )
}
