// Keep the session in this dialog only. Never attach workspace credentials to any other origin.
export function client(code: string,port=5278) {
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a local port between 1024 and 65535.');
  if(!/^[\w-]{43}$/.test(code))throw Error('Paste only the private code printed when you started the local service.');
  const address = 'http://127.0.0.1:'+port+'/v1/';
  const call = async (path: string, method = 'GET', data?: unknown, signal?: AbortSignal, key?: string) => {
    const blob = data instanceof Blob;
    const result = await fetch(address + path, {
      method, signal:signal?AbortSignal.any([signal,AbortSignal.timeout(90000)]):AbortSignal.timeout(90000),
      redirect:'error', credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer',
      keepalive:method==='DELETE',
      headers:{
        Authorization:'Bearer '+code,
        ...(data !== undefined && { 'Content-Type':blob ? data.type : 'application/json' }),
        ...(key && { 'Idempotency-Key':key }),
      },
      body:blob ? data : JSON.stringify(data),
    }).catch(() => {
      signal?.throwIfAborted();
      throw Error('Start the local service using the command below and allow local network access.');
    });
    if (!result.ok) {
      const detail = await result.json().catch(() => ({}));
      throw Error(detail.error?.message || 'The local service rejected this request. Pair again.');
    }
    return result;
  };
  return {
    address,
    async json<T>(path:string, method?:string, data?:unknown, signal?:AbortSignal, key?:string): Promise<T> {
      const result=await call(path,method,data,signal,key);
      return result.status===204 ? undefined as T : result.json();
    },
    async file(path:string,signal?:AbortSignal) { return (await call(path,'GET',undefined,signal)).blob(); },
  };
}
export type Client = ReturnType<typeof client>;
export type Job = {id:string;kind:string;status:'queued'|'running'|'failed'|'cancelled'|'done';progress:number;error?:string};
export type Page<T> = {items:T[];offset:number;limit:number;total:number};
