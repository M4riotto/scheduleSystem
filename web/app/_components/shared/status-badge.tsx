import { Badge } from "@/app/_components/ui/badge";
import type { BadgeTone } from "@/lib/labels";

export function StatusBadge<T extends string>({
  value,
  labels,
  tones,
}: {
  value: T;
  labels: Record<T, string>;
  tones: Record<T, BadgeTone>;
}) {
  return <Badge variant={tones[value]}>{labels[value]}</Badge>;
}
