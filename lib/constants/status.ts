import { BadgeCheck, Link2, BadgeAlert, HelpCircle } from "lucide-react"

export const STATUS_META = {
  exact:       { label: "Exacto",     Icon: BadgeCheck },
  alias:       { label: "Por alias",        Icon: Link2 },
  approximate: { label: "Aproximado",     Icon: BadgeAlert },
  unknown:     { label: "Desconocido", Icon: HelpCircle },
} as const
