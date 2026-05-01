require("dotenv").config();

const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const SensorData = require("./models/SensorData");

/** In-memory relay outputs per deviceId (same non-DB approach as before). */
const controlStateByDevice = new Map();

/** Matches ESP32 firmware: pump1 @ 32/33, pump2 @ 18/19, fan @ 21/22 (H-bridge pairs). */
function defaultControlSnapshot() {
  return { pump1: false, pump2: false, fan: false, led: false };
}

function getControlSnapshot(deviceId) {
  const stored = controlStateByDevice.get(deviceId);
  if (!stored) {
    return defaultControlSnapshot();
  }
  return {
    pump1: !!stored.pump1,
    pump2: !!stored.pump2,
    fan: !!stored.fan,
    led: !!stored.led,
  };
}

const PORT = Number(process.env.PORT) || 3000;
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error("Missing MONGO_URI environment variable");
  process.exit(1);
}

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*" },
});

app.use(cors());

/** Max JSON body size (embedded clients often send tiny payloads). */
const JSON_BODY_LIMIT = 1024 * 1024;

/**
 * JSON is strict: unquoted `nan` / `infinity` (common from C/Arduino prints) are invalid.
 * Normalize those tokens to null, then parse — same outcome as valid JSON with nulls.
 */
function jsonBodyParser(req, res, next) {
  if (!req.is("application/json")) {
    return next();
  }

  const chunks = [];
  let size = 0;
  let settled = false;

  function done(err) {
    if (settled) return;
    settled = true;
    next(err);
  }

  req.on("data", (chunk) => {
    if (settled) return;
    size += chunk.length;
    if (size > JSON_BODY_LIMIT) {
      req.destroy();
      const err = new Error("Request body too large");
      err.status = err.statusCode = 413;
      return done(err);
    }
    chunks.push(chunk);
  });

  req.on("end", () => {
    if (settled) return;
    try {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) {
        req.body = {};
        return done();
      }
      const fixed = raw
        .replace(/:\s*nan\b/gi, ":null")
        .replace(/:\s*-?infinity\b/gi, ":null");
      req.body = JSON.parse(fixed);
      done();
    } catch (err) {
      err.status = err.statusCode = 400;
      err.type = "entity.parse.failed";
      done(err);
    }
  });

  req.on("error", done);
}

app.use(jsonBodyParser);

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseOptionalNumber(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: undefined };
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    return { ok: false, error: `Invalid number for ${fieldName}` };
  }
  return { ok: true, value: n };
}

app.post(
  "/api/data",
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Invalid JSON body" });
    }

    const deviceId =
      typeof body.deviceId === "string" ? body.deviceId.trim() : "";
    if (!deviceId) {
      return res.status(400).json({ error: "deviceId is required" });
    }

    const fields = ["temperature", "soil", "light", "nutrient"];
    const numeric = {};
    for (const f of fields) {
      const parsed = parseOptionalNumber(body[f], f);
      if (!parsed.ok) {
        return res.status(400).json({ error: parsed.error });
      }
      numeric[f] = parsed.value;
    }

    const doc = await SensorData.create({
      deviceId,
      temperature: numeric.temperature,
      soil: numeric.soil,
      light: numeric.light,
      nutrient: numeric.nutrient,
    });

    const payload = doc.toObject();
    io.emit("sensor-data", payload);
    return res.status(200).json({ ok: true });
  })
);

app.get(
  "/api/data/:deviceId",
  asyncHandler(async (req, res) => {
    const deviceId = String(req.params.deviceId || "").trim();
    if (!deviceId) {
      return res.status(400).json({ error: "deviceId is required" });
    }

    const record = await SensorData.findOne({ deviceId })
      .sort({ ts: -1 })
      .lean();

    if (!record) {
      return res.status(404).json({ error: "No data for this device" });
    }

    return res.status(200).json(record);
  })
);

app.get(
  "/api/history/:deviceId",
  asyncHandler(async (req, res) => {
    const deviceId = String(req.params.deviceId || "").trim();
    if (!deviceId) {
      return res.status(400).json({ error: "deviceId is required" });
    }

    let limit = 50;
    if (req.query.limit !== undefined) {
      const n = Number(req.query.limit);
      if (!Number.isInteger(n) || n < 1 || n > 500) {
        return res
          .status(400)
          .json({ error: "limit must be an integer between 1 and 500" });
      }
      limit = n;
    }

    const records = await SensorData.find({ deviceId })
      .sort({ ts: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json(records);
  })
);

app.get("/api/control/:deviceId", (req, res) => {
  const deviceId = String(req.params.deviceId || "").trim();
  if (!deviceId) {
    return res.status(400).json({ error: "deviceId is required" });
  }
  return res.status(200).json(getControlSnapshot(deviceId));
});

app.post(
  "/api/control",
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== "object") {
      return res.status(400).json({ error: "Invalid JSON body" });
    }

    const deviceId =
      typeof body.deviceId === "string" ? body.deviceId.trim() : "";
    if (!deviceId) {
      return res.status(400).json({ error: "deviceId is required" });
    }

    const device = body.device;
    if (
      device !== "pump1" &&
      device !== "pump2" &&
      device !== "fan" &&
      device !== "led"
    ) {
      return res
        .status(400)
        .json({ error: "device must be pump1, pump2, fan, or led" });
    }

    if (typeof body.state !== "boolean") {
      return res.status(400).json({ error: "state must be a boolean" });
    }

    let stored = controlStateByDevice.get(deviceId);
    if (!stored) {
      stored = { pump1: false, pump2: false, fan: false, led: false };
      controlStateByDevice.set(deviceId, stored);
    }
    stored[device] = body.state;

    const snapshot = getControlSnapshot(deviceId);
    io.emit("control", {
      deviceId,
      device,
      state: body.state,
      pump1: snapshot.pump1,
      pump2: snapshot.pump2,
      fan: snapshot.fan,
      led: snapshot.led,
    });
    return res.status(200).json({ ok: true });
  })
);

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, _next) => {
  const status = Number(err.status || err.statusCode) || 500;
  if (status === 400 && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON body" });
  }
  if (status >= 400 && status < 500) {
    return res.status(status).json({ error: err.message || "Bad request" });
  }
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
});

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
});

async function start() {
  await mongoose.connect(MONGO_URI);
  console.log("Connected to MongoDB");

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`HTTP + Socket.IO listening on 0.0.0.0:${PORT} (reachable from LAN / ESP32)`);
  });
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
