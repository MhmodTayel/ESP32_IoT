/*
 * ESP32 IoT — sensors + LED + two pumps + fan (H-bridge pairs, polling)
 *
 * Pump 1:  GPIO 32 / 33  (server field "pump1")
 * Pump 2:  GPIO 18 / 19  (server field "pump2")
 * Fan:     GPIO 21 / 22  (server field "fan")
 * Each pair: ON = IN1 HIGH & IN2 LOW, OFF = both LOW (swap pins if direction is wrong).
 *
 * Libraries: WiFi, HTTPClient, Adafruit Unified Sensor, DHT sensor library (DHT_Unified).
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <DHT_U.h>

//////////////// NETWORK //////////////////
const char *WIFI_SSID = "EsraaWiFi";
const char *WIFI_PASSWORD = "123456789";

const char *SERVER_HOST = "192.168.1.36";
const uint16_t SERVER_PORT = 3000;

const char *DEVICE_ID = "esp32-1";

String dataUrl() {
  return String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/data";
}

String controlUrl() {
  return String("http://") + SERVER_HOST + ":" + SERVER_PORT + "/api/control/" + DEVICE_ID;
}

//////////////// OUTPUT PINS //////////////////
#define LED_PIN 23

#define PUMP1_H_IN1 32
#define PUMP1_H_IN2 33

#define PUMP2_H_IN1 18
#define PUMP2_H_IN2 19

#define FAN_H_IN1 21
#define FAN_H_IN2 22

//////////////// DHT //////////////////
#define DHTPIN 4
#define DHTTYPE DHT22
DHT_Unified dht(DHTPIN, DHTTYPE);

float temperature = 0;
unsigned long lastDHT = 0;
unsigned long lastSend = 0;

const unsigned long dhtInterval = 2000;
const unsigned long sendInterval = 2000;

//////////////// SOIL //////////////////
#define SOIL_PIN 34
int soilValue = 0;
int soilPercent = 0;

int soilDry = 3200;
int soilWet = 1200;

//////////////// LIGHT //////////////////
#define LDR_PIN 35
int lightValue = 0;
int lightPercent = 0;

/** Grow / supplemental LED: ON when measured light is below this % (0–100). */
const int LIGHT_LED_ON_BELOW_PERCENT = 30;

//////////////// COLOR //////////////////
#define S0 14
#define S1 13
#define S2 26
#define S3 25
#define SENSOR_OUT 27

int red, green, blue;
int nutrientValue = 0;

//////////////// CONTROL POLL //////////////////
unsigned long lastControlPoll = 0;
const unsigned long controlPollInterval = 500;

/** Last commands from server (updated by pollServerControls). */
bool cmdPump1 = false;
bool cmdPump2 = false;
bool cmdFan = false;
bool cmdLed = false;

////////////////////////////////////////////////

static bool jsonBoolField(const String &json, const char *field) {
  String key = String("\"") + field + "\":";
  int i = json.indexOf(key);
  if (i < 0) return false;
  i += key.length();
  while (i < (int)json.length() && (json.charAt(i) == ' ' || json.charAt(i) == '\t')) i++;
  if (i < (int)json.length() && json.substring(i, i + 4) == "true") return true;
  return false;
}

/** DC motor / pump / fan on L298-style half-bridge: forward when run, both low when off. */
static void applyHBridgePair(int pinIn1, int pinIn2, bool run) {
  if (run) {
    digitalWrite(pinIn1, HIGH);
    digitalWrite(pinIn2, LOW);
  } else {
    digitalWrite(pinIn1, LOW);
    digitalWrite(pinIn2, LOW);
  }
}

/** Pumps and fan follow server; LED is ON if light is low OR dashboard requests LED on. */
static void applyOutputsFromCommandsAndLight() {
  applyHBridgePair(PUMP1_H_IN1, PUMP1_H_IN2, cmdPump1);
  applyHBridgePair(PUMP2_H_IN1, PUMP2_H_IN2, cmdPump2);
  applyHBridgePair(FAN_H_IN1, FAN_H_IN2, cmdFan);

  bool ledOn = (lightPercent < LIGHT_LED_ON_BELOW_PERCENT) || cmdLed;
  digitalWrite(LED_PIN, ledOn ? HIGH : LOW);
}

void pollServerControls() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (millis() - lastControlPoll < controlPollInterval) return;
  lastControlPoll = millis();

  HTTPClient http;
  http.begin(controlUrl());
  int code = http.GET();

  if (code == 200) {
    String body = http.getString();
    cmdPump1 = jsonBoolField(body, "pump1");
    cmdPump2 = jsonBoolField(body, "pump2");
    cmdFan = jsonBoolField(body, "fan");
    cmdLed = jsonBoolField(body, "led");
  } else {
    Serial.print("control GET failed: ");
    Serial.println(code);
  }
  http.end();
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("IP: ");
  Serial.println(WiFi.localIP());
}

////////////////////////////////////////////////

void setup() {
  Serial.begin(115200);

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  pinMode(PUMP1_H_IN1, OUTPUT);
  pinMode(PUMP1_H_IN2, OUTPUT);
  digitalWrite(PUMP1_H_IN1, LOW);
  digitalWrite(PUMP1_H_IN2, LOW);

  pinMode(PUMP2_H_IN1, OUTPUT);
  pinMode(PUMP2_H_IN2, OUTPUT);
  digitalWrite(PUMP2_H_IN1, LOW);
  digitalWrite(PUMP2_H_IN2, LOW);

  pinMode(FAN_H_IN1, OUTPUT);
  pinMode(FAN_H_IN2, OUTPUT);
  digitalWrite(FAN_H_IN1, LOW);
  digitalWrite(FAN_H_IN2, LOW);

  connectWiFi();
  dht.begin();

  analogSetAttenuation(ADC_11db);
  analogSetPinAttenuation(SOIL_PIN, ADC_11db);
  analogSetPinAttenuation(LDR_PIN, ADC_11db);

  pinMode(SOIL_PIN, INPUT);
  pinMode(LDR_PIN, INPUT);

  pinMode(S0, OUTPUT);
  pinMode(S1, OUTPUT);
  pinMode(S2, OUTPUT);
  pinMode(S3, OUTPUT);
  pinMode(SENSOR_OUT, INPUT);

  digitalWrite(S0, HIGH);
  digitalWrite(S1, LOW);
}

////////////////////////////////////////////////

void loop() {
  pollServerControls();

  readSensors();
  applyOutputsFromCommandsAndLight();

  readDHT();

  if (millis() - lastSend >= sendInterval) {
    lastSend = millis();
    sendData();
  }
}

////////////////////////////////////////////////

void readSensors() {
  soilValue = analogRead(SOIL_PIN);
  soilPercent = map(soilValue, soilWet, soilDry, 100, 0);
  soilPercent = constrain(soilPercent, 0, 100);

  lightValue = analogRead(LDR_PIN);
  lightPercent = map(lightValue, 4095, 0, 0, 100);
  lightPercent = constrain(lightPercent, 0, 100);

  digitalWrite(S2, LOW);
  digitalWrite(S3, LOW);
  red = pulseIn(SENSOR_OUT, LOW);

  digitalWrite(S2, HIGH);
  digitalWrite(S3, HIGH);
  green = pulseIn(SENSOR_OUT, LOW);

  digitalWrite(S2, LOW);
  digitalWrite(S3, HIGH);
  blue = pulseIn(SENSOR_OUT, LOW);

  if (red < green && green < blue) {
    nutrientValue = 1;
  } else {
    nutrientValue = 0;
  }
}

////////////////////////////////////////////////

void readDHT() {
  if (millis() - lastDHT < dhtInterval) return;
  lastDHT = millis();

  sensors_event_t event;
  dht.temperature().getEvent(&event);

  if (!isnan(event.temperature)) {
    temperature = event.temperature;
  }
}

////////////////////////////////////////////////

void sendData() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(dataUrl());
  http.addHeader("Content-Type", "application/json");

  String json = "{";
  json += "\"deviceId\":\"" + String(DEVICE_ID) + "\",";
  json += "\"temperature\":" + String(temperature) + ",";
  json += "\"soil\":" + String(soilPercent) + ",";
  json += "\"light\":" + String(lightPercent) + ",";
  json += "\"nutrient\":" + String(nutrientValue);
  json += "}";

  int code = http.POST(json);

  Serial.print("POST /api/data ");
  Serial.println(code);

  http.end();
}
