import { useState } from "react";
import { Button } from "@/components/ui/button";
import { sendControl } from "@/lib/api";
import { Droplet, Droplets, Fan, Lightbulb, Power } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Props {
  deviceId: string;
}

type DeviceKey = "pump1" | "pump2" | "fan" | "led";

const controls: { key: DeviceKey; label: string; hint: string; icon: typeof Power }[] = [
  { key: "pump1", label: "Pump 1", hint: "H-bridge · GPIO 32 & 33", icon: Droplet },
  { key: "pump2", label: "Pump 2", hint: "H-bridge · GPIO 18 & 19", icon: Droplets },
  { key: "fan", label: "Fan", hint: "H-bridge · GPIO 21 & 22", icon: Fan },
  { key: "led", label: "LED", hint: "Grow light override", icon: Lightbulb },
];

export const ControlPanel = ({ deviceId }: Props) => {
  const [state, setState] = useState<Record<DeviceKey, boolean>>({
    pump1: false,
    pump2: false,
    fan: false,
    led: false,
  });
  const [busy, setBusy] = useState<DeviceKey | null>(null);

  const toggle = async (key: DeviceKey) => {
    const next = !state[key];
    setBusy(key);
    setState((s) => ({ ...s, [key]: next }));
    try {
      await sendControl({ deviceId, device: key, state: next });
      const label = controls.find((c) => c.key === key)?.label ?? key;
      toast.success(`${label} ${next ? "ON" : "OFF"}`);
    } catch {
      setState((s) => ({ ...s, [key]: !next }));
      const label = controls.find((c) => c.key === key)?.label ?? key;
      toast.error(`Failed to toggle ${label}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Power className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-semibold">Controls</h2>
          <p className="text-xs text-muted-foreground">Device: {deviceId}</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {controls.map(({ key, label, hint, icon: Icon }) => {
          const on = state[key];
          return (
            <div
              key={key}
              className="flex items-center justify-between rounded-xl border border-border bg-background/50 p-3"
            >
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-lg transition-[var(--transition-smooth)]",
                    on ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-medium">{label}</p>
                  <p className="text-xs text-muted-foreground">
                    {on ? "Running" : "Idle"} · {hint}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={on ? "default" : "secondary"}
                disabled={busy === key}
                onClick={() => toggle(key)}
                className="min-w-[68px]"
              >
                {on ? "ON" : "OFF"}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
