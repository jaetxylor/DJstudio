// This silent tap copies post-fader PCM. Encoding and networking stay off the audio thread.
class PhaseTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.size = Math.round(sampleRate * 0.4);
    this.offset = 0;
    this.packet = new Float32Array(this.size * 2);
    this.alive = true;
    this.port.onmessage = () => { this.alive = false; };
  }

  process(inputs, outputs) {
    if (!this.alive) return false;
    const left = inputs[0][0], right = inputs[0][1] || left;
    let from = 0;
    const count = outputs[0][0].length;
    while (from < count) {
      const n = Math.min(count - from, this.size - this.offset);
      if (left) {
        for (let i = 0; i < n; i++) {
          this.packet[this.offset + i] = left[from + i];
          this.packet[this.size + this.offset + i] = right[from + i];
        }
      }
      this.offset += n;
      from += n;
      if (this.offset === this.size) {
        this.port.postMessage(this.packet, [this.packet.buffer]);
        this.packet = new Float32Array(this.size * 2);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('phase-live-tap', PhaseTap);
