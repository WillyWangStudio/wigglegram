// live-camera.js - opens the rear camera the way a parallax sweep needs it on an iPhone.
//
//   const cam = await openRear({ width: 1920, height: 1440, fps: 30, known });   // throws what getUserMedia throws. known: cam.id of the time before
//   video.srcObject = cam.stream; cam.lens; cam.fps;                         // 'wide' = one fixed lens, 'auto' = iOS may switch lenses
//   await cam.lockWhiteBalance(true);                                        // right before the sweep, false afterwards; returns true if it worked
//   cam.stop();
//
// facingMode:'environment' gives Safari's virtual "triple" or "dual wide" camera, and iOS may change lens (macro) in the middle of a sweep.
// The plain 1x lens has to be picked by hand after permission; a page can do nothing else about it (no focus, exposure, macro or stabiliser control).
const capsOf = d => { try { return d.getCapabilities?.() ?? {}; } catch { return {}; } };

/**
 * devices: [{ deviceId, label, caps }] in browser order. Returns the plain 1x rear lens, or null when unsure.
 * WebKit lists rear cameras as triple, dual wide, ultra wide, dual, wide, tele (what the phone has of them); the first two have zoom.min 0.5, the others 1.
 */
export function pickPlainWide(devices) {
  const rear = devices.filter(d => d.caps.facingMode?.includes('environment')), fixed = rear.filter(d => !(d.caps.zoom?.min < 1));
  if (!fixed.length || !rear.every(d => d.caps.zoom)) return null;                 // not iPhone Safari, or before permission
  const byOrder = fixed[[0, 0, 1, 1, 2][fixed.length] ?? -1];
  // Second opinion that does not depend on the language: every other lens has a longer name ("Back Camera" / "Back Ultra Wide Camera").
  const byName = [...fixed].sort((a, b) => a.label.length - b.label.length)[0];
  const macro = d => d?.caps.focusDistance?.min > 0 && d.caps.focusDistance.min < 0.06;   // only the ultra wide lens focuses this close
  if (byOrder === byName) return byOrder;
  return byName?.label && !macro(byName) ? byName : byOrder && !macro(byOrder) ? byOrder : null;
}

export async function openRear({ width = 1920, height = 1440, fps = 30, known = null, md = navigator.mediaDevices } = {}) {
  if (!md?.getUserMedia) throw Object.assign(new Error('No camera access here'), { code: 'no-camera' });
  // landscape numbers also when the phone is upright: WebKit compares them with the sensor formats and turns the picture afterwards
  const want = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps } };
  const open = video => md.getUserMedia({ audio: false, video: { ...want, ...video } });
  let stream = null, lens = 'auto', base = { ...want, facingMode: { ideal: 'environment' } };
  if (known) try { // the lens that was found the last time: every further opening costs an iPhone about 0.4 s
    stream = await open({ deviceId: { exact: known } }); lens = 'wide'; base = { ...want, deviceId: { exact: known } };
  } catch (e) { if (e?.name === 'NotAllowedError') throw e; /* the browser has given it another id meanwhile */ }
  stream ||= await open({ facingMode: { ideal: 'environment' } });
  if (lens !== 'wide') try {
    const list = (await md.enumerateDevices()).filter(d => d.kind === 'videoinput').map(d => ({ deviceId: d.deviceId, label: d.label, caps: capsOf(d) }));
    const wide = pickPlainWide(list), now = stream.getVideoTracks()[0].getSettings().deviceId;
    if (wide && wide.deviceId !== now) {
      stream.getTracks().forEach(t => t.stop());
      try { stream = await open({ deviceId: { exact: wide.deviceId } }); lens = 'wide'; base = { ...want, deviceId: { exact: wide.deviceId } }; }
      catch { stream = await open({ facingMode: { ideal: 'environment' } }); }
    } else if (wide) lens = 'wide';
  } catch (e) { if (stream.getVideoTracks()[0]?.readyState !== 'live') throw e; }
  const track = stream.getVideoTracks()[0];
  // 60 fps limits the exposure to 1/60 s (less motion blur). But if the lens has no such format, WebKit crops a 4K stream or drops to a low rate: go back to 30.
  const s = track.getSettings();
  if (fps > 30 && (s.frameRate < fps - 1 || Math.max(s.width, s.height) > width * 1.1)) {
    base = { ...base, frameRate: { ideal: 30 } }; await track.applyConstraints(base).catch(() => {});
  }
  return {
    stream, track, lens, id: lens === 'wide' ? track.getSettings().deviceId || null : null, get fps() { return track.getSettings().frameRate; },
    async lockWhiteBalance(on) {
      const mode = on ? 'manual' : 'continuous';
      if (!track.getCapabilities?.().whiteBalanceMode?.includes(mode)) return false;
      try { await track.applyConstraints({ ...base, whiteBalanceMode: { ideal: mode } }); return track.getSettings().whiteBalanceMode === mode; } catch { return false; }
    },
    stop: () => stream.getTracks().forEach(t => t.stop()),
  };
}
