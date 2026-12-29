// Both the local adapter and the account adapter persist a marker after deletion.
// The storage event only reaches other tabs. Notify the deleting tab directly.
export const withdrawalKey = (provider: string, id: string) => 'ov.withdrawn.' + provider + '.' + id;
const eventName = 'ov-voice-withdrawn';

export function announceWithdrawal(provider: string, id: string) {
  window.dispatchEvent(new CustomEvent(eventName, { detail: { provider, id } }));
}

export function watchVoiceWithdrawals(provider: string, onWithdraw: (id: string) => void) {
  const fromHere = (event: Event) => {
    const detail = (event as CustomEvent<{ provider: string; id: string }>).detail;
    if (detail.provider === provider) onWithdraw(detail.id);
  };
  const prefix = withdrawalKey(provider, '');
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key?.startsWith(prefix) && event.newValue === '1') onWithdraw(event.key.slice(prefix.length));
  };
  window.addEventListener('storage', fromOtherTab);
  window.addEventListener(eventName, fromHere);
  return () => {
    window.removeEventListener('storage', fromOtherTab);
    window.removeEventListener(eventName, fromHere);
  };
}
