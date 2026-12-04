"use client"

import dynamic from "next/dynamic"
import { Skeleton } from "@/components/ui/skeleton"
import type { FrogMascotProps } from "./ai-agent-mascot"

const FrogMascotDynamic = dynamic(() => import("./ai-agent-mascot"), {
  ssr: false,
  loading: () => <Skeleton className="aspect-square w-24 rounded-full" aria-hidden="true" />,
})

/** Carga diferida de la mascota 3D: three.js solo se descarga cuando se abre el asistente. */
export function FrogMascotLazy(props: FrogMascotProps) {
  return <FrogMascotDynamic {...props} />
}
