import type { Project, Scene } from '@openheygen/contracts';
import { Button, Modal, Notice } from '@openheygen/ui-theme';
import { Cloud, Download, ExternalLink, Upload } from 'lucide-react';
import { useState } from 'react';
import { videoLayer } from '../../editor/video-layer.ts';
import { images, videos, useFile } from '../../modules/common/files.tsx';
import { useApp } from '../../services.tsx';
import { cleanPicture } from './photo.ts';
import { draftProject, openNew } from './projects.ts';
import { useTask } from './use-task.ts';

interface IntoScene {
  project: Project;
  apply: (change: (scene: Scene) => Scene) => void;
}

/** A file handoff. No prompts, credentials or project data go to the notebook. */
export function Colab({ into }: { into?: IntoScene }) {
  const [open, show] = useState(false);
  return <>
    <Button onClick={() => show(true)}><Cloud size={16} />Use Google Colab</Button>
    {open && <ColabImport close={() => show(false)} into={into} />}
  </>;
}

function ColabImport({ close, into }: { close: () => void; into?: IntoScene }) {
  const { store, toast } = useApp();
  const [creating, setCreating]=useState(false);
  const file = useFile(images + ',' + videos);
  const media = file.media;
  const task = useTask();
  const use = () => task.run(async ({ signal }) => {
    if (!media) return;
    const { blob, name, width, height } = media;
    const project = into?.project ?? draftProject({ title: name.slice(0, 80), aspect: width === height ? '1:1' : width > height ? '16:9' : '9:16' });
    let change: (scene: Scene) => Scene;
    if (media.video) {
      const clip = await videoLayer(store, project, name, blob);
      change = scene => ({ ...scene, elements: [...scene.elements, clip] });
    } else {
      const asset = await store.addAsset({ kind: 'image', name, blob: await cleanPicture(blob) });
      change = scene => ({ ...scene, background: { kind: 'image', assetId: asset.id } });
    }
    signal.throwIfAborted();
    if (into) into.apply(change);
    else {
      project.scenes[0] = change(project.scenes[0]!);
      await openNew(store, project);
    }
    toast(media.video ? 'Added a muted video layer' : 'Saved in Media and applied as background');
    close();
  });
  return <Modal title="Google Colab" open onClose={close} width={580}>
    <p>Use Google’s computer to make a picture or short clip, or bring a finished file into Studio.</p>
    <div className="pg-row" style={{flexWrap:'wrap'}}>
      <Button variant="primary" aria-expanded={creating} disabled={task.busy} onClick={()=>setCreating(!creating)}><Cloud size={16}/>Make a picture or clip</Button>
      <Button disabled={task.busy} onClick={()=>{setCreating(false);file.reset();file.choose();}}><Upload size={15}/>Import Colab result</Button>
    </div>
    {creating && <>
      <p>Sign in on Google’s site. Free access varies and paid options can incur charges. Only files and prompts you supply there go to Google.</p>
      <div className="pg-row" style={{flexWrap:'wrap'}}>
        <a className="btn" download="Studio-Colab.ipynb" href="./notebooks/Studio-Colab.ipynb"><Download size={15} />Download notebook</a>
        <a className="btn" target="_blank" rel="noreferrer" href="https://colab.research.google.com/">Open Colab <ExternalLink size={15}/></a>
      </div>
      <ol style={{paddingLeft:20}}>
        <li>In Colab, choose File → Upload notebook and select your download.</li>
        <li>Choose Runtime → Change runtime type → GPU. Run step 1. Review the size, access and licence before starting step 2.</li>
        <li>Run step 3 to save your result. Run step 4, then disconnect and delete the runtime.</li>
        <li>Return here and select Import Colab result.</li>
      </ol>
      <details>
        <summary>Advanced · Models and licences</summary>
        <p>The default is Z-Image Turbo (Apache-2.0) at 768 × 768. About 12.17 GB downloads to Google’s runtime. For upscaling or video, change the task in step 1. SDXL has separate use restrictions. Leave the Drive cache off for a temporary session.</p>
        <a download="NOTICE-colab.txt" href="./notebooks/NOTICE-colab.txt">Credits</a> · <a download="LICENSE-colab.txt" href="./notebooks/LICENSE-colab.txt">Notebook licence</a>
      </details>
    </>}
    <p className="small muted">Import a PNG, JPEG or WebP background up to 20 MB or a playable MP4, MOV or WebM up to 512 MB. Video layers start muted. Change the excerpt and audio in Media.</p>
    {file.input}
    {media && <>
      {media.video ? <video controls playsInline muted src={file.url} style={{ width:'100%',maxHeight:200 }} /> :
        <img src={file.url} alt="Background preview" style={{ width:'100%',maxHeight:200,objectFit:'contain' }} />}
      <Button variant="primary" disabled={task.busy} onClick={use}>{into ? media.video ? 'Add clip to scene' : 'Use as background' : 'Open in a new video'}</Button>
    </>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </Modal>;
}
