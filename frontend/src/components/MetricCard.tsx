import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: number | string | null | undefined;
  unit?: string;
  icon: LucideIcon;
  tone: "temp" | "soil" | "light" | "nutrient";
  loading?: boolean;
}

const toneStyles: Record<Props["tone"], string> = {
  temp: "text-metric-temp bg-metric-temp/10",
  soil: "text-metric-soil bg-metric-soil/10",
  light: "text-metric-light bg-metric-light/10",
  nutrient: "text-metric-nutrient bg-metric-nutrient/10",
};

export const MetricCard = ({ label, value, unit, icon: Icon, tone, loading }: Props) => {
  const display =
    loading
      ? "—"
      : value === null || value === undefined || Number.isNaN(value)
      ? "—"
      : typeof value === "number"
      ? value.toFixed(1)
      : value;

  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-[image:var(--gradient-card)] p-5 shadow-[var(--shadow-card)] transition-[var(--transition-smooth)] hover:shadow-[var(--shadow-elevated)] hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <div className="mt-3 flex items-baseline gap-1.5">
            <span
              className={cn(
                "text-3xl font-semibold tracking-tight tabular-nums",
                loading && "animate-pulse text-muted-foreground"
              )}
            >
              {display}
            </span>
            {unit && display !== "—" && (
              <span className="text-sm font-medium text-muted-foreground">{unit}</span>
            )}
          </div>
        </div>
        <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", toneStyles[tone])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
};
