class CallCapture extends AudioWorkletProcessor {
 constructor(){super();this.frames=new Float32Array(1024);this.offset=0}
 process(inputs){const input=inputs[0]?.[0];if(input)for(const sample of input){this.frames[this.offset++]=sample;if(this.offset===this.frames.length){this.port.postMessage(this.frames,[this.frames.buffer]);this.frames=new Float32Array(1024);this.offset=0}}return true}
}
registerProcessor('call-capture',CallCapture);
