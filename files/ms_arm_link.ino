/*
  MS ARM Studio · receiver for the real arm (MS arm, Arduino Uno)

  Reads one line per move, from USB or from an HM-10 Bluetooth module:
      B90 S100 E70 W10 G118
  B = base, S = shoulder, E = elbow, W = wrist, G = gripper, in servo degrees (0 to 180).
  The studio page sends these lines when "Send moves to the arm" is on.

  Wiring (change the pin numbers below if yours differ):
    Base servo      -> D3
    Shoulder servo  -> D5
    Elbow servo     -> D6
    Wrist servo     -> D12
    Gripper servo   -> D9
    HM-10 TX        -> D10   (Arduino receives here)
    HM-10 RX        -> D11   (through a 1k/2k divider: the HM-10 wants 3.3 V on RX)
    Servo power: the 5 V 10 A supply, NOT the Arduino's 5 V pin. Join the grounds.

  USB: 115200 baud. Bluetooth: HM-10 default is 9600 baud.
  Before the first run, check each servo's direction and range in the studio's
  Connect tab (Servo calibration), with the arm's power off first.
*/

#include <Servo.h>
#include <SoftwareSerial.h>

const byte PIN_BASE = 3, PIN_SHOULDER = 5, PIN_ELBOW = 6, PIN_WRIST = 12, PIN_GRIP = 9;
const byte BT_RX = 10, BT_TX = 11;

// safe range for each servo, so a bad line can't push the arm into itself
const int MIN_DEG[5] = {0, 10, 30, 0, 80};
const int MAX_DEG[5] = {180, 135, 150, 120, 120};
const int START_DEG[5] = {90, 100, 70, 10, 118};   // matches the studio's Home pose

const int STEP_DEG = 3;          // most degrees a servo moves every 15 ms (smooths jumps)
const unsigned long STEP_MS = 15;
const unsigned long TIMEOUT_MS = 0;   // set e.g. 2000 to hold still if no line arrives for 2 s

Servo servo[5];
const byte PINS[5] = {PIN_BASE, PIN_SHOULDER, PIN_ELBOW, PIN_WRIST, PIN_GRIP};
int target[5], current[5];
SoftwareSerial bt(BT_RX, BT_TX);
char usbBuf[48], btBuf[48];
byte usbLen = 0, btLen = 0;
unsigned long lastStep = 0, lastLine = 0;

void setup() {
  Serial.begin(115200);
  bt.begin(9600);
  for (byte i = 0; i < 5; i++) {
    target[i] = current[i] = START_DEG[i];
    servo[i].attach(PINS[i], 500, 2500);   // 500 to 2500 us is 0 to 180 degrees
    servo[i].write(current[i]);
  }
  Serial.println(F("MS ARM ready"));
  bt.println(F("MS ARM ready"));
}

// "B90 S100 E70 W10 G118" -> targets. Letters can come in any order; missing ones stay as they are.
void parseLine(char *line, Stream &reply) {
  bool any = false;
  for (char *p = line; *p; p++) {
    int idx = -1;
    switch (*p) {
      case 'B': case 'b': idx = 0; break;
      case 'S': case 's': idx = 1; break;
      case 'E': case 'e': idx = 2; break;
      case 'W': case 'w': idx = 3; break;
      case 'G': case 'g': idx = 4; break;
    }
    if (idx < 0) continue;
    char *end;
    long v = strtol(p + 1, &end, 10);
    if (end == p + 1) continue;          // no number after the letter
    target[idx] = constrain((int)v, MIN_DEG[idx], MAX_DEG[idx]);
    any = true;
    p = end - 1;
  }
  if (any) {
    lastLine = millis();
  } else if (strcmp(line, "?") == 0) {   // send "?" from the console to read the positions
    reply.print(F("B")); reply.print(current[0]);
    reply.print(F(" S")); reply.print(current[1]);
    reply.print(F(" E")); reply.print(current[2]);
    reply.print(F(" W")); reply.print(current[3]);
    reply.print(F(" G")); reply.println(current[4]);
  }
}

void readFrom(Stream &in, char *buf, byte &len) {
  while (in.available()) {
    char c = in.read();
    if (c == '\n' || c == '\r') {
      if (len) { buf[len] = 0; parseLine(buf, in); len = 0; }
    } else if (len < 47) {
      buf[len++] = c;
    } else {
      len = 0;                           // line too long, drop it
    }
  }
}

void loop() {
  readFrom(Serial, usbBuf, usbLen);
  readFrom(bt, btBuf, btLen);

  if (TIMEOUT_MS && lastLine && millis() - lastLine > TIMEOUT_MS) {
    for (byte i = 0; i < 5; i++) target[i] = current[i];   // stop where it is
  }

  if (millis() - lastStep >= STEP_MS) {
    lastStep = millis();
    for (byte i = 0; i < 5; i++) {
      int d = target[i] - current[i];
      if (d) {
        current[i] += constrain(d, -STEP_DEG, STEP_DEG);
        servo[i].write(current[i]);
      }
    }
  }
}
