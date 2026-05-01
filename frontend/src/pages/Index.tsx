import { useEffect, useMemo, useState } from "react";
import { Thermometer, Droplets, Sun, Leaf } from "lucide-react";
import { DeviceSelector } from "@/components/DeviceSelector";
import { MetricCard } from "@/components/MetricCard";
import {
  HistoryChart,
  ALL_HISTORY_METRICS,
} from "@/components/HistoryChart";
import { HistoryGraphVisibility, type ChartVisibility } from "@/components/HistoryGraphVisibility";
import { ControlPanel } from "@/components/ControlPanel";
import { fetchHistory, fetchLatest, type SensorData } from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const DEFAULT_DEVICE = "esp32-1";
const HISTORY_LIMIT = 50;

const defaultChartVisibility = (): ChartVisibility => ({
  temperature: true,
  soil: true,
  light: true,
  nutrient: true,
});

/** Tailwind grid classes for the chart area; count is number of visible graphs */
function chartsAreaGridClass(visibleCount: number): string {
  if (visibleCount <= 1) return "grid grid-cols-1 gap-4";
  if (visibleCount === 2) return "grid grid-cols-1 gap-4 sm:grid-cols-2";
  if (visibleCount === 3) return "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3";
  return "grid grid-cols-1 gap-4 sm:grid-cols-2";
}

const Index = () => {
  const [deviceId, setDeviceId] = useState(DEFAULT_DEVICE);
  const [latest, setLatest] = useState<SensorData | null>(null);
  const [history, setHistory] = useState<SensorData[]>([]);
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [chartVisible, setChartVisible] = useState<ChartVisibility>(defaultChartVisibility);

  const visibleMetrics = useMemo(
    () => ALL_HISTORY_METRICS.filter((m) => chartVisible[m]),
    [chartVisible]
  );
  const hasVisibleCharts = visibleMetrics.length > 0;

  // Initial + on-device-change fetch
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLatest(null);
    setHistory([]);

    Promise.allSettled([fetchLatest(deviceId), fetchHistory(deviceId, HISTORY_LIMIT)])
      .then(([l, h]) => {
        if (cancelled) return;
        if (l.status === "fulfilled") setLatest(l.value);
        if (h.status === "fulfilled") setHistory(h.value || []);
        if (l.status === "rejected" && h.status === "rejected") {
          toast.error("Could not reach backend");
        }
      })
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  // Socket subscription
  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onSensor = (data: SensorData) => {
      if (!data || data.deviceId !== deviceId) return;
      setLatest(data);
      setHistory((prev) => {
        const next = [...prev, data];
        return next.length > HISTORY_LIMIT ? next.slice(-HISTORY_LIMIT) : next;
      });
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("sensor-data", onSensor);
    setConnected(socket.connected);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("sensor-data", onSensor);
    };
  }, [deviceId]);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <DeviceSelector deviceId={deviceId} onChange={setDeviceId} connected={connected} />

      <section
        aria-label="Live metrics"
        className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <MetricCard
          label="Temperature"
          value={latest?.temperature}
          unit="°C"
          icon={Thermometer}
          tone="temp"
          loading={loading}
        />
        <MetricCard
          label="Soil Moisture"
          value={latest?.soil}
          unit="%"
          icon={Droplets}
          tone="soil"
          loading={loading}
        />
        <MetricCard
          label="Light Intensity"
          value={latest?.light}
          unit="lx"
          icon={Sun}
          tone="light"
          loading={loading}
        />
        <MetricCard
          label="Nutrient"
          value={latest?.nutrient}
          unit="ppm"
          icon={Leaf}
          tone="nutrient"
          loading={loading}
        />
      </section>

      <div className="mt-5 space-y-4">
        <HistoryGraphVisibility
          visible={chartVisible}
          onChange={(metric, shown) =>
            setChartVisible((prev) => ({
              ...prev,
              [metric]: shown,
            }))
          }
        />

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {hasVisibleCharts ? (
            <div className={cn(chartsAreaGridClass(visibleMetrics.length), "lg:col-span-2")}>
              {visibleMetrics.map((m) => (
                <HistoryChart
                  key={m}
                  data={history}
                  loading={loading}
                  metric={m}
                  size={visibleMetrics.length === 1 ? "tall" : "default"}
                />
              ))}
            </div>
          ) : (
            <div className="flex min-h-[14rem] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/15 px-6 py-10 text-center lg:col-span-2">
              <p className="text-sm font-medium text-foreground">No graphs selected</p>
              <p className="max-w-sm text-xs text-muted-foreground">
                Turn on one or more sensors under &ldquo;History graphs&rdquo; to show charts here. Device controls stay
                available on the right.
              </p>
            </div>
          )}
          <ControlPanel deviceId={deviceId} />
        </section>
      </div>

      {latest?.ts && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Last update: {new Date(latest.ts).toLocaleString()}
        </p>
      )}
    </main>
  );
};

export default Index;
