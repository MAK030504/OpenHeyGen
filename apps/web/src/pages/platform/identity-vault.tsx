import type { Avatar, Consent } from '@openheygen/contracts';
import { hasConsent, type StudioStore } from '@openheygen/studio-core';
import { Modal, Button, Notice } from '@openheygen/ui-theme';
import { ArrowRight, Sparkle } from 'lucide-react';
import { useState, useRef } from 'react';
import { useApp, useCollection, useProjects } from '../../services.tsx';
import { Photo } from '../avatars/confirm.tsx';
import { ConsentFields, consentFrom, NO_CONSENT } from '../avatars/consent.tsx';
import { plural } from '../common/format.ts';
import { useTask } from '../common/use-task.ts';
import '../common/pages.css';

export async function updatePermission(store: StudioStore, photo: Avatar, consent: Consent | null) {
  const current = await store.avatars.get(photo.id);
  if (
    !current ||
    current.photoAssetId !== photo.photoAssetId ||
    current.consent.attestedAt !== photo.consent.attestedAt
  )
    throw Error('This portrait changed. Reload to check its permission.');
  await store.avatars.put({ ...current, consent: consent ?? { basis: current.consent.basis, attestedAt: 0 } });
}
export function IdentityVault() {
  const { store } = useApp(),
    avatars = useCollection('avatars'),
    projects = useProjects();
  const [chosen, choose] = useState<Avatar>();
  const [draft, edit] = useState(NO_CONSENT);
  const [filter, show] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const task = useTask();
  const list = avatars?.filter((a) => !filter || !hasConsent(a)) ?? [];
  const focus = () => {
    panel.current?.scrollIntoView({ block: 'start' });
    panel.current?.focus({ preventScroll: true });
  };
  const active = chosen && hasConsent(chosen);
  const consent = consentFrom(draft);
  return (
    <>
      <section className="hx-vault">
        <button onClick={focus} className="hx-lock">
          <i aria-hidden="true">
            <Sparkle fill="currentColor" />
          </i>
          Review permissions
        </button>
        <span>Portrait permissions</span>
        <h1>Check where a portrait can appear</h1>
        <p>
          Check which portraits have permission for animation in this browser. Withdraw permission for a look or confirm
          a new one before generating a video.
        </p>
        <div>
          <a href="#/avatars?new=video" className="hg-btn-cyan">
            Use a portrait in Studio <ArrowRight size={17} />
          </a>
          <button onClick={focus} className="hg-btn-soft">
            Manage permissions <ArrowRight size={17} />
          </button>
        </div>
      </section>
      <section className="hx-setup" ref={panel} tabIndex={-1} aria-label="Portrait permissions">
        <h2>Portrait permissions</h2>
        <p>
          These records reflect what you confirmed on this device. The app does not recognize faces or verify your
          identity. Each look has a separate permission record.
        </p>
        <div className="hp-tabs">
          <button aria-pressed={!filter} onClick={() => show(false)}>
            All portraits ({avatars?.length ?? 0})
          </button>
          <button aria-pressed={filter} onClick={() => show(true)}>
            Needs permission ({avatars?.filter((a) => !hasConsent(a)).length ?? 0})
          </button>
        </div>
        {!avatars ? (
          <p>Loading portraits…</p>
        ) : !list.length ? (
          <p>
            {filter ? 'There are no portraits awaiting permission.' : 'Your saved avatars will appear here.'}{' '}
            <a href="#/avatars">Browse avatars</a>
          </p>
        ) : (
          list.map((a) => {
            const used = projects?.filter((p) => p.scenes.some((s) => s.avatarId === a.id)) ?? [];
            return (
              <article className="hx-photo" key={a.id}>
                <Photo avatar={a} />
                <div>
                  <h3>{a.name}</h3>
                  <p>
                    {hasConsent(a)
                      ? (a.consent.basis === 'self'
                          ? 'My photo'
                          : a.consent.basis === 'permission'
                            ? 'Permission confirmed'
                            : 'Synthetic portrait') +
                        ' · ' +
                        new Date(a.consent.attestedAt).toLocaleDateString()
                      : 'Permission required'}
                  </p>
                  {used.length ? (
                    <details>
                      <summary>Used in {plural(used.length, 'project')}</summary>
                      {used.map((p) => (
                        <a key={p.id} href={'#/studio/' + encodeURIComponent(p.id)}>
                          {p.title}
                        </a>
                      ))}
                    </details>
                  ) : null}
                </div>
                <button
                  className="hg-btn-soft"
                  onClick={() => {
                    task.cancel();
                    edit(NO_CONSENT);
                    choose(a);
                  }}
                >
                  {hasConsent(a) ? 'Withdraw permission' : 'Review permission'}
                </button>
              </article>
            );
          })
        )}
      </section>
      <Modal
        title={active ? 'Withdraw permission?' : 'Confirm photo permission'}
        open={!!chosen}
        onClose={() => {
          if (!task.busy) choose(undefined);
        }}
      >
        {chosen && (
          <div className="pg-stack">
            <b>{chosen.name}</b>
            {active ? (
              <p>
                New animation using this look will need permission again. Other looks, recordings, existing takes and
                exports remain unchanged. This cannot stop a render already in progress.
              </p>
            ) : (
              <ConsentFields value={draft} onChange={edit} />
            )}
            {task.error && <Notice tone="danger">{task.error}</Notice>}
            <div className="pg-row">
              <Button onClick={() => choose(undefined)} disabled={task.busy}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={task.busy || (!active && !consent)}
                onClick={() =>
                  void task.run(async () => {
                    await updatePermission(store, chosen, active ? null : consent);
                    choose(undefined);
                  })
                }
              >
                {active ? 'Withdraw now' : 'Confirm permission'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
