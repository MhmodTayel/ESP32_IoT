#include <WiFi.h>
#include <HTTPClient.h>
#include <Adafruit_Sensor.h>
#include <DHT.h>
#include <DHT_U.h>

//////////////// WIFI //////////////////
const char* ssid = "EsraaWiFi";
const char* password = "123456789";

const char* serverUrl = "http://192.168.1.10:3000/api/data";
const char* deviceId = "esp32-1";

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

//////////////// COLOR //////////////////
#define S0 14
#define S1 13
#define S2 26
#define S3 25
#define sensorOut 27

int red, green, blue;
int nutrientValue = 0;

////////////////////////////////////////////////

void connectWiFi() {
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
  }
}

////////////////////////////////////////////////

void setup() {
  Serial.begin(115200);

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

  readSensors();

  readDHT();

  if (millis() - lastSend >= sendInterval) {
    lastSend = millis();
    sendData();
  }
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

  // 🎨 Color sensor
  digitalWrite(S2, LOW);
  digitalWrite(S3, LOW);
  red = pulseIn(sensorOut, LOW);

  digitalWrite(S2, HIGH);
  digitalWrite(S3, HIGH);
  green = pulseIn(sensorOut, LOW);

  digitalWrite(S2, LOW);
  digitalWrite(S3, HIGH);
  blue = pulseIn(sensorOut, LOW);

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
  http.begin(serverUrl);
  http.addHeader("Content-Type", "application/json");

  String json = "{";
  json += "\"deviceId\":\"" + String(deviceId) + "\",";
  json += "\"temperature\":" + String(temperature) + ",";
  json += "\"soil\":" + String(soilPercent) + ",";
  json += "\"light\":" + String(lightPercent) + ",";
  json += "\"nutrient\":" + String(nutrientValue);
  json += "}";

  int code = http.POST(json);

  Serial.print("HTTP: ");
  Serial.println(code);

  http.end();
}