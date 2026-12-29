import { useState } from 'react';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { useApp } from '../../services.tsx';
import { go } from '../../router.ts';
import { newKit } from './kits.ts';
import { cleanPicture } from '../common/photo.ts';
import { publicFile } from '../common/public-file.ts';
import { useTask } from '../common/use-task.ts';
import { readBrand } from './site.ts';
export { readBrand } from './site.ts';

export function Website() {
  const { store } = useApp(), task = useTask();
  const [open,set] = useState(false), [address,write] = useState(''), [approved,approve] = useState(false);
  const [data,show] = useState<ReturnType<typeof readBrand>>(), [media,choose] = useState<string[]>([]);
  const [missed, count] = useState(0);
  function clear() { task.cancel(); show(undefined); choose([]); count(0); }
  const read = (file?:File) => task.run(async ({signal}) => {
    if (!file && !approved) throw Error('Confirm you can use this website first.');
    show(undefined); choose([]); count(0);
    const blob = file ?? await publicFile(address,2,signal);
    if (blob.size > 2 * 1024 ** 2) throw Error('Choose an HTML or CSS file up to 2 MB.');
    const raw = await blob.text();
    const isCss = blob.type === 'text/css' || file?.name.toLowerCase().endsWith('.css');
    const html = isCss ? '' : raw;
    const styles = isCss ? [raw] : [];
    const first = readBrand(html,file ? undefined : address,styles);
    let skipped = 0;
    for (const path of first.styles) {
      signal.throwIfAborted();
      try { styles.push(await (await publicFile(path,1,signal)).text()); }
      catch { skipped++; }
    }
    signal.throwIfAborted();
    const result = file || !first.styles.length ? first : readBrand(html,address,styles);
    if (!result.colors.length) throw Error('No colors found. Open a saved CSS file with hex or RGB colors.');
    count(skipped); show(result);
  });
  const save = () => task.run(async ({signal}) => {
    if (!data) return;
    const kit = newKit(data.name, data.colors);
    const font = data.fonts.find(s =>
      ['Arial','Georgia','Verdana','Courier New','Times New Roman','Trebuchet MS','Helvetica','system-ui'].includes(s));
    if (font) kit.fonts = { Body:{id:crypto.randomUUID(),name:font} };
    const added:string[] = [];
    try {
      for (const path of media) {
        const blob = await publicFile(path, path === data.picture ? 8 : 25, signal);
        const video = path !== data.picture && ['video/mp4','video/webm'].includes(blob.type);
        const file = video ? blob : await cleanPicture(blob);
        signal.throwIfAborted();
        const item = await store.addAsset({kind:video?'video':'image',name:data.name + (path === data.picture ? ' logo' : ' asset ' + (added.length + 1)),blob:file});
        added.push(item.id);
        if (path === data.picture) kit.logoAssetId = item.id;
        else (kit.assetIds ??= []).push(item.id);
      }
      signal.throwIfAborted();
      await store.brandKits.put(kit);
    } catch(error) {
      await Promise.allSettled(added.map(id=>store.assets.remove(id)));
      throw error;
    }
    go('brand/' + kit.id);
  });
  return <>
    <Button onClick={()=>set(true)}>Read it from a website</Button>
    <Modal title="Read a website" open={open} onClose={()=>{ clear(); approve(false); set(false); }}>
      <div className="pg-stack">
        <p>Bring in your website’s colors, font suggestions and selected media. You can also open a saved HTML or CSS file.</p>
        <input className="input" type="url" aria-label="Website address" placeholder="https://example.org"
          value={address} disabled={task.busy} onChange={e=>{ clear(); approve(false); write(e.target.value); }}/>
        <label><input type="checkbox" checked={approved} disabled={task.busy}
          onChange={e=>{clear();approve(e.target.checked);}}/> I can read this page and up to four stylesheets from the same site.</label>
        <Button disabled={!address || !approved || task.busy} onClick={()=>void read()}>Read colors and fonts</Button>
        <label>Local file <input type="file" accept=".css,.html,.htm" disabled={task.busy}
          onChange={e=>{const file=e.target.files?.[0]; if(file)void read(file); e.target.value='';}}/></label>
        {data && <>
          <h3>{data.name}</h3>
          {missed > 0 && <p role="status">{missed} linked stylesheets could not be read. You can import their files instead.</p>}
          <div className="pg-row">{data.colors.map((c,i)=><input key={i} aria-label={'Color '+(i+1)}
            type="color" value={c} disabled={task.busy} onChange={e=>show({...data,colors:data.colors.with(i,e.target.value)})}/>)}</div>
          {!!data.fonts.length && <p>Suggested fonts · {data.fonts.join(', ')}. Add custom font files in the kit.</p>}
          {[data.picture,...data.images].filter(Boolean).map(path=><label key={path} style={{overflowWrap:'anywhere'}}>
            <input type="checkbox" checked={media.includes(path)} disabled={task.busy}
              onChange={e=>choose(e.target.checked ? [...media,path] : media.filter(x=>x!==path))}/>
            {' '}Import this {path===data.picture?'logo':'file'} I have permission to use · {path}
          </label>)}
          <Button variant="primary" disabled={task.busy} onClick={()=>void save()}>Create brand system</Button>
        </>}
        {task.busy && <Button onClick={task.cancel}>Stop import</Button>}
        {task.error && <Notice tone="danger">{task.error}</Notice>}
      </div>
    </Modal>
  </>;
}
