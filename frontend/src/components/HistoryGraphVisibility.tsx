import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ALL_HISTORY_METRICS, HISTORY_CHART_METRIC_META, type HistoryMetric } from "@/components/HistoryChart";

export type ChartVisibility = Record<HistoryMetric, boolean>;

interface Props {
  visible: ChartVisibility;
  onChange: (metric: HistoryMetric, shown: boolean) => void;
}

export const HistoryGraphVisibility = ({ visible, onChange }: Props) => {
  return (
    <div
      className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:p-5"
      aria-label="Choose which history graphs to show"
    >
      <div className="mb-3 sm:mb-4">
        <h2 className="text-sm font-semibold">History graphs</h2>
        <p className="text-xs text-muted-foreground">Show or hide each sensor chart. Layout updates automatically.</p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {ALL_HISTORY_METRICS.map((metric) => {
          const meta = HISTORY_CHART_METRIC_META[metric];
          const Icon = meta.icon;
          const id = `history-chart-${metric}`;
          return (
            <div
              key={metric}
              className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3 py-2.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <div
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                    meta.iconWrap
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <Label htmlFor={id} className="cursor-pointer truncate text-xs font-medium sm:text-sm">
                  {meta.title}
                </Label>
              </div>
              <Switch
                id={id}
                checked={visible[metric]}
                onCheckedChange={(checked) => onChange(metric, checked)}
                aria-label={`Show ${meta.title} history chart`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
