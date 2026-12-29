export function dataUrl(file: Blob, signal?: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    signal?.throwIfAborted();
    const r = new FileReader();
    const cancel = () => r.abort();
    r.onabort = () => reject(signal?.reason);
    r.onloadend = () => signal?.removeEventListener('abort', cancel);
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(Error('Could not read file.'));
    r.readAsDataURL(file);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}
export function page(title: string, body: string, data: unknown, script: string) {
  // Static markup, with user-provided strings confined to a JSON payload and textContent.
  return new Blob(
    [
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
 <style>*{box-sizing:border-box}body{background:#101015;color:white;font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100dvh}main{position:relative;width:min(100%,1100px)}button,a,input{font:inherit;color:#141418;background:#fff;border:none;border-radius:24px;padding:10px 18px;cursor:pointer;display:inline-block;margin:5px;max-width:100%;overflow-wrap:anywhere;text-decoration:none}button:hover,a:hover{background:#80dbfa}video{width:100%;max-height:85dvh;background:black}section{position:absolute;inset:auto 0 0;padding:5%;background:linear-gradient(transparent,#000c)}section.side{inset:0 auto 0 0;width:min(450px,100%);background:#000b;overflow:auto}h2,p{overflow-wrap:anywhere}</style>
 <main>${body}</main><script>const data=${JSON.stringify(data).replaceAll('<', '\\u003c')};const get=id=>document.getElementById(id);${script}</script></html>`,
    ],
    { type: 'text/html' },
  );
}
export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
