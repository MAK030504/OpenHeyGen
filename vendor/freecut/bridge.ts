/** The embedded editor has one destination, the Studio instance that opened it. */
export function send(type: string, payload: object = {}) {
  window.parent.postMessage({ ...payload, type: 'timeline:' + type }, location.origin);
}

export function timelineError(error: unknown) {
  send('error', { message: error instanceof Error ? error.message : 'The timeline could not open. Try again.' });
}

const navigate = () => window.dispatchEvent(new Event('studio-close'));
export const useNavigate = () => navigate;
