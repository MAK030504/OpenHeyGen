import {expect,it} from 'vitest';
import {createProject} from '@openheygen/studio-core';
import {parseProjectData} from '../pages/projects/project-file.ts';
import {editText,examples,parseComposition,previewDocument,sourceFragment} from './composition.ts';

it('opens both sample layouts as timed layers and serializes editable text safely',()=>{
  for(const {html} of examples){
    const parts=parseComposition(html);
    expect(parts.length).toBeGreaterThan(2);
    const index=parts.findIndex(p=>p.type==='text');
    const updated=sourceFragment(editText(html,index,'A < B & C'));
    expect(updated).toContain('A &lt; B &amp; C');
    const body=previewDocument(parseComposition(updated),'16:9',4.25);
    expect(body).toContain('A &lt; B &amp; C');
    expect(body).toContain('4.25s linear infinite');
    expect(body).toContain("default-src 'none'");
    expect(body).not.toContain('<script');
  }
});

it('rejects nested, linked, overlarge, interactive and invalid markup before display',()=>{
  for(const text of [
    '<section>invalid</section>', '<p><b>nested</b></p>', '<div>title</div>'.repeat(25),
    '<span style="color:blue">blue</span>', '<p data-start="90%" data-end="10%">short</p>',
    '<img src="https://example.invalid/image.png">', '<p onclick="never">event</p>',
    '<div style="background:url(x)"></div>', '<p style="text-align:other">bad</p>',
    '<div style="width:0%"></div>', '<div data-motion="other"></div>', '<h2></h2>',
    '<script>never</script>', '<div style="opacity:2"></div>', '<p style="left:999%">far</p>',
  ]) expect(()=>parseComposition(text)).toThrow();
});

it('keeps editable markup with the scene and fallback layers through project backup',()=>{
  const project=createProject();
  const first=project.scenes[0]!;
  const entry={id:'footer',...examples[0]};
  first.compositions=[entry];
  first.elements=parseComposition(entry.html).map(p=>({...p,compositionId:entry.id}));
  const read=()=>parseProjectData({format:'talking-video-project',version:1,assets:[],avatars:[],project}).project.scenes[0];
  expect(read()?.compositions).toEqual([entry]);
  expect(read()?.elements).toEqual(first.elements);
  first.compositions.push(entry);
  expect(read).toThrow();
});
