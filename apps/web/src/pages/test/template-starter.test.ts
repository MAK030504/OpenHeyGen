import { expect, test } from 'vitest';
import { templates } from '../templates-data.ts';
import { fillStarter, findStarters, initialChoices, quickUpdateExample, starterFields } from '../templates/starter.ts';

test('template search matches scene text, tolerates a typo and respects category and shape', () => {
  expect(findStarters('quick updat', 'Recommended', true)[0]?.id).toBe('quick-update');
  expect(findStarters('one clear action', 'Corporate', true).map(t=>t.id)).toContain('quick-update');
  expect(findStarters('quick updat', 'Sales', true)).toHaveLength(0);
  expect(findStarters('quick updat', 'Corporate', false)).toHaveLength(0);
});

test('all bracket fields fill both script and titles without modifying the source or interpreting input', () => {
  for (const t of templates) {
    const names = starterFields(t);
    const values = Object.fromEntries(names.map(name=>[name,'A & B']));
    const filled = fillStarter(t,{avatarId:'presenter',values});
    for (const s of filled.scenes) {
      expect(s.avatarId).toBe('presenter');
      expect(s.script).not.toContain('[');
      for (const e of s.elements) if (e.type === 'text') expect(e.text).not.toContain('[');
    }
    expect(fillStarter(t,initialChoices).scenes[0]!.script).toBe(t.scenes[0]!.script);
    expect(fillStarter(t,initialChoices).id).not.toBe(filled.id);
  }
  const t = templates.find(t=>t.id==='quick-update')!;
  const team = 'Kai & Ada [date] $50';
  const p = fillStarter(t,{avatarId:'',values:{'team name':team,date:'Mon'}});
  expect(p.scenes[0]!.script).toContain(team);
  expect(p.scenes[0]!.elements[2]).toMatchObject({text:team + ', Mon'});
  expect(p.scenes[1]!.script).toContain('[change one]');
  expect(fillStarter(t,quickUpdateExample).scenes.map(s=>s.script).join(' ')).not.toContain('[');
});
