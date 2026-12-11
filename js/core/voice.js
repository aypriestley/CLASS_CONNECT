// Voice notes: real microphone recording when the browser allows it, otherwise a clearly
// labelled prototype recorder that captures no audio. Audio never leaves the browser.
export class Recorder {
  constructor() {
    this.real = false;
    this.paused = false;
    this.elapsed = 0;
    this.chunks = [];
    this._t = 0;
    this.error = '';
  }
  async start() {
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('unsupported');
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mr = new MediaRecorder(this.stream);
      this.mr.ondataavailable = (e) => e.data && e.data.size && this.chunks.push(e.data);
      this.mr.start(250);
      this.real = true;
    } catch (err) {
      this.real = false;
      this.error = err?.name || 'unavailable';
    }
    this._t = performance.now();
    this.timer = setInterval(() => {
      const n = performance.now();
      if (!this.paused) this.elapsed += (n - this._t) / 1000;
      this._t = n;
      this.onTick?.(this.elapsed);
    }, 200);
    return this.real;
  }
  _flush() {
    const n = performance.now();
    if (!this.paused) this.elapsed += (n - this._t) / 1000;
    this._t = n;
  }
  pause() {
    if (this.paused) return;
    this._flush();
    this.paused = true;
    if (this.mr?.state === 'recording') this.mr.pause();
  }
  resume() {
    if (!this.paused) return;
    this._t = performance.now();
    this.paused = false;
    if (this.mr?.state === 'paused') this.mr.resume();
  }
  stop() {
    return new Promise((resolve) => {
      clearInterval(this.timer);
      this._flush();
      const dur = Math.max(1, this.elapsed);
      if (this.mr && this.mr.state !== 'inactive') {
        this.mr.onstop = () => {
          const blob = new Blob(this.chunks, { type: this.mr.mimeType || 'audio/webm' });
          this._release();
          resolve({ dur, url: URL.createObjectURL(blob), real: true, blob });
        };
        this.mr.stop();
      } else {
        this._release();
        resolve({ dur, url: null, real: false });
      }
    });
  }
  cancel() {
    clearInterval(this.timer);
    try {
      if (this.mr && this.mr.state !== 'inactive') {
        this.mr.onstop = null;
        this.mr.stop();
      }
    } catch (e) { /* ignore */ }
    this._release();
  }
  _release() {
    this.stream?.getTracks().forEach((t) => t.stop());
  }
}

/* ---------- playback ---------- */
let cur = null;
/** ui.set(playing:boolean, progress:0..1) updates the DOM for that voice note. */
export function toggleVoice(id, url, dur, ui) {
  if (cur) {
    const same = cur.id === id;
    cur.stop();
    cur = null;
    if (same) return;
  }
  let audio = null;
  let timer = null;
  let failed = false;
  const start = performance.now();
  const end = () => {
    clearInterval(timer);
    if (audio) audio.pause();
    ui.set(false, 0);
  };
  if (url) {
    audio = new Audio(url);
    const fail = () => {
      if (failed) return;
      failed = true;
      cur = null;
      end();
      ui.error?.();
    };
    audio.onerror = fail;
    audio.ontimeupdate = () => ui.set(true, audio.duration ? audio.currentTime / audio.duration : 0);
    audio.onended = () => { cur = null; ui.set(false, 0); };
    audio.play().catch(fail);
    ui.set(true, 0);
  } else {
    // prototype voice note: simulated playback only, there is no audio to play
    ui.set(true, 0);
    timer = setInterval(() => {
      const p = (performance.now() - start) / 1000 / Math.max(1, dur);
      if (p >= 1) { clearInterval(timer); cur = null; ui.set(false, 0); } else ui.set(true, p);
    }, 120);
  }
  cur = { id, stop: end };
}
export const stopAllVoice = () => { if (cur) { cur.stop(); cur = null; } };
