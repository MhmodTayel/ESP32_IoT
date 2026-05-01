import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SensorData } from "@/lib/api";
import { Thermometer, Droplets, Sun, Leaf, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type HistoryMetric = "temperature" | "soil" | "light" | "nutrient";

export const ALL_HISTORY_METRICS: HistoryMetric[] = ["temperature", "soil", "light", "nutrient"];

export const HISTORY_CHART_METRIC_META: Record<
  HistoryMetric,
  { title: string; unit: string; cssVar: string; icon: LucideIcon; iconWrap: string }
> = {
  temperature: {
    title: "Temperature",
    unit: "°C",
    cssVar: "--metric-temp",
    icon: Thermometer,
    iconWrap: "bg-metric-temp/10 text-metric-temp",
  },
  soil: {
    title: "Soil Moisture",
    unit: "%",
    cssVar: "--metric-soil",
    icon: Droplets,
    iconWrap: "bg-metric-soil/10 text-metric-soil",
  },
  light: {
    title: "Light Intensity",
    unit: "lx",
    cssVar: "--metric-light",
    icon: Sun,
    iconWrap: "bg-metric-light/10 text-metric-light",
  },
  nutrient: {
    title: "Nutrient",
    unit: "ppm",
    cssVar: "--metric-nutrient",
    icon: Leaf,
    iconWrap: "bg-metric-nutrient/10 text-metric-nutrient",
  },
};

interface Props {
  data: SensorData[];
  loading?: boolean;
  metric: HistoryMetric;
  /** Taller plot when only one graph is shown */
  size?: "default" | "tall";
}

export const HistoryChart = ({ data, loading, metric, size = "default" }: Props) => {
  const meta = HISTORY_CHART_METRIC_META[metric];
  const gradientId = useId().replace(/:/g, "");
  const stroke = `hsl(var(${meta.cssVar}))`;

  const chartData = data
    .slice()
    .sort((a, b) => a.ts - b.ts)
    .map((d) => ({
      time: new Date(d.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      value: d[metric],
    }));

  const Icon = meta.icon;

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="mb-4 flex items-center gap-2">
        <div
          className={cn("flex h-8 w-8 items-center justify-center rounded-lg", meta.iconWrap)}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">{meta.title} history</h2>
          <p className="text-xs text-muted-foreground">Last {chartData.length} readings</p>
        </div>
      </div>

      <div
        className={cn(
          "w-full",
          size === "tall" ? "h-64 sm:h-80" : "h-52 sm:h-56"
        )}
      >
        {loading ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading history…
          </div>
        ) : chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No data yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={stroke} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="time"
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
              />
              <YAxis
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                width={40}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "0.75rem",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "hsl(var(--muted-foreground))" }}
                formatter={(v: number) => [`${v.toFixed(1)} ${meta.unit}`, meta.title]}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={stroke}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};
