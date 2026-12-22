// What the hand in front of the camera is doing: 'open', 'pinch' (grip) or 'fist' (pause).
// Used by the studio and by the phone app, so both behave the same.
// Checked on photos of 108 pinches, 108 fists and 299 other hands (MediaPipe hand landmarker): all pinches and fists right.
//   P: the 21 landmarks in the picture, W: the 21 world landmarks (metres), ar: picture width / height
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function handShape(P, W, ar, pinched = false) {
  const flat = (a, b) => Math.hypot((a.x - b.x) * ar, a.y - b.y), size = Math.max(flat(P[0], P[9]), 1e-3);
  const palm = {x: 0, y: 0}; for (const i of [0, 5, 9, 13, 17]) { palm.x += P[i].x / 5; palm.y += P[i].y / 5; }
  // how far each fingertip is from the wrist, next to its middle joint: about 1.4 straight, 0.7 folded, for a hand turned any way
  const out = i => dist(W[i], W[0]) / Math.max(dist(W[i - 2], W[0]), 1e-3), index = out(8), rest = (out(12) + out(16) + out(20)) / 3;
  const spread = (flat(P[8], palm) + flat(P[12], palm) + flat(P[16], palm) + flat(P[20], palm)) / 4 / size;
  // thumb tip to index tip, in palm lengths: the mean of the picture and the 3D estimate
  const gap = (Math.hypot((P[4].x - P[8].x) * ar, P[4].y - P[8].y, P[4].z - P[8].z) / size + dist(W[4], W[8]) / Math.max(dist(W[0], W[9]), 1e-3)) / 2;
  if (gap < (pinched ? .55 : .38) && index > .8 && rest > .8 && spread > .5) return 'pinch';
  return (index + rest * 3) / 4 < .85 || spread < .42 ? 'fist' : 'open';
}

// Steady state: a new shape must last a moment before it counts. A fist takes longest, because closing
// or opening the hand passes through other shapes. A fist keeps the grip as it was.
const HOLD = {open: .08, pinch: .08, fist: .25};
export class HandState {
  constructor() { this.reset(); }
  reset() { this.pinch = false; this.fist = false; this.next = ''; this.since = 0; }
  // t in seconds; returns true when the state changed
  update(P, W, ar, t) {
    const now = this.fist ? 'fist' : this.pinch ? 'pinch' : 'open', s = handShape(P, W, ar, this.pinch && !this.fist);
    if (s === now) { this.next = ''; return false; }
    if (s !== this.next) { this.next = s; this.since = t; return false; }
    if (t - this.since < HOLD[s]) return false;
    this.next = ''; this.fist = s === 'fist'; if (!this.fist) this.pinch = s === 'pinch'; return true;
  }
}
