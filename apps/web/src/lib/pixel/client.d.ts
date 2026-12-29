export function makeSprite(options: {
  prompt: string;
  seed?: number;
  reference?: { rgba: Uint8ClampedArray; strength: number; region: {x:number;y:number;w:number;h:number} };
  signal?: AbortSignal;
  onProgress?: (percent: number, label: string) => void;
}): Promise<Blob>;
