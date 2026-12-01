import { CheckCircle2, Link2, AlertTriangle, HelpCircle } from "lucide-react"

export const STATUS_META = {
  exact:       { label: "Exacto",     Icon: CheckCircle2 },
  alias:       { label: "Por alias",        Icon: Link2 },
  approximate: { label: "Aproximado",     Icon: AlertTriangle },
  unknown:     { label: "Desconocido", Icon: HelpCircle },
} as const
