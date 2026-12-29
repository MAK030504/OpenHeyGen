import {expect,it} from 'vitest';
import {createProject,layerFrame,motionAt,restingMotion} from '@openheygen/studio-core';
import {MOTION_CURVES,type MotionKey} from '@openheygen/contracts';
import {parseProjectData} from '../pages/projects/project-file.ts';
import {motionBounds} from './geometry.ts';
import {motionDirection} from './directions.ts';

const point=(at:number,other:Partial<MotionKey>={}):MotionKey=>({...restingMotion(),at,...other});
it('uses each outgoing curve and holds the outer keys when seeking backwards',()=>{
  for(const curve of MOTION_CURVES){
    const path=[point(.25,{curve}),point(.75,{dx:1,opacity:.4,scale:2})];
    expect(motionAt(path,.9).dx).toEqual(1);
    expect(motionAt(path,.1).dx).toEqual(0);
    const middle=motionAt(path,.5);
    expect(middle.scale).toBeCloseTo(1+middle.dx);
    expect(middle.opacity).toBeCloseTo(1-.6*middle.dx);
    expect(middle.dx).toBeCloseTo({linear:.5,smooth:.5,in:.25,out:.75,hold:0,bounce:.765625}[curve]);
  }
});
it('composes point opacity with entrance and layer opacity, and inverts the selection transform',()=>{
  const effects={keyframes:[point(0,{opacity:.6,scale:1.5,dx:.1,dy:-.15})],opacity:.5,enter:'fade' as const,exit:'grow' as const};
  expect(layerFrame(effects,0,3).alpha).toBe(0);
  expect(layerFrame(effects,3,3).alpha).toBe(0);
  const middle=layerFrame(effects,1.5,3);
  expect(middle.alpha).toBeCloseTo(.3);
  const box={x:.1,y:.2,w:.2,h:.1};
  const visible=motionBounds(box,middle);
  expect(visible.x).toBeCloseTo(.15);
  expect(visible.w).toBeCloseTo(.3);
  const original=motionBounds(visible,middle,true);
  for(const key of ['x','y','w','h'] as const)expect(original[key]).toBeCloseTo(box[key]);
});
it('turns a local direction into a bounded path and removes it on reset',()=>{
  expect(motionDirection('Drift down 125% bounce and return')?.keyframes).toEqual([
    point(0,{curve:'bounce'}),point(.5,{dy:1,curve:'bounce'}),point(1)]);
  expect(motionDirection('reset')?.keyframes).toEqual([]);
  expect(motionDirection('move left 18%')?.keyframes?.at(-1)?.dx).toBeCloseTo(-.18);
});
it('preserves motion on project import and rejects malformed keys and presets',()=>{
  const project=createProject(),layout=project.scenes[0]!.layout;
  layout.keyframes=[point(0),point(1,{scale:.5})];
  project.motionPresets=[{name:'Scale down',effects:{keyframes:layout.keyframes}}];
  const read=()=>parseProjectData({format:'talking-video-project',version:1,project,avatars:[],assets:[]}).project;
  const parsed=read();
  expect(parsed.scenes[0]!.layout.keyframes).toEqual(layout.keyframes);
  expect(parsed.motionPresets).toEqual(project.motionPresets);
  for(const wrong of [point(.001),point(0),point(1,{opacity:1.2}),point(.3,{scale:-3}),point(.4,{dx:NaN})]){
    layout.keyframes=[point(0),wrong];
    expect(read).toThrow();
  }
  layout.keyframes=[];
  project.motionPresets[0]!.name='  ';
  expect(read).toThrow();
});
