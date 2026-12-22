/*
  MS ARM Studio · full control for the real arm (MS arm, Arduino Uno)
  Driven over USB by maded.studio/arm.

  Wiring (servo signal wires)
    Base      MG996R  -> D3
    Shoulder  MG996R  -> D5   (main arm)
    Elbow     MG996R  -> D6   (forearm)
    Gripper   MG90S   -> D9
  Power the servos from a separate 5-6 V supply rated 5 A or more.
  Join that supply's GND to the Arduino GND. Do not feed the MG996Rs
  from the Arduino 5V pin: they pull far more current than it can give.

  Serial: 115200 baud, one command per line, ending in a newline.
    B90 S100 E80 G30   move joints to these angles (any subset, 0-180)
    V90                top speed, degrees per second
    A240               acceleration, degrees per second squared
    H                  go to the home pose
    X                  stop: hold where the arm is now and ignore moves
    R                  release after X
    ?                  report the current position
  Replies: READY ..., POS B.. S.. E.. G.., STOPPED, RELEASED, FROZEN, ERR ...

  Every joint moves with a trapezoid profile (speed up, cruise, slow down),
  so moves are smooth even when the page sends big jumps.
*/
#include <Servo.h>

const uint8_t NJ = 4;
const char    NAME[NJ]  = {'B', 'S', 'E', 'G'};
const uint8_t PIN[NJ]   = {3, 5, 6, 9};
const float   HOME[NJ]  = {90, 90, 90, 40};
// Hardware limits. Tighten them once you know your arm's safe range.
const float   MIN_A[NJ] = {0, 0, 0, 0};
const float   MAX_A[NJ] = {180, 180, 180, 180};
const int     US_MIN = 544, US_MAX = 2400;   // Servo library defaults

Servo servo[NJ];
float pos[NJ], vel[NJ], tgt[NJ];
float maxSpeed = 90;    // deg/s
float accel    = 240;   // deg/s^2
bool  frozen   = false;

char    buf[64];
uint8_t len = 0;
unsigned long lastStep = 0;

void writeServo(uint8_t i) {
  servo[i].writeMicroseconds(US_MIN + (int)(pos[i] * (US_MAX - US_MIN) / 180.0 + 0.5));
}

void report() {
  Serial.print(F("POS"));
  for (uint8_t i = 0; i < NJ; i++) {
    Serial.print(' ');
    Serial.print(NAME[i]);
    Serial.print((int)(pos[i] + 0.5));
  }
  Serial.println();
}

int jointIndex(char c) {
  for (uint8_t i = 0; i < NJ; i++) if (NAME[i] == c) return i;
  return -1;
}

void handleLine(char *s) {
  bool blocked = false;
  while (*s) {
    char c = toupper(*s++);
    if (c == ' ' || c == ',' || c == '\t') continue;
    int j = jointIndex(c);
    if (j >= 0 || c == 'V' || c == 'A') {
      char *end;
      float v = strtod(s, &end);
      if (end == s) { Serial.print(F("ERR number missing after ")); Serial.println(c); return; }
      s = end;
      if (c == 'V')      maxSpeed = constrain(v, 5, 600);
      else if (c == 'A') accel = constrain(v, 10, 5000);
      else if (frozen)   blocked = true;
      else               tgt[j] = constrain(v, MIN_A[j], MAX_A[j]);
    } else if (c == 'H') {
      if (frozen) blocked = true;
      else for (uint8_t i = 0; i < NJ; i++) tgt[i] = HOME[i];
    } else if (c == 'X') {
      frozen = true;
      for (uint8_t i = 0; i < NJ; i++) { tgt[i] = pos[i]; vel[i] = 0; }
      Serial.println(F("STOPPED"));
    } else if (c == 'R') {
      frozen = false;
      Serial.println(F("RELEASED"));
    } else if (c == '?') {
      report();
    } else {
      Serial.print(F("ERR unknown command "));
      Serial.println(c);
      return;
    }
  }
  if (blocked) Serial.println(F("FROZEN"));
}

void stepJoint(uint8_t i, float dt) {
  float d = tgt[i] - pos[i];
  if (fabs(d) < 0.02 && fabs(vel[i]) < 1) {
    if (pos[i] != tgt[i]) { pos[i] = tgt[i]; writeServo(i); }
    vel[i] = 0;
    return;
  }
  float dir  = d > 0 ? 1 : -1;
  float vmax = min(maxSpeed, sqrt(2 * accel * fabs(d)));  // slow down before the target
  float dv   = accel * dt;
  vel[i] += constrain(dir * vmax - vel[i], -dv, dv);
  pos[i] += vel[i] * dt;
  if ((tgt[i] - pos[i]) * dir < 0) { pos[i] = tgt[i]; vel[i] = 0; }  // no overshoot
  writeServo(i);
}

void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < NJ; i++) {
    pos[i] = tgt[i] = HOME[i];
    vel[i] = 0;
    writeServo(i);                       // set the pulse first, so attach starts at home
    servo[i].attach(PIN[i], US_MIN, US_MAX);
  }
  lastStep = millis();
  Serial.println(F("READY MS-ARM"));
  report();
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (len) { buf[len] = 0; handleLine(buf); len = 0; }
    } else if (len < sizeof(buf) - 1) {
      buf[len++] = c;
    } else {
      len = 0;
      Serial.println(F("ERR line too long"));
    }
  }
  unsigned long now = millis();
  if (now - lastStep >= 10) {            // 100 Hz motion update
    float dt = (now - lastStep) / 1000.0;
    lastStep = now;
    for (uint8_t i = 0; i < NJ; i++) stepJoint(i, dt);
  }
}
