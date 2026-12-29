import type { Project } from '@openheygen/contracts';
import { strToU8, zipSync } from 'fflate';
import { branches, playerPage } from '../interactive.ts';
import pipwerks from './pipwerks.js?raw';
import lms from './lms.js?raw';

export interface CourseOptions {
  version: '1.2' | '2004';
  threshold: number;
  update?: string;
}

function manifest(title: string, files: string[], legacy: boolean) {
  const safeTitle = title.replace(/[\u0000-\u001f]/g, ' ').replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>', '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="lesson" version="1.0" xmlns="http://www.imsglobal.org/xsd/${legacy ? 'imscp_rootv1p1p2' : 'imscp_v1p1'}"
 xmlns:adlcp="http://www.adlnet.org/xsd/${legacy ? 'adlcp_rootv1p2' : 'adlcp_v1p3'}">
 <metadata><schema>ADL SCORM</schema><schemaversion>${legacy ? '1.2' : '2004 4th Edition'}</schemaversion></metadata>
 <organizations default="course"><organization identifier="course">
  <title>${safeTitle}</title><item identifier="lesson1" identifierref="content"><title>${safeTitle}</title></item>
 </organization></organizations>
 <resources><resource identifier="content" type="webcontent" adlcp:${legacy ? 'scormtype' : 'scormType'}="sco" href="index.html">
 ${files.map(name => '<file href="' + name + '"/>').join('\n ')}
 </resource></resources>
</manifest>`;
}

export function updateAddress(input: string) {
  try {
    const url = new URL(input);
    const local = ['localhost','127.0.0.1'].includes(url.hostname) && url.protocol === 'http:';
    if ((local || url.protocol === 'https:') && !url.username && !url.password &&
        !url.search && !url.hash && url.pathname.endsWith('/course.json'))
      return url.href;
  } catch { /* plain guidance below */ }
  throw Error('Use an HTTPS link ending with /course.json on your own website.');
}

export async function coursePackage(project: Project, blob: Blob | null, options: CourseOptions, updatesOnly = false) {
  const { version, threshold, update } = options;
  if (!(threshold >= 1 && threshold <= 100)) throw Error('Choose a completion percentage from 1 to 100.');
  const type = blob?.type.split(';')[0];
  const video = type === 'video/webm' ? 'video.webm' : 'video.mp4';
  const lesson = { scenes: branches(project), video, revision: crypto.randomUUID() };
  const files: Record<string, Uint8Array> = {};
  if (!update || updatesOnly) {
    if (!blob?.size || (type !== 'video/webm' && type !== 'video/mp4')) throw Error('Choose a WebM or MP4 video.');
    files[video] = new Uint8Array(await blob.arrayBuffer());
  }
  if (updatesOnly) {
    files['course.json'] = strToU8(JSON.stringify(lesson));
  } else {
    const payload = update ? { update: updateAddress(update) } : lesson;
    files['index.html'] = strToU8(playerPage({ ...payload, version, threshold }, true));
    files['pipwerks.js'] = strToU8(pipwerks);
    files['lms.js'] = strToU8(lms);
    files['imsmanifest.xml'] = strToU8(manifest(project.title, Object.keys(files), version === '1.2'));
  }
  return new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}
