import { expect, test, vi } from 'vitest';
import { createProject, createScene, type StudioStore } from '@openheygen/studio-core';
import { positionFor, readPosition } from './position.ts';
import { Player } from './player.ts';

function project() {
  const p = createProject();
  p.scenes[0]!.silentDurationSec = 1.5;
  const scene = createScene();
  scene.silentDurationSec = 2;
  scene.script = 'Private caption';
  scene.elements.push({
    type: 'image', id: 'layer', name: 'A picture', assetId: 'asset', from: 0, to: 1, x: 0, y: 0, w: .25, h: .25,
  });
  p.scenes.push(scene);
  return p;
}

test('workspace position survives close and reopening, without saving scripts or material in local storage', () => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {getItem: (k: string) => data.get(k), setItem: (k: string, v: string) => data.set(k, v)});
  try {
    const p = project();
    const position = positionFor(p);
    const chosen = {
      sceneId: p.scenes[1]!.id, elementId: 'layer', time: .75, rate: 1.5, volume: .8, open: false,
      tool: 'ai', page: 'keyframes', view: 'tools', zoom: .5, x: .72, y: .5,
    } as const;
    position.update(chosen);
    position.save();
    expect(positionFor(p).initial).toEqual(chosen);
    expect([...data.values()].join()).not.toContain('Private caption');
    expect([...data.values()].join()).not.toContain('asset');
    expect(positionFor(project()).initial).toMatchObject({time: 0, elementId: null, tool: null});
    p.scenes[1]!.elements.length = 0;
    p.scenes[1]!.silentDurationSec = .1;
    expect(positionFor(p).initial).toMatchObject({time: .1, elementId: null});
    p.scenes.pop();
    expect(positionFor(p).initial).toMatchObject({time: 0, sceneId: p.scenes[0]!.id});
  } finally { vi.unstubAllGlobals(); }
});

test('invalid stored values cannot select a missing presenter or set an invalid preview scale or speed', () => {
  const p = project();
  const selected = readPosition(p, {
    sceneId: p.scenes[0]!.id, elementId: 'avatar', time: Infinity, rate: -7, volume: 92, open: 'false',
    tool: 'fake', page: 'keyframes', view: 'bogus', zoom: 123456, x: NaN, y: -3,
  });
  expect(selected).toEqual({
    sceneId: p.scenes[0]!.id, elementId: null, time: 0, rate: 1, volume: 1, open: true,
    tool: null, page: null, view: 'script', zoom: null, x: .5, y: 0,
  });
});

test('the project scrubber seeks across cuts, including exact boundaries and a shorter edit', () => {
  const p = project();
  const first = p.scenes[0]!.id, second = p.scenes[1]!.id;
  const onScene = vi.fn();
  const player = new Player({} as StudioStore, p, second, onScene, vi.fn(), { time: .75, rate: 1.5, volume: .8 });
  expect(player.getSnapshot()).toMatchObject({time: .75, playing: false, rate: 1.5, volume: .8});
  player.scrub(-1);
  expect(onScene).toHaveBeenLastCalledWith(first);
  expect(player.getSnapshot().time).toBe(0);
  player.scrub(1.5);
  expect(onScene).toHaveBeenLastCalledWith(second);
  expect(player.getSnapshot().time).toBe(0);
  player.scrub(3);
  player.sync(p, second);
  expect(player.getSnapshot().time).toBe(1.5);
  player.scrub(7);
  expect(player.getSnapshot().time).toBe(2);
  const shorter = structuredClone(p);
  shorter.scenes[1]!.silentDurationSec = .5;
  player.sync(shorter, second);
  expect(player.getSnapshot().time).toBe(.5);
  expect(onScene).toHaveBeenCalledTimes(2);
  player.destroy();
});
