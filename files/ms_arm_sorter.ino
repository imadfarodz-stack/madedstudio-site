/*
  MS ARM Studio · sorter for the real arm (MS arm, Arduino Uno)

  Everything the receiver does, plus the belt, the color sensor, the servo
  position wires and the error correction that uses them. Upload this one instead of the receiver.

  Wiring (same pins as the studio's Build > Wiring picture)
    Base, shoulder, elbow, gripper servos -> D3, D5, D6, D9
    HM-10 TX -> D10,  HM-10 RX -> D11 through a 1k/2k divider
    L298N IN1 -> D7,  IN2 -> D8  (leave the ENA jumper on)
    TCS3200 S0 S1 S2 S3 -> A0 A1 A2 A3,  OUT -> D4,  VCC 5 V, GND
    Servos: 5 V 5 A supply. Belt motor: 12 V supply. Join every ground.

  Position wires (optional). Solder one thin wire to the middle leg of the
  potentiometer inside each servo:
    base -> A4,  shoulder -> A5,  elbow -> A0
  The elbow needs A0, so move the sensor's S0 wire from A0 to D12, then set
  POSITION_WIRES to 1 below.

  Lines it understands, over USB (115200) or Bluetooth (9600)
    B90 S100 E80 G30   move, in servo degrees (ignored while sorting)
    A1 / A0            start sorting / stop everything and hold still
    M1 / M0            belt on / off
    W1400              ms from the sensor to the pick point (saved)
    CR CG CB CE        learn red, green, blue or the empty belt (saved)
    K                  read the color once
    F1 / F0            send the servo positions / stop sending them
    Z1 / Z0            correct each joint from its position wire / stop correcting
    QS4003 -3270       what the shoulder wire means: degrees = 0.4003 x reading - 32.70
                       (B, S or E; the studio sends it after you calibrate; saved)
    TS130 0            test: move the shoulder to 130 at once and record it
    TS130 1500         the same, eased over 1500 ms (B, S or E)
    H                  still here: a page that started a sort sends this
    ?                  report the position
*/

#include <Servo.h>
#include <SoftwareSerial.h>
#include <EEPROM.h>

#define POSITION_WIRES 0      // 1 = the three position wires are soldered
#define AUTO_START     0      // 1 = sort as soon as it has power, no page needed

const byte PINS[4] = {3, 5, 6, 9};             // base, shoulder, elbow, gripper
const byte BT_RX = 10, BT_TX = 11;
const byte BELT_1 = 7, BELT_2 = 8;
#if POSITION_WIRES
const byte TCS_S0 = 12;
const byte POT[3] = {A4, A5, A0};
#else
const byte TCS_S0 = A0;
#endif
const byte TCS_S1 = A1, TCS_S2 = A2, TCS_S3 = A3, TCS_OUT = 4;

// safe range for each servo, so a bad line can't push the arm into itself
const int MIN_DEG[4] = {0, 15, 10, 20};
const int MAX_DEG[4] = {180, 165, 170, 100};
const int START_DEG[4] = {90, 100, 80, 30};    // the studio's Home pose

// Poses for sorting, in servo degrees: base, shoulder, elbow.
// The studio's Code > Arduino page fills these in from your calibration.
// [poses]
const int WAIT_POSE[3]   = {90, 74, 65};
const int ABOVE_POSE[3]  = {90, 70, 58};
const int PICK_POSE[3]   = {90, 52, 36};
const int LIFT_POSE[3]   = {90, 73, 63};
const int BIN_POSE[3][3] = {{180, 106, 54}, {58, 106, 54}, {0, 106, 54}};   // red, green, blue
const int GRIP_OPEN = 30, GRIP_CLOSED = 80;
// [/poses]

const float SORT_SPEED = 80;                   // degrees per second while sorting
const int STEP_DEG = 3;                        // most degrees per 15 ms for moves sent by the page
const unsigned long STEP_MS = 15;
const unsigned long LOST_MS = 4000;            // page silent this long while sorting: stop

enum { RED, GREEN, BLUE, EMPTY, UNKNOWN };
const char COLOR_CH[] = "RGBE?";

struct Saved {
  unsigned int magic, travel;
  unsigned int ref[4][3];                      // pulse width in us through the red, green and blue filter
} cfg;
const unsigned int MAGIC = 0x5A32;
const Saved DEFAULTS = { MAGIC, 1400, {{50, 150, 120}, {130, 80, 110}, {150, 110, 60}, {220, 240, 200}} };

Servo servo[4];
SoftwareSerial bt(BT_RX, BT_TX);
int target[4], current[4];
char usbBuf[40], btBuf[40];
byte usbLen = 0, btLen = 0;
bool belt = false, sendPos = false, fromPage = false;
unsigned long lastStep = 0, lastHeard = 0, lastSee = 0, lastPose = 0, lastPot = 0;

/* ---------- output ----------
   SoftwareSerial switches interrupts off while it sends, which would stretch
   the servo pulses and make the arm twitch. So Bluetooth text waits in a small
   queue and goes out only in the quiet gap after the four servo pulses. */
char q[96];
byte qHead = 0, qTail = 0;
bool servoGap() {
  noInterrupts();
  unsigned int end = OCR1A, now = TCNT1;       // the Servo library sets OCR1A to 20 ms (40000) for the gap
  interrupts();
  return end >= 39000 && end > now && end - now > 2600;
}
void pumpBt() {
  if (qHead != qTail && servoGap()) { bt.write(q[qTail]); qTail = (qTail + 1) % sizeof(q); }
}
class Both : public Print {
 public:
  size_t write(uint8_t c) {
    Serial.write(c);
    byte n = (qHead + 1) % sizeof(q);
    if (n != qTail) { q[qHead] = c; qHead = n; }
    return 1;
  }
} out;

/* ---------- belt and color sensor ---------- */
void setBelt(bool on) {
  if (on == belt) return;
  belt = on;
  digitalWrite(BELT_1, on);
  digitalWrite(BELT_2, LOW);
  out.println(on ? F("BELT 1") : F("BELT 0"));
}

// pulse width through one filter: the middle of three reads, so one read
// stretched by a servo interrupt doesn't count
unsigned int pulse(bool s2, bool s3) {
  digitalWrite(TCS_S2, s2);
  digitalWrite(TCS_S3, s3);
  delayMicroseconds(100);
  unsigned int a[3];
  for (byte i = 0; i < 3; i++) {
    unsigned long v = pulseIn(TCS_OUT, LOW, 4000);
    a[i] = v ? v : 4000;
  }
  return max(min(a[0], a[1]), min(max(a[0], a[1]), a[2]));
}
void readSensor(unsigned int *rgb) {
  rgb[0] = pulse(LOW, LOW);
  rgb[1] = pulse(HIGH, HIGH);
  rgb[2] = pulse(LOW, HIGH);
}
// the learned color whose three readings are nearest, compared as ratios
byte nearest(const unsigned int *rgb) {
  byte best = UNKNOWN;
  float bd = 0.6;                              // further than this from all four: not sure
  for (byte c = 0; c < 4; c++) {
    float d = 0;
    for (byte k = 0; k < 3; k++) { float e = log((float)rgb[k] / cfg.ref[c][k]); d += e * e; }
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}
void learn(byte c) {
  unsigned long sum[3] = {0, 0, 0};
  unsigned int v[3];
  for (byte i = 0; i < 8; i++) { readSensor(v); for (byte k = 0; k < 3; k++) sum[k] += v[k]; }
  for (byte k = 0; k < 3; k++) cfg.ref[c][k] = sum[k] / 8;
  EEPROM.put(0, cfg);
  out.print(F("LEARNED ")); out.println(COLOR_CH[c]);
}
void sayColor() {
  unsigned int v[3];
  readSensor(v);
  out.print(F("COLOR ")); out.print(COLOR_CH[nearest(v)]);
  for (byte k = 0; k < 3; k++) { out.print(' '); out.print(v[k]); }
  out.println();
}

/* ---------- sorting ---------- */
enum { OFF, GO_WAIT, LOOK, TRAVEL, GO_ABOVE, GO_PICK, CLOSE, GO_LIFT, GO_BIN, OPEN_UP };
byte stage = OFF, cube = UNKNOWN, seen = UNKNOWN, seenN = 0;
unsigned long stageT = 0, moveT = 0, moveMs = 0;
int from[4];
bool easing = false;

void glide(const int *p, int grip) {
  float most = 0;
  for (byte i = 0; i < 4; i++) {
    from[i] = current[i];
    target[i] = constrain(i < 3 ? p[i] : grip, MIN_DEG[i], MAX_DEG[i]);
    most = max(most, (float)abs(target[i] - from[i]));
  }
  moveMs = most / SORT_SPEED * 1500 + 1;       // 1.5 = peak over average speed of the eased move
  moveT = millis();
  easing = true;
}
void sayPose() {
  const char n[] = "BSEG";
  out.print('P');
  for (byte i = 0; i < 4; i++) { out.print(' '); out.print(n[i]); out.print(current[i]); }
  out.println();
}
void next(byte s) { stage = s; stageT = millis(); }
void holdStill() {
  easing = false;
  for (byte i = 0; i < 4; i++) target[i] = current[i];
}
void startSort(bool page) {
  if (stage != OFF) return;
  fromPage = page;
  lastHeard = millis();
  seenN = 0;
  out.println(F("SORT 1"));
  glide(WAIT_POSE, GRIP_OPEN);
  next(GO_WAIT);
}
void stopSort() {
  setBelt(false);
  holdStill();
  if (stage != OFF) { stage = OFF; out.println(F("SORT 0")); }
  sayPose();                                   // the page takes over from here
}
void sortStep() {
  unsigned long now = millis();
  if (stage == OFF) return;
  if (fromPage && now - lastHeard > LOST_MS) { out.println(F("LOST")); stopSort(); return; }
  switch (stage) {
    case GO_WAIT:
      if (!easing) { setBelt(true); seenN = 0; next(LOOK); }
      break;
    case LOOK:
      if (now - lastSee >= 40) {
        lastSee = now;
        unsigned int v[3];
        readSensor(v);
        byte c = nearest(v);
        seenN = (c == seen) ? min(seenN + 1, 9) : 1;
        seen = c;
        if (c <= BLUE && seenN >= 3) {
          cube = c;
          out.print(F("SEE ")); out.println(COLOR_CH[c]);
          next(TRAVEL);
        }
      }
      break;
    case TRAVEL:
      if (now - stageT >= cfg.travel) { setBelt(false); glide(ABOVE_POSE, GRIP_OPEN); next(GO_ABOVE); }
      break;
    case GO_ABOVE: if (!easing) { glide(PICK_POSE, GRIP_OPEN); next(GO_PICK); } break;
    case GO_PICK:  if (!easing) { glide(PICK_POSE, GRIP_CLOSED); next(CLOSE); } break;
    case CLOSE:    if (!easing && now - stageT > moveMs + 250) { glide(LIFT_POSE, GRIP_CLOSED); next(GO_LIFT); } break;
    case GO_LIFT:  if (!easing) { glide(BIN_POSE[cube], GRIP_CLOSED); next(GO_BIN); } break;
    case GO_BIN:   if (!easing) { glide(BIN_POSE[cube], GRIP_OPEN); next(OPEN_UP); } break;
    case OPEN_UP:
      if (!easing && now - stageT > moveMs + 200) {
        out.print(F("SORTED ")); out.println(COLOR_CH[cube]);
        glide(WAIT_POSE, GRIP_OPEN);
        next(GO_WAIT);
      }
      break;
  }
}

/* ---------- error correction ----------
   An outer integral loop around each servo. While a joint is told to stand
   still, the Arduino compares where it was sent with where its position wire
   says it is, and adds the difference to the servo's angle bit by bit:
       trim += KI x error x time,   never more than MOST_TRIM degrees
   While the joint moves it waits, because every servo trails a moving target. */
float trim[3] = {0, 0, 0};                     // degrees added to what the servo is told
int sentUs[4] = {0, 0, 0, 0};
#if POSITION_WIRES
const float KI = 2.0, DEAD = 0.3, MOST_TRIM = 12, TOO_FAR = 20;
const unsigned long REST_MS = 250;             // still for this long before correcting
struct Fix { unsigned int magic; byte on; float a[3], b[3]; } fix;
const unsigned int FIX_MAGIC = 0x4651;
const int FIX_AT = 100;                        // its place in the EEPROM, after cfg
unsigned long movedT[3] = {0, 0, 0}, lastFix = 0, lastTrim = 0;
bool wireBad[3] = {false, false, false};

void fixStep(unsigned long now) {
  if (now - lastFix < 50) return;
  float dt = min(now - lastFix, 200UL) / 1000.0;
  lastFix = now;
  for (byte i = 0; i < 3; i++) {
    if (!fix.on || fix.a[i] == 0) { trim[i] = 0; continue; }
    unsigned int s = 0;
    for (byte n = 0; n < 16; n++) s += analogRead(POT[i]);
    bool bad = s < 25 * 16 || s > 1000U * 16;  // a loose wire must never move the arm
    if (bad != wireBad[i]) { wireBad[i] = bad; if (bad) { out.print(F("WIRE ")); out.println("BSE"[i]); } }
    if (bad) { trim[i] *= 0.9; continue; }
    if (now - movedT[i] < REST_MS) continue;
    float e = current[i] - (fix.a[i] * s / 16 + fix.b[i]);
    if (fabs(e) < DEAD || fabs(e) > TOO_FAR) continue;   // close enough, or blocked: don't push harder
    trim[i] = constrain(trim[i] + KI * e * dt, -MOST_TRIM, MOST_TRIM);
  }
}
void fixLine(const char *l) {                  // "QS4003 -3270"
  const char *n = "BSE", *c = l[1] ? strchr(n, toupper(l[1])) : 0;
  if (!c) return;
  char *end;
  float a = strtol(l + 2, &end, 10) / 10000.0, b = atol(end) / 100.0;
  if (fabs(a) < 0.05 || fabs(a) > 2) return;
  fix.a[c - n] = a; fix.b[c - n] = b;
  EEPROM.put(FIX_AT, fix);
}
void fixOn(bool on) {
  fix.on = on;
  EEPROM.put(FIX_AT, fix);
  out.println(on ? F("FIX 1") : F("FIX 0"));
}
#endif
// tells one servo its angle, trim included, in steps finer than a degree
void drive(byte i) {
  float d = current[i] + (i < 3 ? trim[i] : 0);
  int us = 544 + (int)(constrain(d, MIN_DEG[i], MAX_DEG[i]) * 1856 / 180);
  if (us != sentUs[i]) { sentUs[i] = us; servo[i].writeMicroseconds(us); }
}

/* ---------- test recorder ----------
   Moves one joint and reads its position wire 150 times on the Arduino's own
   clock, so the link can't blur the timing. Sends the readings afterwards. */
#if POSITION_WIRES
const byte REC_N = 150;
const unsigned int REC_WAIT = 100;             // ms recorded before the move starts
unsigned int rec[REC_N];
byte recAt = 0, recJoint = 0, recStage = 0;    // stage: 0 off, 1 recording, 2 sending
unsigned int recGap = 10, recMove = 0;
int recTo = 0;
bool recGo = false;
unsigned long recT = 0;

void recStart(const char *l) {
  const char *n = "BSE", *c = strchr(n, toupper(l[1]));
  if (!l[1] || !c || stage != OFF) { out.println(F("REC X")); return; }
  char *end;
  recJoint = c - n;
  recTo = constrain((int)strtol(l + 2, &end, 10), MIN_DEG[recJoint], MAX_DEG[recJoint]);
  recMove = constrain(atoi(end), 0, 4000);
  recGap = max(10, (REC_WAIT + recMove + 900) / REC_N + 1);
  holdStill();
  recAt = 0; recGo = false; recStage = 1; recT = millis();
}
void recStop() {
  if (recStage) { recStage = 0; out.println(F("REC X")); }
}
void recStep() {
  if (recStage == 1) {
    unsigned long t = millis() - recT;
    if (!recGo && t >= REC_WAIT) {
      recGo = true;
      for (byte i = 0; i < 4; i++) from[i] = target[i] = current[i];
      target[recJoint] = recTo;
      moveMs = recMove + 1;                    // 1 ms: the servo gets the whole step at once
      moveT = millis(); easing = true;
      lastStep = moveT - STEP_MS;
    }
    if (t >= (unsigned long)recAt * recGap) {
      unsigned int s = 0;
      for (byte n = 0; n < 8; n++) s += analogRead(POT[recJoint]);
      rec[recAt] = s;                          // the sum of 8 reads: finer than one read
      if (++recAt == REC_N) {
        recStage = 2; recAt = 0;
        out.print(F("REC ")); out.print("BSE"[recJoint]);
        out.print(' '); out.print(recGap); out.print(' '); out.println(REC_WAIT);
      }
    }
  } else if (recStage == 2 && qHead == qTail) {  // one line at a time, so Bluetooth keeps up
    out.print(F("R ")); out.print(recAt);
    for (byte i = 0; i < 10; i++) { out.print(' '); out.print(rec[recAt++]); }
    out.println();
    if (recAt == REC_N) { recStage = 0; out.println(F("REC OK")); }
  }
}
#endif

/* ---------- input ---------- */
void moveLine(char *line) {
  bool any = false;
  for (char *p = line; *p; p++) {
    int i = -1;
    switch (toupper(*p)) { case 'B': i = 0; break; case 'S': i = 1; break; case 'E': i = 2; break; case 'G': i = 3; break; }
    if (i < 0) continue;
    char *end;
    long v = strtol(p + 1, &end, 10);
    if (end == p + 1) continue;                // no number after the letter
    if (!any) { any = true; easing = false; }
    target[i] = constrain((int)v, MIN_DEG[i], MAX_DEG[i]);
    p = end - 1;
  }
}
void handle(char *l) {
  lastHeard = millis();
#if POSITION_WIRES
  if (strchr("ABSEG", toupper(l[0]))) recStop();   // any move or stop ends a test
#endif
  switch (toupper(l[0])) {
    case 'A': if (l[1] == '1') startSort(true); else stopSort(); break;
    case 'M': if (stage == OFF) setBelt(l[1] == '1'); break;
    case 'W': cfg.travel = constrain(atoi(l + 1), 0, 20000); EEPROM.put(0, cfg);
              out.print(F("TRAVEL ")); out.println(cfg.travel); break;
    case 'C': if (stage == OFF) { const char *c = strchr(COLOR_CH, toupper(l[1])); if (l[1] && c && c - COLOR_CH < 4) learn(c - COLOR_CH); } break;
    case 'K': if (stage == OFF) sayColor(); break;
    case 'F': sendPos = l[1] == '1';
#if !POSITION_WIRES
              if (sendPos) { sendPos = false; out.println(F("NOWIRES")); }
#endif
              break;
#if POSITION_WIRES
    case 'T': recStart(l); break;
    case 'Q': fixLine(l); break;
    case 'Z': fixOn(l[1] == '1'); break;
#else
    case 'T': case 'Z': out.println(F("NOWIRES")); break;
    case 'Q': break;
#endif
    case 'H': break;
    case '?': out.println(F("MS ARM sorter")); sayPose(); break;
    default:  if (stage == OFF) moveLine(l);
  }
}
void readFrom(Stream &in, char *buf, byte &len) {
  while (in.available()) {
    char c = in.read();
    if (c == '\n' || c == '\r') { if (len) { buf[len] = 0; handle(buf); len = 0; } }
    else if (len < 39) buf[len++] = c;
    else len = 0;                              // line too long, drop it
  }
}

/* ---------- main ---------- */
void setup() {
  Serial.begin(115200);
  bt.begin(9600);
  pinMode(BELT_1, OUTPUT); pinMode(BELT_2, OUTPUT);
  pinMode(TCS_S0, OUTPUT); pinMode(TCS_S1, OUTPUT); pinMode(TCS_S2, OUTPUT); pinMode(TCS_S3, OUTPUT);
  pinMode(TCS_OUT, INPUT);
  digitalWrite(TCS_S0, HIGH); digitalWrite(TCS_S1, LOW);   // 20 % output, slow enough for the Uno to time
  EEPROM.get(0, cfg);
  if (cfg.magic != MAGIC) cfg = DEFAULTS;
  for (byte i = 0; i < 4; i++) {
    target[i] = current[i] = START_DEG[i];
    servo[i].attach(PINS[i]);
    drive(i);
  }
#if POSITION_WIRES
  EEPROM.get(FIX_AT, fix);
  if (fix.magic != FIX_MAGIC) { memset(&fix, 0, sizeof fix); fix.magic = FIX_MAGIC; }
#endif
  out.println(F("MS ARM sorter ready"));
#if AUTO_START
  delay(1500);
  startSort(false);
#endif
}

void loop() {
  readFrom(Serial, usbBuf, usbLen);
  readFrom(bt, btBuf, btLen);
  pumpBt();
  sortStep();
#if POSITION_WIRES
  recStep();
  if (!recStage) fixStep(millis());            // a test records the servo as it is
#endif

  unsigned long now = millis();
  if (now - lastStep >= STEP_MS) {
    lastStep = now;
    float t = easing ? min(1.0, (now - moveT) / (float)moveMs) : 0;
    for (byte i = 0; i < 4; i++) {
      int v = easing ? from[i] + (int)lround((target[i] - from[i]) * t * t * (3 - 2 * t))
                     : current[i] + constrain(target[i] - current[i], -STEP_DEG, STEP_DEG);
#if POSITION_WIRES
      if (v != current[i] && i < 3) movedT[i] = now;
#endif
      current[i] = v;
      drive(i);
    }
    if (easing && t >= 1) easing = false;
  }
  if (stage != OFF && now - lastPose >= 150) { lastPose = now; sayPose(); }
#if POSITION_WIRES
  if (sendPos && !recStage && now - lastPot >= 100) {
    lastPot = now;
    out.print('F');
    for (byte i = 0; i < 3; i++) {
      unsigned int s = 0;
      for (byte n = 0; n < 8; n++) s += analogRead(POT[i]);
      out.print(' '); out.print(s / 8);
    }
    out.println();
  }
  if (fix.on && !recStage && now - lastTrim >= 200) {   // what it adds right now, in tenths of a degree
    lastTrim = now;
    out.print('Z');
    for (byte i = 0; i < 3; i++) { out.print(' '); out.print((int)lround(trim[i] * 10)); }
    out.println();
  }
#endif
}
