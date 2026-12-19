// Hidden helper: pause music when no face is in front of the camera.
(async function () {
  const st = await needle.getState();
  let S = st.settings.faceUnlock;
  needle.onSettings((s) => { S = s.faceUnlock; });
  if (!('FaceDetector' in window)) return console.warn('FaceDetector unavailable');
  const v = document.getElementById('v');
  try { v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240, frameRate: 5 } }); }
  catch (e) { return console.warn('camera unavailable', e); }
  const fd = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
  let lastSeen = Date.now(), away = false;
  setInterval(async () => {
    if (v.readyState < 2) return;
    let seen = false;
    try { seen = (await fd.detect(v)).length > 0; } catch {}
    const graceMs = 3000 + (100 - S.sensitivity) * 170; // 3s (sensitive) … 20s (relaxed)
    if (seen) lastSeen = Date.now();
    const nowAway = Date.now() - lastSeen > graceMs;
    if (nowAway !== away) { away = nowAway; needle.sendFace({ away }); }
  }, 700);
})();
