import { Button, Modal } from '@openheygen/ui-theme';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFile, type Media } from '../../modules/common/files.tsx';
import { useFaceEdit } from '../../modules/common/face-edit.tsx';

export function LipSync({ media }: { media?: Media }) {
  const [open, setOpen] = useState(false);
  const [audio, setAudio] = useState<File>();
  const own = useFile();
  const edit = useFaceEdit();
  const clip = own.media ?? media;
  useEffect(() => { edit.reset(); }, [clip, audio]);
  return (
    <>
      <button type="button" className="tr-field" aria-label="Open lip sync engine" onClick={() => setOpen(true)}>
        Lip sync · paid
        <ChevronDown size={16} />
      </button>
      <Modal
        title="Match lips to a translated recording"
        open={open}
        onClose={() => {
          edit.cancel();
          setOpen(false);
        }}
      >
        <div style={{ display: 'grid', gap: 16 }}>
          <p>
            Translate and dub your video first. Pair the original clip with a translated audio track or a dubbed video.
            We extract the audio from dubbed videos in your browser.
          </p>
          {own.input}
          <div className="pg-row">
            <Button disabled={edit.busy} onClick={own.choose}>
              {clip ? 'Replace original video' : 'Choose original video'}
            </Button>
            <Button disabled={edit.busy} onClick={own.library}>Library</Button>
            {media && own.media && <Button disabled={edit.busy} onClick={own.reset}>Use translation source</Button>}
            {clip && <small>{clip.name}</small>}
          </div>
          <label className="field">
            Translated audio or dubbed video
            <input
              className="input"
              type="file"
              disabled={edit.busy}
              accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,audio/aac,video/mp4,video/webm"
              onChange={(e) => setAudio(e.target.files?.[0])}
            />
          </label>
          <p className="small muted">
            Use a short clip with one visible speaker. The combined video and audio limit is 11 MB. A paid service
            processes both files only after permission and cost confirmation. Check current rates before submitting.
          </p>
          {!edit.ready && <a href="#/settings?stage=image&advanced=1">Connect fal for paid lip sync</a>}
          <Button
            variant="primary"
            disabled={!edit.ready || edit.busy || !clip || !audio}
            onClick={() => clip && audio && edit.run(clip, { kind: 'lipsync', audio })}
          >
            Match lip movements
          </Button>
          {edit.status}
        </div>
      </Modal>
    </>
  );
}
