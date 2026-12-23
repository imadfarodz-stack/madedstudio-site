/*
  MS ARM · the one program for the arm (Arduino Uno)

  Moves the arm from the studio over USB or Bluetooth, sorts cubes by color,
  plays the steps you taught it, and controls the joints with a PID when the
  servo position wires are soldered. Your settings are sent by the studio
  (maded.studio/arm-studio) and kept in the Arduino's memory, so this file is the same for everyone
  and you never have to change it. After power on it does nothing by itself,
  unless you choose that in the studio.

  Wiring (same pins as the studio's Build > Wiring picture)
    Base, shoulder, elbow, gripper servos -> D3, D5, D6, D9
    HM-10 TX -> D10,  HM-10 RX -> D11 through a 1k/2k divider
    L298N IN1 -> D7,  IN2 -> D8  (leave the ENA jumper on)
    TCS3200 S0 S1 S2 S3 -> A0 A1 A2 A3,  OUT -> D4,  VCC 5 V, GND
    Servos: 5 V 5 A supply. Belt motor: 12 V supply. Join every ground.

  Position wires (optional). Solder one thin wire to the middle leg of the
  potentiometer inside each servo:
    base -> A4,  shoulder -> A5,  elbow -> A0
  The elbow needs A0, so move the sensor's S0 wire from A0 to D12, then switch on
  Position wires in the studio.

  Lines it understands, over USB (115200) or Bluetooth (9600)
   Moving
    B90 S100 E80 G30   move, in servo degrees (ignored while sorting or playing)
    L90 240            own speed limit: degrees per second, then per second squared (L0: none)
    N                  go to the home pose
    X / R              stop everything and ignore moves / release
    ?                  what is set, and the position
   Checked lines, so a lost or damaged character can't move the arm to a wrong place
    B90 S100*12345     any line may end with * and a checksum (CRC-16) of everything before
                       the number. If it doesn't fit, the line is dropped and answered with BAD.
    A1#12345           with # $ % & or = instead of *, the arm answers GOT 12345. The page sends
                       the line again until it hears that, and the arm runs it only once.
                       After the first checked line, lines without a checksum are dropped,
                       until a plain ? comes, as from a page that doesn't know checksums.
                       X stops the arm the moment the letter arrives, with or without all this.
   Sorting
    A1 / A0            start sorting / stop everything and hold still
    M1 / M0            belt on / off
    W1400              ms from the sensor to the pick point (saved)
    CR CG CB CE        learn red, green, blue or the empty belt (saved)
    K                  read the color once
    J0 90 74 65        a sorting pose: 0 wait, 1 above, 2 pick, 3 lift, 4 5 6 the boxes (saved)
    J7 30 80           gripper open and closed (saved)
   Your calibration, set in the studio's First start (all saved)
    J8 0 15 10 20      the least each servo may turn: base, shoulder, elbow, gripper
    J9 180 165 170 100 the most each servo may turn
    J10 90 100 80 30   where each servo stands in the home pose, also right after power on
    J11 90 0 90 1 1 1  offset of base, shoulder, elbow, then 1 or -1 for the way each one turns
    J12                send the calibration, so every phone and computer uses the same
    H                  still here: a page that started a sort sends this
   Your steps
    I0 7 1 80          7 steps follow, 1 = repeat, 80 degrees per second (saved)
    I1 90 100 80 30 5  step 1: base, shoulder, elbow, gripper, then wait 0.5 s (saved)
    D1 / D0            play the steps / stop
    O0 O1 O2           after power on: do nothing / sort / play the steps (saved)
   Position wires
    U1 / U0            the three wires are soldered / they are not (saved)
    F1 / F0            send the servo positions / stop sending them
    Q1 4003 -3270      what the shoulder wire means: degrees = 0.4003 x reading - 32.70
                       (0 base, 1 shoulder, 2 elbow; the studio sends it after you calibrate; saved)
    Z1 / Z0            correct each joint from its position wire / stop correcting (saved)
    V1 800 2500 10 80  PID values for the shoulder, times 100: Kp 8, Ki 25, Kd 0.10,
                       then the most it may turn the servo, degrees per second
    P1 / P0            run the PID on all three joints / stop it (always off after power on)
    P2 1 60            find the PID values of the shoulder: small swings at 60 degrees per second
    P3 120 130 60 1200 one learning try: base, shoulder, elbow, in 1200 ms, then learn from the error
    P4                 forget what was learned
    Y1 130 2500        test: a step of the shoulder to 130 with the PID, recorded for 2500 ms
    T1 130 0           test: move the shoulder to 130 at once, without the PID, and record it
    T1 130 1500        the same, eased over 1500 ms
*/

#include <Servo.h>
#include <SoftwareSerial.h>
#include <EEPROM.h>
#include <util/crc16.h>

const byte PINS[4] = {3, 5, 6, 9};             // base, shoulder, elbow, gripper
const byte BT_RX = 10, BT_TX = 11;
const byte BELT_1 = 7, BELT_2 = 8;
const byte POT[3] = {A4, A5, A0};              // position wires, when there are any
const byte TCS_S0 = 12, TCS_S0_OLD = A0;       // S0 is on A0 until the elbow's position wire needs that pin
const byte TCS_S1 = A1, TCS_S2 = A2, TCS_S3 = A3, TCS_OUT = 4;

// safe range for each servo, so a bad line can't push the arm into itself.
// First start in the studio makes it narrower for your arm, never wider.
const int LEAST_DEG[4] = {0, 15, 10, 20};
const int MOST_DEG[4] = {180, 165, 170, 100};
struct Calib {
  unsigned int magic;
  byte low[4], high[4], start[4];              // servo degrees; start is the studio's Home pose
  int off[3]; signed char dir[3];              // only kept for the pages: servo = off + dir x joint angle
} cal;
const unsigned int CAL_MAGIC = 0x4341;
const Calib CAL_DEFAULTS = { CAL_MAGIC, {0, 15, 10, 20}, {180, 165, 170, 100}, {90, 100, 80, 30}, {90, 0, 90}, {1, 1, 1} };
const int CAL_AT = 172;                        // its place in the EEPROM, between the settings and your steps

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

// What the studio sends about your arm. Angles are servo degrees.
enum { WAIT_AT, ABOVE, PICK, LIFT, BOX };      // BOX + 0, 1, 2: red, green, blue
struct Settings {
  unsigned int magic;
  byte pose[7][3];                             // base, shoulder, elbow
  byte gripOpen, gripClosed;
  byte wires;                                  // 1 = the three position wires are soldered
  byte atStart;                                // after power on: 0 nothing, 1 sort, 2 play the steps
  byte steps, repeat, speed;                   // your steps: how many, over and over, degrees per second
} set;
const unsigned int SET_MAGIC = 0x4D33;
const Settings SET_DEFAULTS = { SET_MAGIC,
  {{90, 74, 65}, {90, 70, 58}, {90, 52, 36}, {90, 73, 63}, {180, 106, 54}, {58, 106, 54}, {0, 106, 54}},
  30, 80, 0, 0, 0, 0, 80 };
const int SET_AT = 140, STEPS_AT = 200;        // places in the EEPROM; cfg is at 0, fix at 100
const byte MOST_STEPS = 120;
struct Step { byte deg[4], wait; };            // wait in tenths of a second

Servo servo[4];
SoftwareSerial bt(BT_RX, BT_TX);
int target[4], current[4];
struct Port {                                  // what has arrived over USB and over Bluetooth
  char buf[40];
  byte len;                                    // 40: the line was too long
  bool strict;                                 // the page sends checksums, so every line needs one
  unsigned int last;                           // checksum of the last line answered with GOT
} usb, ble;
unsigned long lastBt = 0;                      // when the last Bluetooth character came
bool belt = false, sendPos = false, fromPage = false, frozen = false;
float topSpeed = 0, accel = 240, at[4], vel[4];   // the L line: moves smoothed here instead of by the page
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
  if (ble.len && millis() - lastBt < 30) return;   // sending now would damage the line that is arriving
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

// S0 and S1 high and low: the sensor's 20 % output, slow enough for the Uno to time.
// A0 becomes an output only when nothing else drives it: with the pull-up on, the
// sensor's S0 reads high, but a servo's position wire holds it low. Driving that
// wire would send the servo the wrong way.
void sensorOn() {
  static bool done = false;
  if (done || set.wires) return;
  pinMode(TCS_S0_OLD, INPUT_PULLUP);
  delay(2);
  bool nothing = analogRead(TCS_S0_OLD) > 900;
  pinMode(TCS_S0_OLD, INPUT);
  if (nothing) { pinMode(TCS_S0_OLD, OUTPUT); digitalWrite(TCS_S0_OLD, HIGH); done = true; }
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
  sensorOn();
  unsigned long sum[3] = {0, 0, 0};
  unsigned int v[3];
  for (byte i = 0; i < 8; i++) { readSensor(v); for (byte k = 0; k < 3; k++) sum[k] += v[k]; }
  for (byte k = 0; k < 3; k++) cfg.ref[c][k] = sum[k] / 8;
  EEPROM.put(0, cfg);
  out.print(F("LEARNED ")); out.println(COLOR_CH[c]);
}
void sayColor() {
  unsigned int v[3];
  sensorOn();
  readSensor(v);
  out.print(F("COLOR ")); out.print(COLOR_CH[nearest(v)]);
  for (byte k = 0; k < 3; k++) { out.print(' '); out.print(v[k]); }
  out.println();
}

/* ---------- sorting and playing your steps ---------- */
enum { OFF, GO_WAIT, LOOK, TRAVEL, GO_ABOVE, GO_PICK, CLOSE, GO_LIFT, GO_BIN, OPEN_UP, PLAY, REST };
byte stepAt = 0;
Step step;
byte stage = OFF, cube = UNKNOWN, seen = UNKNOWN, seenN = 0;
unsigned long stageT = 0, moveT = 0, moveMs = 0;
int from[4];
bool easing = false;

void glide(const byte *p, int grip, float speed = SORT_SPEED) {
  float most = 0;
  for (byte i = 0; i < 4; i++) {
    from[i] = current[i];
    target[i] = constrain(i < 3 ? (int)p[i] : grip, (int)cal.low[i], (int)cal.high[i]);
    most = max(most, (float)abs(target[i] - from[i]));
  }
  moveMs = most / speed * 1500 + 1;       // 1.5 = peak over average speed of the eased move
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
  for (byte i = 0; i < 4; i++) { target[i] = at[i] = current[i]; vel[i] = 0; }
}
void startSort(bool page) {
  if (stage != OFF || frozen) return;
  fromPage = page;
  sensorOn();
  lastHeard = millis();
  seenN = 0;
  out.println(F("SORT 1"));
  glide(set.pose[WAIT_AT], set.gripOpen);
  next(GO_WAIT);
}
void stopSort() {                              // stops sorting or playing
  setBelt(false);
  holdStill();
  if (stage != OFF) {
    out.println(stage >= PLAY ? F("PLAY 0") : F("SORT 0"));
    stage = OFF;
  }
  sayPose();                                   // the page takes over from here
}
void playStep() {
  EEPROM.get(STEPS_AT + stepAt * (int)sizeof(Step), step);
  glide(step.deg, step.deg[3], constrain(set.speed, 5, 200));
  out.print(F("AT ")); out.println(stepAt + 1);
  next(PLAY);
}
void startPlay() {
  if (stage != OFF || frozen || !set.steps) return;
  fromPage = false;                            // the steps go on without a page
  stepAt = 0;
  out.println(F("PLAY 1"));
  playStep();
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
      if (now - stageT >= cfg.travel) { setBelt(false); glide(set.pose[ABOVE], set.gripOpen); next(GO_ABOVE); }
      break;
    case GO_ABOVE: if (!easing) { glide(set.pose[PICK], set.gripOpen); next(GO_PICK); } break;
    case GO_PICK:  if (!easing) { glide(set.pose[PICK], set.gripClosed); next(CLOSE); } break;
    case CLOSE:    if (!easing && now - stageT > moveMs + 250) { glide(set.pose[LIFT], set.gripClosed); next(GO_LIFT); } break;
    case GO_LIFT:  if (!easing) { glide(set.pose[BOX + cube], set.gripClosed); next(GO_BIN); } break;
    case GO_BIN:   if (!easing) { glide(set.pose[BOX + cube], set.gripOpen); next(OPEN_UP); } break;
    case OPEN_UP:
      if (!easing && now - stageT > moveMs + 200) {
        out.print(F("SORTED ")); out.println(COLOR_CH[cube]);
        glide(set.pose[WAIT_AT], set.gripOpen);
        next(GO_WAIT);
      }
      break;
    case PLAY: if (!easing) next(REST); break;
    case REST:
      if (now - stageT < step.wait * 100UL) break;
      if (++stepAt >= set.steps) {
        if (!set.repeat) { stopSort(); break; }
        stepAt = 0;
      }
      playStep();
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
const float KI = 2.0, DEAD = 0.3, MOST_TRIM = 12, TOO_FAR = 20;
const unsigned long REST_MS = 250;             // still for this long before correcting
struct Fix { unsigned int magic; byte on; float a[3], b[3]; } fix;
const unsigned int FIX_MAGIC = 0x4651;
const int FIX_AT = 100;                        // its place in the EEPROM, after cfg
unsigned long movedT[3] = {0, 0, 0}, lastFix = 0, lastTrim = 0;
bool pidRuns(byte i);
bool wireBad[3] = {false, false, false};

void fixStep(unsigned long now) {
  if (now - lastFix < 50) return;
  float dt = min(now - lastFix, 200UL) / 1000.0;
  lastFix = now;
  for (byte i = 0; i < 3; i++) {
    if (pidRuns(i)) continue;                  // the PID does more than this already
    if (!fix.on || fix.a[i] == 0) { trim[i] = fabs(trim[i]) < 0.1 ? 0 : trim[i] * 0.7; continue; }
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
void fixLine(const char *l) {                  // "Q1 4003 -3270"
  byte i = l[1] - '0';
  if (i > 2) return;
  char *end;
  float a = strtol(l + 2, &end, 10) / 10000.0, b = atol(end) / 100.0;
  if (fabs(a) < 0.05 || fabs(a) > 2) return;
  fix.a[i] = a; fix.b[i] = b;
  EEPROM.put(FIX_AT, fix);
}
void fixOn(bool on) {
  fix.on = on;
  EEPROM.put(FIX_AT, fix);
  out.println(on ? F("FIX 1") : F("FIX 0"));
}

/* ---------- PID ----------
   The loop from the studio's Lab, around each servo. Every 20 ms:
       error = where the joint should be - what its position wire says
       speed = Kp x error + Ki x (sum of error x time) - Kd x (speed of the joint)
       angle = angle + speed x time        <- this goes to the servo
   The servo keeps its own controller inside and follows that angle with a lag,
   so to this loop it looks like 1 / (s (lag s + 1)), the same motor as in the Lab.
   That is why the Lab's Kp, Ki and Kd can be used here as they are.
   A step test compares with the target itself, as in the Lab. During normal
   moves the servo gets the move directly, and the PID compares the joint with
   where a healthy servo would be by then. So it corrects only what goes wrong. */
const unsigned long PID_MS = 20;
const float LEAD = 25;                         // most degrees the servo's angle may run ahead of the joint
const float V_LAG = 0.02;                      // seconds of smoothing on the measured speed
const float SERVO_LAG = 0.11;                  // seconds a healthy servo trails a move
struct Pid {
  float kp, ki, kd, most;                      // most: speed limit, degrees per second
  float sum, y, v, angle, peak, lastPeak;      // sum: the Ki part, already times Ki
  float want;                                  // where a healthy servo would be now
  int ref;                                     // where the joint should be, at the last turn
  byte lost, swings; bool up;
  unsigned long stuckT;
} pid[3];
bool pidOn = false;
char pidTest = -1;                             // the joint a step test runs on, or -1
unsigned long lastPid = 0;
void recStop();
byte numbers(const char *l, int *v, byte most);
extern byte recStage;
bool tuning = false;                           // pidTest is finding its values (see Self tuning)
float relay(byte i, float e, unsigned long now);

bool pidRuns(byte i) { return pidOn || pidTest == i; }
float readDeg(byte i, bool &ok) {              // the joint's angle from its wire, in servo degrees
  unsigned int s = 0;
  for (byte n = 0; n < 8; n++) s += analogRead(POT[i]);
  ok = s >= 25 * 8 && s <= 1000 * 8;
  return fix.a[i] * s / 8 + fix.b[i];
}
void sayPid() { out.println(pidOn ? F("PID 1") : F("PID 0")); }
// why: 0 not calibrated or no values, 1 loose wire, 2 blocked, 3 shaking, 4 the wire and the servo don't agree
void pidStop(byte i, byte why) {
  if (pidOn || pidTest >= 0) {                 // hold still where the arm is now
    holdStill();
    for (byte k = 0; k < 3; k++) if (pidRuns(k)) {
      float hold = why == 1 && k == i ? pid[k].angle : pid[k].y;
      target[k] = current[k] = at[k] = constrain((int)lround(hold), cal.low[k], cal.high[k]);
    }
  }
  pidOn = false; pidTest = -1;
  out.print(F("PID X ")); out.print("BSE"[i]); out.print(' '); out.println(why);
  recStop();
  if (stage != OFF) stopSort(); else sayPose();
}
bool pidStart(byte i) {
  Pid &c = pid[i];
  bool ok = true;
  if (c.kp > 0 && fix.a[i] != 0) c.y = readDeg(i, ok);
  else { pidStop(i, 0); return false; }
  if (!ok) { pidStop(i, 1); return false; }
  if (fabs(c.y - current[i]) > TOO_FAR) { pidStop(i, 4); return false; }
  c.angle = current[i] + trim[i];              // start from what the servo has now, so nothing jumps
  c.sum = c.v = c.peak = c.lastPeak = 0;
  c.ref = c.want = current[i]; c.lost = c.swings = 0; c.stuckT = millis();
  trim[i] = 0;
  return true;
}
void pidEnd(byte i) {                          // back to the plain servo, or to the error correction
  trim[i] = fix.on ? constrain(pid[i].angle - current[i], -MOST_TRIM, MOST_TRIM) : 0;
}
void pidSwitch(bool on) {
  if (on && !pidOn) {
    pidTest = -1;
    for (byte i = 0; i < 3; i++) if (!pidStart(i)) return;
    pidOn = true; lastPid = millis();
  } else if (!on) {
    for (byte i = 0; i < 3; i++) if (pidRuns(i)) pidEnd(i);
    pidOn = false; pidTest = -1;
  }
  sayPid();
}
void pidLine(const char *l) {                  // "V1 800 2500 10 80"
  byte i = l[1] - '0';
  if (i > 2) return;
  char *p = (char *)l + 2;
  float v[4];
  for (byte k = 0; k < 4; k++) v[k] = strtol(p, &p, 10) / 100.0;
  Pid &c = pid[i];
  c.kp = constrain(v[0], 0, 60); c.ki = constrain(v[1], 0, 80); c.kd = constrain(v[2], 0, 1.5);
  c.most = constrain(v[3] * 100, 10, 250);
  if (c.ki == 0) c.sum = 0;
}
void pidStep(unsigned long now) {
  if (now - lastPid < PID_MS || (!pidOn && pidTest < 0)) return;
  float dt = min(now - lastPid, 60UL) / 1000.0;
  lastPid = now;
  for (byte i = 0; i < 3; i++) {
    if (!pidRuns(i)) continue;
    Pid &c = pid[i];
    bool ok;
    float y = readDeg(i, ok);
    if (!ok || fabs(y - c.y) > 15) {           // nothing, or a jump no servo can make: a loose wire
      if (++c.lost >= 3) { pidStop(i, 1); return; }
      continue;
    }
    c.lost = 0;
    c.v += ((y - c.y) / dt - c.v) * dt / (V_LAG + dt);
    c.y = y;

    int moved = current[i] - c.ref;
    c.ref = current[i];
    float vWant = 0;
    if (pidTest == i) { moved = 0; c.want = c.ref; }   // a test is a pure step, as in the Lab
    else { vWant = (c.ref - c.want) / (SERVO_LAG + dt); c.want += vWant * dt; }
    float e = c.want - y;
    if (!tuning && fabs(vWant) < 2 && fabs(e) < DEAD) e = 0;   // closer than the servo can go: don't hunt
    float add = c.ki * e * dt, u = c.kp * e + c.sum + add - c.kd * (c.v - vWant);
    if (tuning) { u = relay(i, e, now); add = 0; if (!tuning) return; }
    if (fabs(u) > c.most) u = u > 0 ? c.most : -c.most;   // at full speed the sum waits
    else c.sum += add;
    c.angle += u * dt + moved;
    c.angle = constrain(c.angle, max(y - LEAD, (float)cal.low[i]), min(y + LEAD, (float)cal.high[i]));

    // the servo is told to go much further and the joint doesn't move: blocked
    if (fabs(c.angle - y) < 12 || fabs(c.v) > 6) c.stuckT = now;
    else if (now - c.stuckT > 700) { pidStop(i, 2); return; }
    // it swings around the target and the swings don't get smaller: these values shake the arm
    if (tuning) continue;                      // here the swings are wanted
    if (moved) { c.swings = 0; c.peak = c.lastPeak = 0; }
    c.peak = max(c.peak, (float)fabs(e));
    if (e != 0 && (e > 0) != c.up) {
      c.up = e > 0;
      c.swings = c.peak > 1.5 && c.peak > 0.75 * c.lastPeak ? c.swings + 1 : 0;
      c.lastPeak = c.peak; c.peak = 0;
      if (c.swings >= 7) { pidStop(i, 3); return; }
    }
  }
}

/* ---------- self tuning ----------
   Relay feedback (Astrom and Hagglund, 1984). Instead of the PID, the joint is
   sent up at a fixed speed h while it is below its place and down while it is
   above. It settles into a small steady swing of size a and period Tu, and
       Ku = 4 h / (pi sqrt(a^2 - RELAY_GAP^2))
   is the P value that would just make the loop swing for ever. The PID values
   follow from Ku and Tu with the rule of Tyreus and Luyben (1992), made for loops
   that add up a speed into an angle, like this one. */
const float RELAY_GAP = 0.3;                   // degrees past its place before the direction turns
const float SWING = 3;                         // the size of swing to aim for, degrees
const byte SKIP = 3, COUNT = 6;                // swings to let pass, and swings to measure
float tH, tHigh, tLow, tSize;                  // speed, the highest and lowest point, sum of the sizes
bool tUp, tSaid;
byte tSwings;
unsigned long tStart, tFrom;

void tuneStart(const char *l) {                // "P2 1 60"
  int v[3] = {0, 0, 60};
  numbers(l, v, 3);
  byte i = v[1];
  if (i > 2 || stage != OFF || recStage || frozen) { out.println(F("REC X")); return; }
  if (pidOn) pidSwitch(false);
  holdStill();
  if (!pidStart(i)) return;
  tH = constrain(v[2], 15, 120);
  tUp = tSaid = false; tSwings = 0; tHigh = -99; tLow = 99;
  pidTest = i; tuning = true;
  lastPid = tStart = millis();
}
float relay(byte i, float e, unsigned long now) {
  if (now - tStart > 15000 || fabs(e) > 15) { pidStop(i, 3); return 0; }
  tHigh = max(tHigh, -e); tLow = min(tLow, -e);
  if ((tSaid = !tSaid)) { out.print(F("TN ")); out.println((int)lround(-e * 10)); }   // for the chart
  if (tUp && e < -RELAY_GAP) tUp = false;
  else if (!tUp && e > RELAY_GAP) {            // one full swing is over
    tUp = true;
    float a = (tHigh - tLow) / 2;
    tHigh = -99; tLow = 99;
    tSwings++;
    if (tSwings == 2) tH = constrain(tH * SWING / max(a, 0.5f), 15, 120);   // now the right size
    if (tSwings == 2 + SKIP) { tFrom = now; tSize = 0; }
    if (tSwings > 2 + SKIP) tSize += a;
    if (tSwings == 2 + SKIP + COUNT) {
      Pid &c = pid[i];
      a = tSize / COUNT;
      float tu = (now - tFrom) / 1000.0 / COUNT;
      float ku = 4 * tH / (PI * sqrt(max(a * a - RELAY_GAP * RELAY_GAP, 0.01f)));
      c.kp = min(ku / 2.2, 60.0); c.ki = min(c.kp / (2.2 * tu), 80.0); c.kd = min(c.kp * tu / 6.3, 1.5);
      pidEnd(i);
      tuning = false; pidTest = -1;
      out.print(F("TUNE ")); out.print("BSE"[i]);
      const float r[7] = {a, tu * 10, tH, ku, c.kp, c.ki, c.kd};   // times 100, the period in ms
      for (byte k = 0; k < 7; k++) { out.print(' '); out.print(lround(r[k] * 100)); }
      out.println();
      return 0;
    }
  }
  return tUp ? tH : -tH;
}

// tells one servo its angle, in steps finer than a degree
void drive(byte i) {
  float d = current[i] + (i < 3 ? trim[i] : 0);
  if (i < 3 && pidRuns(i)) d = pid[i].angle;
  int us = 544 + (int)(constrain(d, cal.low[i], cal.high[i]) * 1856 / 180);
  if (us != sentUs[i]) { sentUs[i] = us; servo[i].writeMicroseconds(us); }
}

/* ---------- test recorder ----------
   Moves one joint and reads its position wire 150 times on the Arduino's own
   clock, so the link can't blur the timing. Sends the readings afterwards. */
const byte REC_N = 150;
const unsigned int REC_WAIT = 100;             // ms recorded before the move starts
unsigned int rec[REC_N];
byte recAt = 0, recJoint = 0, recStage = 0;    // stage: 0 off, 1 recording, 2 sending, 3 a learning try
unsigned int recGap = 10, recMove = 0;
int recTo = 0;
bool recGo = false;
unsigned long recT = 0;

void recStart(const char *l) {                 // "T1 130 1500"
  byte i = l[1] - '0';
  if (i > 2 || stage != OFF || frozen) { out.println(F("REC X")); return; }
  char *end;
  recJoint = i;
  recTo = constrain((int)strtol(l + 2, &end, 10), cal.low[recJoint], cal.high[recJoint]);
  recMove = constrain(atoi(end), 0, 4000);
  recGap = max(10, (REC_WAIT + recMove + 900) / REC_N + 1);
  holdStill();
  recAt = 0; recGo = false; recStage = 1; recT = millis();
}
void recPid(const char *l) {                   // "Y1 130 2500": the same with the PID
  byte i = l[1] - '0';
  if (i > 2 || stage != OFF || recStage || frozen) { out.println(F("REC X")); return; }
  char *end;
  recJoint = i;
  recTo = constrain((int)strtol(l + 2, &end, 10), cal.low[i], cal.high[i]);
  recMove = 0;
  recGap = max(10, (REC_WAIT + constrain(atoi(end), 500, 10000)) / REC_N + 1);
  holdStill();
  if (!pidOn && !pidStart(i)) { out.println(F("REC X")); return; }
  pidTest = i; lastPid = millis();
  recAt = 0; recGo = false; recStage = 1;
  recT = millis() + 1200;                      // first let it settle where it is
}
void recStop() {
  tuning = false;
  if (pidTest >= 0) { if (!pidOn) pidEnd(pidTest); pidTest = -1; }
  if (recStage) { recStage = 0; out.println(F("REC X")); }
}

/* ---------- learning from its own mistakes ----------
   Iterative learning control. The arm makes the same move again and again. In
   each try the three wires are read LN times, and the error at each moment goes
   into what is added to the servos at that moment in the next try:
       learned(t) = smooth( learned(t) + GAIN x error(t + AHEAD) )
   AHEAD is the time a servo takes to answer, so each correction comes that much
   earlier. The smoothing keeps out what the servo is too slow to follow. */
const byte LN = REC_N / 3;
const float GAIN = 0.7, AHEAD = 110;           // ms
int8_t learned[3][LN];                         // tenths of a servo degree
byte tries = 0;
int learnTo[3];

void learnStart(const char *l) {               // "P3 120 130 60 1200"
  int v[5];
  bool ok = numbers(l, v, 5) == 5 && stage == OFF && !recStage && !frozen;
  for (byte i = 0; i < 3; i++) if (fix.a[i] == 0) ok = false;
  if (!ok) { out.println(F("REC X")); return; }
  if (pidOn) pidSwitch(false);
  holdStill();
  for (byte i = 0; i < 3; i++) { from[i] = current[i]; learnTo[i] = constrain(v[i + 1], cal.low[i], cal.high[i]); }
  from[3] = current[3];
  recMove = constrain(v[4], 300, 4000);
  recGap = (REC_WAIT + recMove + 500) / LN + 1;
  recAt = 0; recGo = false; recStage = 3;
  recT = millis() + 1000;                      // first stand still with what was learned for the start
}
void learnForget() { memset(learned, 0, sizeof learned); tries = 0; out.println(F("LEARN 0")); }
float learnedAt(byte i, float t) {             // t in ms since the recording began
  float p = constrain(t / recGap, 0, LN - 1);
  byte n = p, m = min(n + 1, LN - 1);
  return (learned[i][n] + (learned[i][m] - learned[i][n]) * (p - n)) / 10;
}
float errorAt(byte i, float p) {               // where the joint should have been, less where it was
  p = min(p, (float)(LN - 1));
  byte n = p;
  float e[2];
  for (byte k = 0; k < 2; k++) {
    byte m = min(n + k, LN - 1);
    float u = constrain(((float)m * recGap - REC_WAIT) / recMove, 0, 1);
    e[k] = from[i] + (learnTo[i] - from[i]) * u * u * (3 - 2 * u) - (fix.a[i] * rec[m * 3 + i] / 8 + fix.b[i]);
  }
  return e[0] + (e[1] - e[0]) * (p - n);
}
void learnStop(byte i, byte why) {             // 1 loose wire, 2 blocked or far off
  recStage = 0;
  holdStill();
  out.print(F("LEARN X ")); out.print("BSE"[i]); out.print(' '); out.println(why);
  sayPose();
}
void learnNow() {
  for (byte i = 0; i < 3; i++) {
    float a = 0, b = 0;                        // the two moments before this one, not smoothed yet
    for (byte n = 0; n <= LN; n++) {
      byte m = min(n, LN - 1);
      float c = n == LN ? b : learned[i][m] + 10 * GAIN * errorAt(i, m + AHEAD / recGap);
      if (n == 0) a = c;
      else learned[i][n - 1] = constrain((int)lround((a + 2 * b + c) / 4), -120, 120);
      if (n) a = b;
      b = c;
    }
  }
  tries++;
}
void learnStep() {
  unsigned long t = millis() - recT;
  if ((long)t < 0) {                           // before moving: is every wire there?
    for (byte i = 0; i < 3; i++) { int s = analogRead(POT[i]); if (s < 25 || s > 1000) { learnStop(i, 1); return; } }
    return;
  }
  if (!recGo && t >= REC_WAIT) {
    recGo = true;
    for (byte i = 0; i < 3; i++) target[i] = learnTo[i];
    moveMs = recMove; moveT = recT + REC_WAIT; easing = true;
  }
  if (t < (unsigned long)recAt * recGap) return;
  for (byte i = 0; i < 3; i++) {
    unsigned int s = 0;
    for (byte n = 0; n < 8; n++) s += analogRead(POT[i]);
    rec[recAt * 3 + i] = s;
    if (s < 25 * 8 || s > 1000 * 8) { learnStop(i, 1); return; }
    if (fabs(errorAt(i, recAt)) > TOO_FAR) { learnStop(i, 2); return; }
  }
  if (++recAt < LN) return;
  learnNow();
  recStage = 2; recAt = 0;
  out.print(F("LEARN ")); out.print(tries); out.print(' '); out.print(recGap); out.print(' '); out.println(REC_WAIT);
}
void recStep() {
  if (recStage == 3) { learnStep(); return; }
  if (recStage == 1) {
    unsigned long t = millis() - recT;
    if ((long)t < 0) return;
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
        if (pidTest >= 0) { if (!pidOn) pidEnd(pidTest); pidTest = -1; }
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
    target[i] = constrain((int)v, cal.low[i], cal.high[i]);
    p = end - 1;
  }
}
// numbers after the letter: "J0 90 74 65" gives 0, 90, 74, 65; returns how many
byte numbers(const char *l, int *v, byte most) {
  byte n = 0;
  char *end;
  for (l++; n < most; n++) { v[n] = strtol(l, &end, 10); if (end == l) break; l = end; }
  return n;
}
void saySettings() {                           // "MS ARM 4 U0 O0 I7": version (4 knows checked lines), wires, after power on, steps
  out.print(F("MS ARM 4 U")); out.print(set.wires);
  out.print(F(" O")); out.print(set.atStart);
  out.print(F(" I")); out.println(set.steps);
}
void save() { EEPROM.put(SET_AT, set); }
void calLine(const int *v) {                   // J8 to J11
  for (byte k = 0; k < 4; k++) {
    int d = v[k + 1];
    if (v[0] == 8) cal.low[k] = constrain(d, LEAST_DEG[k], MOST_DEG[k]);
    else if (v[0] == 9) cal.high[k] = constrain(d, LEAST_DEG[k], MOST_DEG[k]);
    else if (v[0] == 10) cal.start[k] = constrain(d, LEAST_DEG[k], MOST_DEG[k]);
    else if (k < 3) { cal.off[k] = constrain(d, -360, 360); cal.dir[k] = v[k + 4] < 0 ? -1 : 1; }
    if (cal.low[k] > cal.high[k]) {            // a wrong pair must not lock the joint
      if (v[0] == 8) cal.high[k] = MOST_DEG[k]; else cal.low[k] = LEAST_DEG[k];
    }
  }
  EEPROM.put(CAL_AT, cal);
}
void sayCal() {                                // "CAL 0 15 10 20 180 165 170 100 90 100 80 30 90 0 90 1 1 1"
  out.print(F("CAL"));
  const byte *b = cal.low;                     // low, high and start follow each other
  for (byte k = 0; k < 12; k++) { out.print(' '); out.print(b[k]); }
  for (byte k = 0; k < 3; k++) { out.print(' '); out.print(cal.off[k]); }
  for (byte k = 0; k < 3; k++) { out.print(' '); out.print((int)cal.dir[k]); }
  out.println();
}
void settingLine(const char *l) {              // J, I, U and O; each answers, so the page can send the next
  int v[7];
  byte n = numbers(l, v, 7);
  char c = toupper(l[0]);
  if (c == 'J' && n && v[0] == 12) { sayCal(); return; }
  if (!n || stage != OFF) { out.println(F("BUSY")); return; }
  if (c == 'J' && v[0] >= 0 && v[0] < 7 && n >= 4) {
    for (byte k = 0; k < 3; k++) set.pose[v[0]][k] = constrain(v[k + 1], cal.low[k], cal.high[k]);
  } else if (c == 'J' && v[0] == 7 && n >= 3) {
    set.gripOpen = constrain(v[1], cal.low[3], cal.high[3]); set.gripClosed = constrain(v[2], cal.low[3], cal.high[3]);
  } else if (c == 'J' && v[0] >= 8 && v[0] <= 11 && n >= (v[0] == 11 ? 7 : 5)) {
    calLine(v);
  } else if (c == 'I' && v[0] == 0 && n >= 4) {
    set.steps = constrain(v[1], 0, MOST_STEPS); set.repeat = v[2] == 1; set.speed = constrain(v[3], 5, 200);
  } else if (c == 'I' && v[0] > 0 && v[0] <= MOST_STEPS && n >= 6) {
    Step q;
    for (byte k = 0; k < 4; k++) q.deg[k] = constrain(v[k + 1], cal.low[k], cal.high[k]);
    q.wait = constrain(v[5], 0, 250);
    EEPROM.put(STEPS_AT + (v[0] - 1) * (int)sizeof(Step), q);
  } else if (c == 'U') {
    recStop();
    if (pidOn) pidSwitch(false);
    set.wires = v[0] == 1;
    sendPos = false;
    pinMode(TCS_S0_OLD, INPUT);
    for (byte k = 0; k < 3; k++) trim[k] = 0;
  } else if (c == 'O') set.atStart = constrain(v[0], 0, 2);
  else { out.println(F("BUSY")); return; }
  save();
  out.print(F("OK ")); out.print(c); out.println(v[0]);
}
void handle(char *l) {
  lastHeard = millis();
  char c = toupper(l[0]);
  bool on = l[1] == '1';
  if (strchr("ABSEGNXD", c)) recStop();        // any move or stop ends a test
  if (!set.wires && strchr("FTZPY", c)) {      // without position wires there is nothing to read
    if (on || c == 'T' || c == 'Y' || l[1] > '1') out.println(F("NOWIRES"));
    return;
  }
  switch (c) {
    case 'A': if (on) startSort(true); else stopSort(); break;
    case 'D': if (on) startPlay(); else stopSort(); break;
    case 'M': if (stage == OFF && !frozen) setBelt(on); break;
    case 'W': cfg.travel = constrain(atoi(l + 1), 0, 20000); EEPROM.put(0, cfg);
              out.print(F("TRAVEL ")); out.println(cfg.travel); break;
    case 'C': if (stage == OFF) { const char *k = strchr(COLOR_CH, toupper(l[1])); if (l[1] && k && k - COLOR_CH < 4) learn(k - COLOR_CH); } break;
    case 'K': if (stage == OFF) sayColor(); break;
    case 'J': case 'I': case 'U': case 'O': settingLine(l); break;
    case 'L': { int v[2] = {0, 240}; numbers(l, v, 2);
              topSpeed = constrain(v[0], 0, 300); accel = constrain(v[1], 10, 3000);
              for (byte i = 0; i < 4; i++) { at[i] = current[i]; vel[i] = 0; } } break;
    case 'N': if (stage == OFF && !frozen) { easing = false; for (byte i = 0; i < 4; i++) target[i] = cal.start[i]; } break;
    case 'X': sayPose(); break;                // readFrom has stopped the arm already
    case 'R': frozen = false; break;
    case 'F': sendPos = on; break;
    case 'T': recStart(l); break;
    case 'Q': fixLine(l); break;
    case 'Z': fixOn(on); break;
    case 'V': pidLine(l); break;
    case 'P': recStop();
              if (l[1] == '2') tuneStart(l);
              else if (l[1] == '3') learnStart(l);
              else if (l[1] == '4') learnForget();
              else if (!frozen || !on) pidSwitch(on);
              break;
    case 'Y': recPid(l); break;
    case 'H': break;
    case '?': saySettings(); sayPose(); break;
    default:  if (stage == OFF && !frozen) moveLine(l);
  }
}
// one whole line: is it complete, and has it been here before?
void take(Port &p) {
  char *l = p.buf, *mark = 0;
  bool ok = p.len < 40;
  unsigned int crc = 0;
  lastHeard = millis();                        // even a damaged line shows that the page is there
  if (ok) {
    l[p.len] = 0;
    mark = l + p.len - 1;                      // back over the number to its mark
    while (mark > l && isdigit(*mark)) mark--;
    if (!strchr("*#$%&=", *mark)) mark = 0;
    if (mark) {
      for (char *c = l; c <= mark; c++) crc = _crc_xmodem_update(crc, *c);
      ok = mark[1] && strtol(mark + 1, 0, 10) == (long)crc;
    } else ok = !p.strict || !strcmp(l, "?");
  } else l[39] = 0;
  if (!ok) {                                   // BAD X: Stop was in it, so the pages show that the arm has stopped
    out.println(strpbrk(l, "Xx") ? F("BAD X") : F("BAD"));
    return;
  }
  if (mark) {
    bool again = p.strict && crc == p.last;
    p.strict = true;
    if (*mark != '*') {
      out.print(F("GOT ")); out.println(crc);
      if (again) return;                       // done already, only the answer got lost
      p.last = crc;
    }
    *mark = 0;
  } else { p.strict = false; p.last = 0; }
  if (*l) handle(l);
}
void readFrom(Stream &in, Port &p) {
  while (in.available()) {
    char c = in.read();
    if (&p == &ble) lastBt = millis();
    if ((c == 'X' || c == 'x') && !frozen) { recStop(); frozen = true; stopSort(); }   // Stop never waits for the rest
    if (c == '\n' || c == '\r') { if (p.len) take(p); p.len = 0; }
    else if (p.len < 39) p.buf[p.len++] = c;
    else { p.len = 40; if (c == 'X' || c == 'x') p.buf[0] = c; }
  }
}

/* ---------- main ---------- */
// one joint, 15 ms further with the speed limit of the L line: speed up, cruise, slow down
void smooth(byte i) {
  const float dt = STEP_MS / 1000.0;
  float d = target[i] - at[i];
  if (fabs(d) < 0.05 && fabs(vel[i]) < 4) { at[i] = target[i]; vel[i] = 0; return; }
  float v = min(topSpeed, sqrt(2 * accel * fabs(d))), dv = accel * dt;
  vel[i] += constrain((d > 0 ? v : -v) - vel[i], -dv, dv);
  at[i] += vel[i] * dt;
  if ((target[i] - at[i]) * d < 0) { at[i] = target[i]; vel[i] = 0; }
}
void setup() {
  Serial.begin(115200);
  bt.begin(9600);
  pinMode(BELT_1, OUTPUT); pinMode(BELT_2, OUTPUT);
  pinMode(TCS_S0, OUTPUT); pinMode(TCS_S1, OUTPUT); pinMode(TCS_S2, OUTPUT); pinMode(TCS_S3, OUTPUT);
  pinMode(TCS_OUT, INPUT);
  digitalWrite(TCS_S0, HIGH); digitalWrite(TCS_S1, LOW);
  EEPROM.get(0, cfg);
  if (cfg.magic != MAGIC) cfg = DEFAULTS;
  EEPROM.get(SET_AT, set);
  if (set.magic != SET_MAGIC) set = SET_DEFAULTS;
  EEPROM.get(CAL_AT, cal);
  if (cal.magic != CAL_MAGIC) cal = CAL_DEFAULTS;
  for (byte i = 0; i < 4; i++) {
    target[i] = current[i] = at[i] = cal.start[i];
    servo[i].attach(PINS[i]);
    drive(i);
  }
  EEPROM.get(FIX_AT, fix);
  if (fix.magic != FIX_MAGIC) { memset(&fix, 0, sizeof fix); fix.magic = FIX_MAGIC; }
  out.println(F("READY"));
  saySettings();
  if (set.atStart) {
    delay(1500);
    if (set.atStart == 1) startSort(false); else startPlay();
  }
}

void loop() {
  readFrom(Serial, usb);
  readFrom(bt, ble);
  pumpBt();
  sortStep();
  if (set.wires) {
    recStep();
    if (!recStage) fixStep(millis());          // a test records the servo as it is
    pidStep(millis());
  }

  unsigned long now = millis();
  if (now - lastStep >= STEP_MS) {
    lastStep = now;
    float t = easing ? min(1.0, (now - moveT) / (float)moveMs) : 0;
    for (byte i = 0; i < 4; i++) {
      if (topSpeed > 0 && !easing) smooth(i);
      int v = easing ? from[i] + (int)lround((target[i] - from[i]) * t * t * (3 - 2 * t))
            : topSpeed > 0 ? (int)lround(at[i])
                     : current[i] + constrain(target[i] - current[i], -STEP_DEG, STEP_DEG);
      if (v != current[i] && i < 3) movedT[i] = now;
      if (easing) { at[i] = v; vel[i] = 0; }
      current[i] = v;
      if (recStage == 3 && i < 3) {            // what was learned, and the part of a degree that v leaves out
        float d = learnedAt(i, (long)(now - recT)) - v +
                  (easing ? from[i] + (target[i] - from[i]) * t * t * (3 - 2 * t) : v);
        trim[i] += recGo ? d - trim[i] : constrain(d - trim[i], -0.3, 0.3);
      }
      drive(i);
    }
    if (easing && t >= 1) easing = false;
  }
  if (stage != OFF && now - lastPose >= 150) { lastPose = now; sayPose(); }
  if (!set.wires) return;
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
  if (fix.on && !pidOn && !recStage && now - lastTrim >= 200) {   // what it adds right now, in tenths of a degree
    lastTrim = now;
    out.print('Z');
    for (byte i = 0; i < 3; i++) { out.print(' '); out.print((int)lround(trim[i] * 10)); }
    out.println();
  }
}
