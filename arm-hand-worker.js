// Looks for the hand beside the page, not in it, so the picture (and your head in VR) keeps moving while it thinks.
// Used by HandEye in arm-hand.js. It starts on the processor; when that needs more than `slow` ms for a picture, it tries
// the graphics chip and keeps the faster one.
let lm = null;
const middle = a => a.sort((x, y) => x - y)[a.length >> 1];
function pace(eye) {                                           // ms for one picture; an empty one costs about as much as a hand
  const c = new OffscreenCanvas(640, 480), T = []; c.getContext('2d').fillRect(0, 0, 640, 480);
  for (let i = 0; i < 9; i++) { const t = performance.now(); eye.detectForVideo(c, i + 1); if (i > 2) T.push(performance.now() - t); }
  return middle(T);
}
onmessage = async ({data: d}) => {
  if (d.load) {
    try {
      let make; const from = async (load, wasm, model) => {
        const V = await import(load + '/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(load + wasm);
        make = delegate => V.HandLandmarker.createFromOptions(fs, {...d.options, baseOptions: {modelAssetPath: model, delegate}});
        lm = await make('CPU');
      };
      try { await from(d.load, '', d.options.baseOptions.modelAssetPath); } catch (e) { if (!d.spare) throw e; await from(d.spare.load, d.spare.wasm, d.spare.model); }   // no internet: the copy inside the Android app
      let on = 'CPU'; const ms = pace(lm);
      if (ms > d.slow) try {
        const g = await make('GPU'); if (pace(g) < ms * .8) { lm.close(); lm = g; on = 'GPU'; } else g.close();
      } catch {}
      postMessage({ready: on});
    } catch (e) { postMessage({fail: String(e)}); }
    return;
  }
  if (d.hands) { try { await lm.setOptions({numHands: d.hands}); } catch {} return; }
  const t = performance.now(); let r = null; try { r = lm.detectForVideo(d.frame, d.t); } catch {}
  d.frame.close(); postMessage({L: r?.landmarks || [], W: r?.worldLandmarks || [], bad: !r, ms: performance.now() - t});
};
