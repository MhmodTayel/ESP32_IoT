import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Cpu, Wifi, WifiOff } from "lucide-react";

interface Props {
  deviceId: string;
  onChange: (id: string) => void;
  connected: boolean;
}

export const DeviceSelector = ({ deviceId, onChange, connected }: Props) => {
  const [value, setValue] = useState(deviceId);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (v && v !== deviceId) onChange(v);
  };

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-card border border-border p-5 shadow-[var(--shadow-card)]">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[image:var(--gradient-primary)] text-primary-foreground">
          <Cpu className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-lg font-semibold tracking-tight">IoT Dashboard</h1>
          <p className="text-sm text-muted-foreground">Real-time ESP32 monitoring</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
            connected
              ? "bg-success/10 text-success"
              : "bg-destructive/10 text-destructive"
          }`}
        >
          {connected ? (
            <>
              <span className="pulse-dot inline-block h-2 w-2 rounded-full bg-success" />
              <Wifi className="h-3.5 w-3.5" />
              Live
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" />
              Offline
            </>
          )}
        </div>

        <form onSubmit={submit} className="flex items-center gap-2">
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="esp32-1"
            className="w-40 sm:w-48"
            aria-label="Device ID"
          />
          <Button type="submit" variant="default">
            Load
          </Button>
        </form>
      </div>
    </div>
  );
};
