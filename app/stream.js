// Independent stereo IMA ADPCM blocks. Each block carries both predictors and
// step indices, so the next packet is clean even after a loss or a late join.
const PERIOD = 0.4;
const STEPS = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,
  60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,
  408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,
  2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,
  7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,
  24623,27086,29794,32767];
const DELTAS = new Int32Array(89 * 16);
const NEXT = new Uint8Array(89 * 16);
for (let i = 0; i < 89; i++) {
  const step = STEPS[i];
  for (let code = 0; code < 16; code++) {
    const delta = (step >> 3) + (code & 4 ? step : 0) +
      (code & 2 ? step >> 1 : 0) + (code & 1 ? step >> 2 : 0);
    DELTAS[16*i + code] = code & 8 ? -delta : delta;
    NEXT[16*i + code] = Math.min(88, Math.max(0, i + [-1,-1,-1,-1,2,4,6,8][code & 7]));
  }
}
const clamp = x => Math.min(32767, Math.max(-32768, x));
const sample = x => clamp(Math.round(x * 32768)) | 0;

function encode(pcm, rate) {
  // Cap wire size for high-rate audio interfaces, preserving packet duration.
  if (rate > 48000) {
    const n = 19200;
    const ratio = pcm.length / (n * 2);
    const down = new Float32Array(n * 2);
    for (let channel = 0; channel < 2; channel++) {
      const base = channel * pcm.length / 2;
      for (let i = 0; i < n; i++) {
        const start = i * ratio, end = (i + 1) * ratio;
        let v = 0;
        for (let k = Math.floor(start); k < end; k++) {
          v += (pcm[base + k] || 0) * (Math.min(k+1, end) - Math.max(k, start));
        }
        down[channel*n + i] = v / ratio;
      }
    }
    pcm = down;
    rate = 48000;
  }
  const n = pcm.length / 2;
  const bytes = new Uint8Array(16 + n - 1);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x50480102); // PH, version 1, stereo
  view.setUint32(4, rate, true);
  view.setUint16(8, n, true);
  for (let ch = 0; ch < 2; ch++) {
    const base = ch*n;
    let value = sample(pcm[base]), index = 0;
    let peak = 0;
    for (let i = 1; i < 8; i++) {
      peak = Math.max(peak, Math.abs(sample(pcm[base+i]) - sample(pcm[base+i-1])));
    }
    while (index < 88 && STEPS[index] < peak) index++;
    view.setInt16(10 + ch*2, value, true);
    bytes[14 + ch] = index;
    for (let i = 1; i < n; i++) {
      const step = STEPS[index];
      let diff = sample(pcm[base + i]) - value;
      let code = diff < 0 ? 8 : 0;
      diff = Math.abs(diff);
      if (diff >= step) { code |= 4; diff -= step; }
      if (diff >= (step >> 1)) { code |= 2; diff -= step >> 1; }
      if (diff >= (step >> 2)) code |= 1;
      const pos = index * 16 + code;
      value = clamp(value + DELTAS[pos]);
      index = NEXT[pos];
      bytes[15 + i] |= code << (ch * 4);
    }
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 4096) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 4096));
  }
  return btoa(binary);
}

function decode(ctx, data) {
  if (typeof data !== 'string' || data.length > 26000 || data.length < 20) return null;
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const rate = view.getUint32(4, true), n = view.getUint16(8, true);
  if (view.getUint32(0) !== 0x50480102 || n + 15 !== bytes.length ||
      rate < 8000 || rate > 48000 || n !== Math.round(rate * PERIOD) ||
      bytes[14] > 88 || bytes[15] > 88) return null;
  const buffer = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const pcm = buffer.getChannelData(ch);
    let value = view.getInt16(10 + ch*2, true), index = bytes[14 + ch];
    pcm[0] = value / 32768;
    for (let i = 1; i < n; i++) {
      const code = (bytes[15 + i] >> (ch * 4)) & 15;
      const pos = index * 16 + code;
      value = clamp(value + DELTAS[pos]);
      index = NEXT[pos];
      pcm[i] = value / 32768;
    }
  }
  return buffer;
}

const modules = new WeakMap();

export async function beginCapture(context, masterNode, onPacket) {
  const rate = context.sampleRate;
  const size = Math.round(rate * PERIOD);
  let seq = 0, tap, closed = false;
  function send(pcm) {
    if (!closed) onPacket(++seq, encode(pcm, rate));
  }
  function connect(node) {
    tap = node;
    masterNode.connect(node);
    // A dedicated silent output keeps this tap rendering even without speakers.
    node.connect(context.destination);
  }
  function detach() {
    if (!tap) return;
    try { masterNode.disconnect(tap); } catch {}
    tap.disconnect();
    if (tap.port) {
      tap.onprocessorerror = null;
      tap.port.onmessage = null;
      tap.port.postMessage('stop');
      tap.port.close();
    } else tap.onaudioprocess = null;
    tap = null;
  }
  function fallback() {
    if (closed) return;
    detach();
    const node = context.createScriptProcessor(2048, 2, 1);
    let pcm = new Float32Array(size * 2), offset = 0;
    node.onaudioprocess = ({inputBuffer, outputBuffer}) => {
      outputBuffer.getChannelData(0).fill(0);
      const left = inputBuffer.getChannelData(0);
      const right = inputBuffer.numberOfChannels > 1 ? inputBuffer.getChannelData(1) : left;
      let from = 0;
      while (from < left.length) {
        const take = Math.min(left.length - from, size - offset);
        pcm.set(left.subarray(from, from+take), offset);
        pcm.set(right.subarray(from, from+take), size + offset);
        from += take;
        offset += take;
        if (offset === size) {
          const packet = pcm;
          pcm = new Float32Array(size * 2);
          offset = 0;
          send(packet);
        }
      }
    };
    connect(node);
  }
  if (context.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
    try {
      if (!modules.has(context)) modules.set(context, context.audioWorklet.addModule('/capture.js'));
      await modules.get(context);
      const node = new AudioWorkletNode(context, 'phase-live-tap', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
        channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers'
      });
      node.port.onmessage = event => send(event.data);
      node.onprocessorerror = fallback;
      connect(node);
    } catch {
      modules.delete(context);
      fallback();
    }
  } else fallback();
  return () => { closed = true; detach(); };
}

// Packet start is 400 ms before it leaves the DJ. Adding 560 ms to the newest
// received block leaves room for one uneven poll without replaying a backlog.
export function createListener(context, outputNode, onFrame) {
  const pending = new Map(), sources = new Set();
  let cursor = 0, edge = 0, anchored = false, last = null;
  let closed = false, timer = null, played = false;
  const running = () => context.state === 'running';

  function release(item, stop = false) {
    if (!sources.delete(item)) return;
    item.node.onended = null;
    if (stop) { try { item.node.stop(); } catch {} }
    item.node.disconnect();
    item.gain.disconnect();
    if (last === item) last = null;
  }
  function reset() {
    clearTimeout(timer);
    for (const item of sources) release(item, true);
    edge = 0;
    anchored = false;
  }
  function schedule(packet, start) {
    const node = context.createBufferSource(), gain = context.createGain();
    node.buffer = packet.buffer;
    const end = start + node.buffer.duration;
    const item = {node, gain, start, end, meta: packet.meta, notified: false};
    // Fade only across a discontinuity. For adjacent frames cancel the safety
    // fade so there is no periodic volume dip in an uninterrupted performance.
    if (last && Math.abs(last.end - start) < 0.00001 &&
        context.currentTime < last.end - 0.006) {
      last.gain.gain.cancelScheduledValues(last.end - 0.006);
    } else {
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(1, start + 0.004);
    }
    gain.gain.setValueAtTime(1, end - 0.004);
    gain.gain.linearRampToValueAtTime(0, end);
    node.connect(gain);
    gain.connect(outputNode);
    node.onended = () => release(item);
    sources.add(item);
    last = item;
    node.start(start);
    return end;
  }
  function pump() {
    clearTimeout(timer);
    if (closed || !running()) return;
    const now = context.currentTime;
    let wake = Infinity;
    if (pending.size) {
      const top = Math.max(...pending.keys());
      // Under sustained lag, jump to the newest one or two packets instead
      // of playing an old discovery window or building unbounded latency.
      if (!anchored || edge < now - 0.12 || top > cursor + 3) {
        const first = Math.max(cursor + 1, top - 1);
        for (const n of pending.keys()) if (n < first) pending.delete(n);
        cursor = first - 1;
        edge = Math.max(last?.end || 0, now + 0.56 - (top - first) * PERIOD);
        anchored = true;
      }
      while (pending.size) {
        const packet = pending.get(cursor + 1);
        if (!packet) {
          // A later HTTP POST can finish before its predecessor.
          if (edge > now + 0.055) {
            wake = edge - 0.05;
            break;
          }
          // Leave a lost packet silent. Never repeat earlier music to fill it.
          edge += PERIOD;
          cursor++;
          continue;
        }
        pending.delete(++cursor);
        edge = schedule(packet, Math.max(now + 0.015, edge));
      }
    }
    for (const item of sources) {
      if (item.end <= now) { release(item); continue; }
      if (!item.notified) {
        if (item.start <= now + 0.003) {
          item.notified = true;
          played = true;
          try { onFrame?.(item.meta); } catch (e) { console.warn('Live visual callback failed', e); }
        } else wake = Math.min(wake, item.start);
      }
    }
    if (!closed && Number.isFinite(wake)) timer = setTimeout(pump, Math.max(4, (wake - now) * 1000));
  }
  function stateChange() {
    if (running()) pump();
    else reset();
  }
  context.addEventListener('statechange', stateChange);
  return {
    push(packets) {
      if (closed || !Array.isArray(packets)) return;
      // Validate a packet before accepting its sequence number.
      for (const p of packets.slice(-8)) {
        if (!Number.isSafeInteger(p?.seq) || p.seq <= cursor || pending.has(p.seq)) continue;
        try {
          const buffer = decode(context, p.data);
          if (buffer) pending.set(p.seq, {buffer, meta: p.meta});
        } catch { /* A malformed frame is treated like packet loss. */ }
      }
      while (pending.size > 5) pending.delete(Math.min(...pending.keys()));
      pump();
    },
    close() {
      if (closed) return;
      closed = true;
      context.removeEventListener('statechange', stateChange);
      pending.clear();
      reset();
    },
    get status() {
      if (closed) return 'stalled';
      if (!running()) return 'buffering';
      const now = context.currentTime;
      for (const item of sources) if (item.start <= now && item.end > now) return 'live';
      return played ? 'stalled' : 'buffering';
    }
  };
}
