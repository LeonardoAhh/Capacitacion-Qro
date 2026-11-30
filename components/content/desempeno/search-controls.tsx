"use client";

import type { ReactNode } from "react";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
interface ActionButtonProps {
  icon: ReactNode;
  label: string;
  tooltip: string;
  onClick: () => void;
  variant?: "default" | "outline" | "ghost";
  className?: string;
}
export function ActionButton({
  icon,
  label,
  tooltip,
  onClick,
  variant = "outline",
  className
}: ActionButtonProps) {
  return <Tooltip><TooltipTrigger asChild>
      <Button type="button" size="sm" className={className} variant={variant} onClick={onClick} aria-label={tooltip}>
        <span aria-hidden="true">{icon}</span><span>{label}</span>
      </Button>
    </TooltipTrigger><TooltipContent>{tooltip}</TooltipContent></Tooltip>;
}

interface GuiaButtonProps {
  onClick: () => void;
}
export function GuiaButton({
  onClick
}: GuiaButtonProps) {
  return <Tooltip>
    <TooltipTrigger asChild>
      <Button type="button" variant="outline" size="sm" onClick={onClick} aria-label="Practicar evaluación con ejemplo" aria-haspopup="dialog" className="w-(--control-height-sm) shrink-0 px-0 sm:w-auto sm:px-3">
        <GraduationCap aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Practicar</span>
      </Button>
    </TooltipTrigger>
    <TooltipContent>Practicar evaluación con ejemplo</TooltipContent>
  </Tooltip>;
}
