// Looks for the hand beside the page, not in it, so the picture (and your head in VR) keeps moving while it thinks.
let lm = null;
onmessage = async ({data: d}) => {
  if (d.load) {
    try {
      const V = await import(d.load + '/vision_bundle.mjs'), fs = await V.FilesetResolver.forVisionTasks(d.load + '/wasm');
      lm = await V.HandLandmarker.createFromOptions(fs, d.options); postMessage({ready: true});
    } catch (e) { postMessage({fail: String(e)}); }
    return;
  }
  let r = null; try { r = lm.detectForVideo(d.frame, d.t); } catch {}
  d.frame.close(); postMessage({L: r?.landmarks?.[0] || null, W: r?.worldLandmarks?.[0] || null, bad: !r});
};
