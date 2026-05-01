#include <WiFi.h>
#include <HTTPClient.h>
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <DHT_U.h>

//////////////// WIFI / API //////////////////
const char *ssid = "EsraaWiFi";
const char *password = "123456789";

/** Same host:port as POST /api/data (no trailing slash). */
const char *API_BASE = "http://192.168.1.36:3000";
const char *deviceId = "esp32-1";

String urlData() { return String(API_BASE) + "/api/data"; }
String urlControl() { return String(API_BASE) + "/api/control/" + deviceId; }

//////////////// LED (GPIO23) //////////////////
#define LED_PIN 23

/** Turn grow LED on when LDR reading is below this % (0–100). */
const int LIGHT_LED_ON_BELOW_PERCENT = 30;

/** How often to GET control JSON (ms). Lower = faster dashboard override (more HTTP). */
const unsigned long LED_POLL_MS = 150;

unsigned long lastLedPoll = 0;
bool cmdLed = false;

//////////////// DHT //////////////////
#define DHTPIN 4
#define DHTTYPE DHT22
DHT_Unified dht(DHTPIN, DHTTYPE);

float temperature = 0;
unsigned long lastDHT = 0;
unsigned long lastSend = 0;

const unsigned long dhtInterval = 2000;
/** How often ESP POSTs /api/data — dashboard updates roughly this often (not SENSOR_LOG_MS). */
const unsigned long sendInterval = 1000;
/** Serial-only snapshot interval; does not delay HTTP or the web UI. */
const unsigned long SENSOR_LOG_MS = 5000;

unsigned long lastSensorLog = 0;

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

//////////////// COLOR //////////////////
#define S0 14
#define S1 13
#define S2 26
#define S3 25
#define sensorOut 27

/** pulseIn max wait (µs) so color reads do not block LED updates for seconds. */
const uint32_t COLOR_PULSE_US = 100000;

int red, green, blue;
int nutrientValue = 0;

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

/** Fetch control JSON; `led` from server can force LED on in bright conditions (OR with LDR rule). */
static void pollLedFromServer() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (millis() - lastLedPoll < LED_POLL_MS) return;
  lastLedPoll = millis();

  HTTPClient http;
  http.setTimeout(5000);
  http.begin(urlControl());
  int code = http.GET();
  if (code == 200) {
    String body = http.getString();
    cmdLed = jsonBoolField(body, "led");
  }
  http.end();
}

static void applyLedOutput() {
  const bool darkEnoughForGrow = (lightPercent < LIGHT_LED_ON_BELOW_PERCENT);
  const bool on = darkEnoughForGrow || cmdLed;
  digitalWrite(LED_PIN, on ? HIGH : LOW);
}

/** Pretty-print sensors to Serial every SENSOR_LOG_MS (debug only). */
static void logSensorsIfDue() {
  if (millis() - lastSensorLog < SENSOR_LOG_MS) return;
  lastSensorLog = millis();

  const bool ledOn = digitalRead(LED_PIN) == HIGH;

  Serial.println();
  Serial.println("  ----------  sensors  ----------");
  Serial.printf("  uptime        : %lu s\n", millis() / 1000UL);
  Serial.printf("  temperature   : %.1f C\n", temperature);
  Serial.printf("  soil          : %d %%  (ADC %d)\n", soilPercent, soilValue);
  Serial.printf("  light         : %d %%  (ADC %d)\n", lightPercent, lightValue);
  Serial.printf("  nutrient flag : %d\n", nutrientValue);
  Serial.printf("  LED pin       : %s\n", ledOn ? "ON" : "OFF");
  Serial.printf("  dashboard led : %s\n", cmdLed ? "ON" : "OFF");
  Serial.println("  -------------------------------");
  Serial.println();
}

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
  }
}

////////////////////////////////////////////////

void setup() {
  Serial.begin(115200);

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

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
  pinMode(sensorOut, INPUT);

  digitalWrite(S0, HIGH);
  digitalWrite(S1, LOW);
}

////////////////////////////////////////////////

void loop() {
  pollLedFromServer();
  applyLedOutput();

  readSensors();

  pollLedFromServer();
  applyLedOutput();

  readDHT();

  if (millis() - lastSend >= sendInterval) {
    lastSend = millis();
    sendData();
  }

  applyLedOutput();
  logSensorsIfDue();
}

////////////////////////////////////////////////

void readSensors() {

  // 🌱 Soil
  soilValue = analogRead(SOIL_PIN);
  soilPercent = map(soilValue, soilWet, soilDry, 100, 0);
  soilPercent = constrain(soilPercent, 0, 100);

  // 🌞 Light (FIXED INVERSION)
  lightValue = analogRead(LDR_PIN);

  // inverted correctly: high = bright
  lightPercent = map(lightValue, 4095, 0, 0, 100);
  lightPercent = constrain(lightPercent, 0, 100);

  // 🎨 Color sensor (bounded pulseIn so LED polling is not starved)
  digitalWrite(S2, LOW);
  digitalWrite(S3, LOW);
  red = pulseIn(sensorOut, LOW, COLOR_PULSE_US);

  digitalWrite(S2, HIGH);
  digitalWrite(S3, HIGH);
  green = pulseIn(sensorOut, LOW, COLOR_PULSE_US);

  digitalWrite(S2, LOW);
  digitalWrite(S3, HIGH);
  blue = pulseIn(sensorOut, LOW, COLOR_PULSE_US);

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
  http.setTimeout(20000);
  http.begin(urlData());
  http.addHeader("Content-Type", "application/json");

  String json = "{";
  json += "\"deviceId\":\"" + String(deviceId) + "\",";
  json += "\"temperature\":" + String(temperature) + ",";
  json += "\"soil\":" + String(soilPercent) + ",";
  json += "\"light\":" + String(lightPercent) + ",";
  json += "\"nutrient\":" + String(nutrientValue);
  json += "}";

  (void)http.POST(json);

  http.end();
}
