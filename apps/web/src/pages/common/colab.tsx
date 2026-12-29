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
    <Button onClick={() => show(true)}><Cloud size={16} />Google Colab GPU</Button>
    {open && <ColabImport close={() => show(false)} into={into} />}
  </>;
}

function ColabImport({ close, into }: { close: () => void; into?: IntoScene }) {
  const { store, toast } = useApp();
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
  return <Modal title="Create with Google Colab" open onClose={close} width={620}>
    <p>Download this notebook, then open Colab and choose File → Upload notebook. Select a GPU runtime.</p>
    <div className="pg-row">
      <a className="btn" download="Studio-Colab.ipynb" href="./notebooks/Studio-Colab.ipynb"><Download size={15} />Download notebook</a>
      <a className="btn" target="_blank" rel="noreferrer" href="https://colab.research.google.com/">Open Colab <ExternalLink size={15}/></a>
    </div>
    <p>In step 1, choose an image, upscale or video model. Review the model licences, download sizes and GPU limits before running setup. Step 3 downloads your result. Run step 4, then disconnect and delete the runtime.</p>
    <p className="small muted">Colab receives only what you enter there. GPU access may cost money. No server connection or API key is needed here. <a download="NOTICE-colab.txt" href="./notebooks/NOTICE-colab.txt">Credits</a> · <a download="LICENSE-colab.txt" href="./notebooks/LICENSE-colab.txt">Notebook licence</a></p>
    {file.input}
    <Button disabled={task.busy} onClick={file.choose}><Upload size={15}/>Import Colab result</Button>
    <p className="small muted">Choose a PNG, JPEG or WebP background up to 20 MB or a playable MP4, MOV or WebM up to 512 MB. Video layers start muted. Change the excerpt and audio in Media.</p>
    {media && <>
      {media.video ? <video controls playsInline muted src={file.url} style={{ width:'100%',maxHeight:200 }} /> :
        <img src={file.url} alt="Background preview" style={{ width:'100%',maxHeight:200,objectFit:'contain' }} />}
      <Button variant="primary" disabled={task.busy} onClick={use}>{into ? media.video ? 'Add clip to scene' : 'Use as background' : 'Open in a new video'}</Button>
    </>}
    {task.error && <Notice tone="danger">{task.error}</Notice>}
  </Modal>;
}
