import axios from "axios";

export const API_BASE = "http://localhost:3000";

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 8000,
});

export interface SensorData {
  deviceId: string;
  temperature: number;
  soil: number;
  light: number;
  nutrient: number;
  ts: number;
}

export const fetchLatest = (deviceId: string) =>
  api.get<SensorData>(`/data/${deviceId}`).then((r) => r.data);

export const fetchHistory = (deviceId: string, limit = 50) =>
  api.get<SensorData[]>(`/history/${deviceId}`, { params: { limit } }).then((r) => r.data);

export const sendControl = (payload: {
  deviceId: string;
  device: "pump1" | "pump2" | "fan" | "led";
  state: boolean;
}) => api.post("/control", payload).then((r) => r.data);
