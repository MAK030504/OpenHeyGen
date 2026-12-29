import { Button, Field, Notice } from '@openheygen/ui-theme';
import { useEffect, useState } from 'react';
import { messageOf, useTask } from '../common/use-task.ts';
import { request, type Board, type Note, type SharedProject } from './client.ts';

interface Review {comments:Note[]; project:SharedProject; scripts?:string[]; previews?:(string|null)[]}

export function ReviewPanel({state,project,close}:{state:Board;project:SharedProject;close:()=>void}) {
  const [review,set] = useState<Review>();
  const [following,follow] = useState(false);
  const [scene,select] = useState(1);
  const [parent,reply] = useState<number|null>(null);
  const [problem,fail] = useState('');
  const [tick,refresh] = useState(0);
  const task = useTask();
  const teamId = state.team.id, projectId = project.id;
  const name = (id:string)=>state.members.find(m=>m.userId===id)?.name ?? 'Former member';
  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    let timer:ReturnType<typeof setTimeout>;
    let revision:number|undefined;
    async function update() {
      try {
        const next = await request<Review>('review',{teamId,projectId,revision},signal);
        if (signal.aborted) return;
        revision=next.project.revision;
        set(old=>({...next,scripts:next.scripts ?? old?.scripts,previews:next.previews ?? old?.previews}));
        fail('');
        timer=setTimeout(()=>void update(),5000);
      } catch(e) { if (!signal.aborted) { set(undefined);fail(messageOf(e)); } }
    }
    void update();
    return ()=>{ controller.abort();clearTimeout(timer); };
  },[teamId,projectId,tick]);
  const {scripts=[],comments=[],previews=[]} = review ?? {};
  const shown = Math.min(scripts.length || 1,following && review?.project.editor ? review.project.scene : scene);
  const folder = state.folders.find(f=>f.id===project.folder)!;
  const people = state.members.filter(m=>m.userId!==state.me && (['owner','admin'].includes(m.role) || folder.members.includes(m.userId) || (m.role==='editor' && !folder.restricted)));
  const rerender = ()=>refresh(x=>x+1);
  return <section className="pg-panel team-box" aria-label="Shared review">
    <div className="pg-row"><h2>{project.title}</h2><Button onClick={close}>Close review</Button></div>
    {problem && <Notice tone="danger"><span>{problem} <Button onClick={rerender}>Retry</Button></span></Notice>}
    {review && <>
      <p className="muted">Revision {review.project.revision} · {review.project.moderation ? 'Editing paused' :
        review.project.editor ? name(review.project.editor)+' is editing' : review.project.request ? 'Changing editors' : 'No one is editing'}</p>
      {review.project.editor && <label className="pg-choice"><input type="checkbox" checked={following} onChange={e=>follow(e.target.checked)}/>Follow the editor’s scene</label>}
      <Field label="Review scene"><select className="input" value={shown} onChange={e=>{select(Number(e.target.value)); follow(false);}}>
        {scripts.map((_,i)=><option key={i} value={i+1}>Scene {i+1}</option>)}
      </select></Field>
      {previews[shown-1] && <img src={previews[shown-1] ?? undefined} style={{maxWidth:'100%',maxHeight:360}} alt={'Shared frame for scene '+shown}/>}
      <p className="team-script">{scripts[shown-1] || 'This scene has no narration.'}</p>
      <h3>Discussion</h3>
      {comments.filter(c=>!c.parent).map(c=><article key={c.id}>
        <div className="pg-row"><b>{name(c.author)}</b>
          {c.scene<=scripts.length ? <Button variant="quiet" onClick={()=>{select(c.scene);follow(false);}}>Scene {c.scene}</Button> : <small>Earlier scene {c.scene}</small>}
          <small>{new Date(c.at).toLocaleString()}{c.resolved?' · resolved':''}</small></div>
        <p>{c.text}</p>
        <ol>{comments.filter(r=>r.parent===c.id).map(r=><li key={r.id}><b>{name(r.author)}</b> · {r.text}</li>)}</ol>
        <div className="pg-row">
          {!c.resolved && <Button onClick={()=>{reply(c.id);select(c.scene);follow(false);}}>Reply</Button>}
          {state.team.role!=='guest' && <Button disabled={task.busy} onClick={()=>void task.run(async({signal})=>{
            await request('resolve',{teamId,projectId,id:c.id},signal); reply(null); rerender();
          })}>{c.resolved?'Reopen':'Resolve'}</Button>}
        </div>
      </article>)}
      <form className="pg-form" onSubmit={e=>{
        e.preventDefault();
        const form=e.currentTarget,values=Object.fromEntries(new FormData(form));
        void task.run(async({signal})=>{
          await request('comment',{teamId,projectId,scene:shown,parent,...values},signal);
          form.reset();reply(null);rerender();
        });
      }}>
        <Field label={parent?'Reply to discussion':'Comment on scene '+shown}>
          <textarea className="input" name="text" required maxLength={3000} placeholder="What should change?"/>
        </Field>
        <Field label="Mention someone"><select name="mention" className="input">
          <option value="">No mention</option>{people.map(m=><option key={m.id} value={m.userId}>{m.name}</option>)}
        </select></Field>
        <div className="pg-row"><Button type="submit" disabled={task.busy} variant="primary">Post {parent?'reply':'comment'}</Button>
          {parent && <Button onClick={()=>reply(null)}>Cancel reply</Button>}</div>
      </form>
      {task.error && <Notice tone="danger">{task.error}</Notice>}
    </>}
  </section>;
}
