// One mono render quantum at a time, at the context's requested 16 kHz.
// No signal is written to the output. A microphone must never monitor itself.
class DraftMicrophone extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel?.length) {
      const samples = channel.slice();
      this.port.postMessage(samples, [samples.buffer]);
    }
    return true;
  }
}
registerProcessor("draft-microphone", DraftMicrophone);
