import { lstat, readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { RunnerError } from './errors.mjs';
import { runCommand } from './run.mjs';

export const PLACEHOLDERS = ['photo', 'audio', 'text', 'textFile', 'voice', 'speed', 'output', 'resolution', 'prompt', 'animationFile', 'pluginDir'];
const NEEDS = new Map([['voice', [['output'], ['text', 'textFile']]], ['talking-photo', [['photo'], ['audio'], ['output']]]]);
const SHELLS = /(^|[\\/])(sh|bash|zsh|dash|ksh|fish|cmd|powershell|pwsh)(\.exe)?$|\.(bat|cmd)$/i;
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPositive = (v) => Number.isFinite(v) && v > 0;
const strings = (v) => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
const usedIn = (list) => [...list.join('\n').matchAll(/\{([A-Za-z]+)\}/g)].map((m) => m[1]);

function commandProblems(run, where) {
  const out = [];
  if (!isText(run.command)) out.push(`${where}.command is missing`);
  else if (SHELLS.test(run.command)) out.push(`${where}.command is a shell. Name the program itself, so text can never be read as a command`);
  if (!Array.isArray(run.args) || !run.args.every((a) => typeof a === 'string')) return [...out, `${where}.args must be a list of strings`];
  if (run.passEnv !== undefined && !(Array.isArray(run.passEnv) && run.passEnv.every(isText))) out.push(`${where}.passEnv must be a list of variable names`);
  if (run.progress !== undefined && (run.command !== 'node' || typeof run.progress !== 'boolean'))
    out.push(`${where}.progress must be a boolean on a Node command`);
  if (run.failureMessages !== undefined && (!isObject(run.failureMessages) ||
    Object.entries(run.failureMessages).some(([code, message]) => !/^[1-9]\d{0,2}$/.test(code) || Number(code) > 255 ||
      !isText(message) || message.length > 300 || /[\x00-\x1f]/.test(message)))) {
    out.push(`${where}.failureMessages must map exit codes from 1 to 255 to short, single-line messages`);
  }
  for (const p of new Set(usedIn(run.args))) if (!PLACEHOLDERS.includes(p)) out.push(`${where}.args uses {${p}}, which does not exist`);
  run.args.forEach((a, i) => {
    if (/^(-c|-e|--eval|\/c)$/i.test(run.args[i - 1] ?? '') && usedIn([a]).length) out.push(`${where}.args puts a placeholder inside inline code. Pass it as a separate argument`);
  });
  return out;
}

/** Returns a list of plain-language problems. Empty means the plugin can be loaded. */
export function validateManifest(m) {
  if (!isObject(m)) return ['plugin.json must hold one object'];
  const out = [];
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(m.id ?? '')) out.push('id must use lower-case letters, numbers and dashes');
  if (!isText(m.name)) out.push('name is missing');
  if (!isText(m.version)) out.push('version is missing');
  if (m.contract !== 1) out.push('contract must be 1');
  if (!NEEDS.has(m.stage)) out.push('stage must be "voice" or "talking-photo"');

  const lic = m.license;
  if (!isObject(lic)) out.push('license is missing. State code, weights, commercialUse and verifiedFrom');
  else {
    for (const k of ['code', 'weights', 'verifiedFrom']) if (!isText(lic[k])) out.push(`license.${k} is missing`);
    if (![true, false, 'unknown'].includes(lic.commercialUse)) out.push('license.commercialUse must be true, false or "unknown"');
  }

  const run = m.run;
  if (run?.type === 'command') {
    out.push(...commandProblems(run, 'run'));
    const used = Array.isArray(run.args) ? usedIn(run.args.filter((a) => typeof a === 'string')) : [];
    if (used.includes('animationFile') && m.stage !== 'talking-photo') out.push('{animationFile} is only available for talking-photo commands');
    for (const group of NEEDS.get(m.stage) ?? []) if (!group.some((p) => used.includes(p))) out.push(`run.args must use ${group.map((p) => `{${p}}`).join(' or ')}`);
  } else if (run?.type === 'http') {
    let url; try { url = new URL(run.url); } catch { /* reported below */ }
    // Everything sent to this runner is promised to stay on the computer.
    if (url?.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) out.push('run.url must be an http:// address on this computer');
    if (m.stage === 'voice' && !isObject(run.body)) out.push('run.body is missing. Give the JSON to send');
    for (const p of new Set(usedIn(strings(run.body)))) if (!['text', 'voice', 'speed'].includes(p)) out.push(`run.body uses {${p}}, which is not available there`);
  } else out.push('run.type must be "http" or "command"');

  // Startup checks can only invoke the plugin's own entry point in check mode, without user input.
  if (m.probe !== undefined) {
    const probe = m.probe;
    if (!isObject(probe) || probe.command !== 'node' || run?.type !== 'command' || run.command !== 'node' ||
        !Array.isArray(probe.args) || probe.args.length !== 2 || probe.args[1] !== 'check' ||
        !/^\{pluginDir\}\/[a-zA-Z0-9_-]+\.mjs$/.test(probe.args[0]) || probe.args[0] !== run.args?.[0] ||
        (probe.passEnv !== undefined && (!Array.isArray(probe.passEnv) ||
          probe.passEnv.some(key => !Array.isArray(run.passEnv) || !run.passEnv.includes(key))))) {
      out.push('probe must run the same local Node entry point with check and only its declared environment');
    } else out.push(...commandProblems(probe, 'probe'));
  }

  const limits = m.limits;
  if (!isObject(limits)) out.push('limits is missing');
  else {
    if (m.stage === 'voice' && !(Number.isInteger(limits.maxChars) && limits.maxChars > 0)) out.push('limits.maxChars must be a whole number above 0');
    if (m.stage === 'talking-photo' && !(isPositive(limits.minSeconds) && isPositive(limits.maxSeconds) && limits.minSeconds <= limits.maxSeconds)) out.push('limits.minSeconds and limits.maxSeconds must be numbers above 0, smallest first');
    if (limits.timeoutSec !== undefined && !(isPositive(limits.timeoutSec) && limits.timeoutSec <= 14400)) out.push('limits.timeoutSec must be from 1 to 14400');
  }
  if (m.stage === 'voice') {
    if (Array.isArray(m.voices)) { if (!m.voices.length || !m.voices.every((v) => isText(v?.id) && isText(v?.name))) out.push('voices must list at least one {id, name}'); }
    else if (m.voices?.type === 'command') out.push(...commandProblems(m.voices, 'voices'));
    else out.push('voices must be a list, or a command that prints one');
  }
  if (m.gpu !== undefined && typeof m.gpu !== 'boolean') out.push('gpu must be true or false');
  if (m.platforms !== undefined && !Array.isArray(m.platforms)) out.push('platforms must be a list');
  if (strings(m).some((s) => s.includes('FILL_IN'))) out.push('replace every FILL_IN value first');
  return out;
}

async function readVoices(manifest, dir) {
  if (Array.isArray(manifest.voices)) return manifest.voices;
  const printed = await runCommand(manifest.voices, { pluginDir: dir }, { cwd: dir, signal: AbortSignal.timeout(20_000), capture: true });
  const list = JSON.parse(printed);
  if (!Array.isArray(list) || !list.every((v) => isText(v?.id) && isText(v?.name))) throw new Error('bad list');
  return list;
}

/** Loads every plugin folder in the given roots. Bad ones are skipped with a reason, never guessed at. */
export async function loadPlugins(roots, { platform = process.platform } = {}) {
  const plugins = []; const skipped = []; const warnings = [];
  for (const root of roots) {
    let names = [];
    try { names = (await readdir(root)).filter((n) => !n.startsWith('.')).sort(); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    for (const name of names) {
      const dir = join(root, name);
      const skip = (why) => skipped.push({ dir, why });
      let m;
      try { m = JSON.parse(await readFile(join(dir, 'plugin.json'), 'utf8')); }
      catch (e) { if (e.code !== 'ENOTDIR') skip([e.code === 'ENOENT' ? 'there is no plugin.json' : 'plugin.json is not valid JSON']); continue; }
      const problems = validateManifest(m);
      if (problems.length) { skip(problems); continue; }
      if (m.platforms && !m.platforms.includes(platform)) { skip([`it only runs on ${m.platforms.join(', ')}`]); continue; }
      if (plugins.some((p) => p.id === m.id)) { skip([`another plugin already uses the id ${m.id}`]); continue; }
      if (m.probe) {
        try {
          if (!(await lstat(join(dir, basename(m.probe.args[0])))).isFile()) throw Error();
          const status = await runCommand({ ...m.probe, failureMessages: m.run.failureMessages },
            { pluginDir: dir }, { cwd: dir, signal: AbortSignal.timeout(60_000), capture: true });
          if (status.trim() !== 'ready') throw Error();
        } catch (error) {
          skip([error instanceof RunnerError ? error.message : 'its setup check failed or timed out']);
          continue;
        }
      }
      let voices = [];
      if (m.stage === 'voice') try { voices = await readVoices(m, dir); } catch { skip(['its voice list could not be read']); continue; }
      if (m.license.commercialUse !== true) warnings.push(`${m.name}: ${m.license.commercialUse === false ? 'not licensed for commercial use' : 'commercial use is not confirmed'}. ${m.license.notice ?? ''} Source: ${m.license.verifiedFrom}`);
      // A private animation request includes consent, timing and directions.
      const requiresPermission = m.run.type === 'command' && usedIn(m.run.args).includes('animationFile');
      plugins.push({ ...m, dir, voices, requiresPermission, gpu: m.gpu ?? true });
    }
  }
  return { plugins, skipped, warnings };
}
