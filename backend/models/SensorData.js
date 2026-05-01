const mongoose = require("mongoose");

const sensorDataSchema = new mongoose.Schema(
  {
    deviceId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    temperature: { type: Number },
    soil: { type: Number },
    light: { type: Number },
    nutrient: { type: Number },
    ts: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { versionKey: false }
);

module.exports = mongoose.model("SensorData", sensorDataSchema);
