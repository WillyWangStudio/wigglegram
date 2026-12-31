// gif.worker.js - runs encodePixels off the main thread: new Worker('gif.worker.js', { type: 'module' })
import { encodePixels } from './gif.js';
const running = new Map();
onmessage = async ({ data: { id, job, abort } }) => {
  if (abort) { running.get(id)?.abort(); return; }
  const c = new AbortController(); running.set(id, c);
  try { const gif = await encodePixels(job, progress => postMessage({ id, progress }), c.signal); postMessage({ id, gif }, [gif.buffer]); }
  catch (e) { if (!c.signal.aborted) postMessage({ id, error: String(e?.message ?? e) }); }
  finally { running.delete(id); }
};
postMessage({ id: 0 }); // the scripts are there
