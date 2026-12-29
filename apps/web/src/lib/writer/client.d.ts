export interface LocalWriting {
  prompt:string;
  system?:string;
  maxTokens?:number;
  localFiles?:boolean;
  signal?:AbortSignal;
  onProgress?:(percent:number,label:string)=>void;
}
export function writeLocal(request:LocalWriting):Promise<string>;
