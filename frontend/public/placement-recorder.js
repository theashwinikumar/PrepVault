class PlacementRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(2048);
    this.used = 0;
    this.active = true;
    this.port.onmessage = ({data}) => {
      if (data === "pause") this.active = false;
      if (data === "resume") this.active = true;
      if (data === "stop") {
        this.active = false;
        if (this.used) this.port.postMessage(this.buffer.slice(0, this.used));
        this.port.postMessage("stopped");
      }
    };
  }
  process(inputs) {
    if (this.active && inputs[0]?.[0]) {
      for (const sample of inputs[0][0]) {
        this.buffer[this.used++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
        if (this.used === this.buffer.length) {
          this.port.postMessage(this.buffer, [this.buffer.buffer]);
          this.buffer = new Int16Array(2048);
          this.used = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("placement-recorder", PlacementRecorder);
