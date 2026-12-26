// Passes microphone samples to the page.
registerProcessor('recorder', class extends AudioWorkletProcessor { process(inputs) { const c = inputs[0][0]; if (c) this.port.postMessage(c.slice()); return true; } });
