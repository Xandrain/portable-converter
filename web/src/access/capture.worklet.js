// Live captions: hands the microphone's sound to the page in blocks of about 100 ms.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(Math.round(sampleRate / 10));
    this.at = 0;
  }
  process(inputs) {
    const channels = inputs[0];
    if (channels && channels.length) {
      const n = channels[0].length;
      for (let i = 0; i < n; i++) {
        let v = 0;
        for (const c of channels) v += c[i];
        this.block[this.at++] = v / channels.length;
        if (this.at === this.block.length) {
          this.port.postMessage(this.block);
          this.block = new Float32Array(this.block.length);
          this.at = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
