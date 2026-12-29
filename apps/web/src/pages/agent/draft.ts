import type { Aspect } from '@openheygen/contracts';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAttachments } from '../common/attachments.tsx';
import { readDraft, useTabDraft } from '../common/tab-draft.ts';
import { messageOf } from '../common/use-task.ts';
import { useRevisions } from './authoring.ts';
import { checkedBoard, fromBrief, withFiles, type Row } from './board.ts';
import { forgetBrief, waitingBrief } from './brief.ts';

const empty = { board: fromBrief(), missingMedia: false };
const previous = {
  text: '', title: '', avatar: '', aspect: '' as Aspect | '', seconds: 60, localOnly: false,
  scenes: [] as Row[], missingMedia: false,
};

// Older tabs kept a smaller set of fields under this same key.
function legacyDraft() {
  try {
    const raw = JSON.parse(sessionStorage.getItem('ov.draft.agent-plan') ?? 'null');
    const d = readDraft(raw, previous);
    if (d !== previous) {
      const board = fromBrief({
        text: d.text, aspect: d.aspect || undefined, seconds: d.seconds, avatarId: d.avatar || null, localOnly: d.localOnly,
      });
      return { board: checkedBoard({ ...board, title: d.title, rows: d.scenes }), missingMedia: d.missingMedia };
    }
  } catch { /* Unavailable storage or an unreadable tab. Saved drafts are separate. */ }
  return empty;
}

export function useBoardDraft(busy: boolean, fail: (message: string) => void) {
  const tab = useTabDraft('agent-plan', empty, draft => {
    const board = checkedBoard(draft.board);
    return !board.files.length && !board.rows.some(r => r.picture || r.attachmentId);
  });
  const [start] = useState(() => {
    const given = waitingBrief();
    if (given) return { board: fromBrief(given), missingMedia: false, arrivedWithScenes: !!given.scripts };
    return { ...(tab.draft === empty ? legacyDraft() : tab.draft), arrivedWithScenes: false };
  });
  useEffect(forgetBrief, []);
  const edits = useRevisions(start.board);
  const board = edits.value;
  const [warning, warn] = useState(start.missingMedia);
  const files = useAttachments(busy, () => {}, 'Document text joins your next draft. Images stay on this device.', start.board.files);

  // A picker change is an edit. A board change (undo, redo or reopen) restores
  // the picker without placing the same pictures on a second set of scenes.
  const synced = useRef(start.board.files);
  useLayoutEffect(() => {
    if (board.files !== synced.current) {
      synced.current = board.files;
      files.replace(board.files);
    } else if (files.files !== synced.current) {
      try {
        const updated = withFiles(board, files.files);
        synced.current = updated.files;
        edits.set(updated);
      } catch (error) {
        files.replace(board.files);
        fail(messageOf(error));
      }
    }
  }, [files.files, board.files]);

  // Session storage cannot hold Blobs. Explicit saves keep the complete copy
  // in the Studio store, including documents and generated images.
  useLayoutEffect(() => {
    tab.patch({
      board: { ...board, files: [], rows: board.rows.map(({ picture, attachmentId, generated, ...row }) => row) },
      missingMedia: warning || !!board.files.length || board.rows.some(r => !!r.picture),
    });
  }, [board, warning]);

  return { board, files, edits, warning, arrivedWithScenes: start.arrivedWithScenes, clearWarning: () => warn(false), clear: tab.clear };
}
