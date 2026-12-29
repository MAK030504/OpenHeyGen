declare module 'signalsmith-stretch' {
  interface Stretch extends AudioWorkletNode {
    addBuffers(channels: Float32Array[]): Promise<number>;
    schedule(settings: {
      input: number; output: number; active: boolean; rate: number; semitones: number;
      formantCompensation: boolean;
    }): Promise<void>;
  }
  const create: {
    (context: BaseAudioContext, options: AudioWorkletNodeOptions): Promise<Stretch>;
    moduleUrl?: string;
  };
  export default create;
}
