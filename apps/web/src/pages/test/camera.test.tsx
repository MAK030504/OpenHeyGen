// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { setUpBrowser } from '../../test/browser.ts';
import { CameraPortrait } from '../avatars/camera.tsx';

let root: Root;
const host = document.createElement('div');
const stop = vi.fn();
const track = { stop, addEventListener: vi.fn() };
const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
const getUserMedia = vi.fn();
const accept = vi.fn();

beforeEach(async () => {
  setUpBrowser();
  vi.clearAllMocks();
  getUserMedia.mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  root = createRoot(host);
  await act(async () => root.render(<CameraPortrait onFrame={accept} />));
});

afterEach(() => {
  act(() => root.unmount());
  Reflect.deleteProperty(navigator, 'mediaDevices');
});

async function click(label: string) {
  const button = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === label);
  expect(button, label).toBeDefined();
  await act(async () => button!.click());
}

it('only opens video on request and releases the camera when leaving', async () => {
  expect(getUserMedia).not.toHaveBeenCalled();
  await click('Start camera');
  expect(getUserMedia).toHaveBeenCalledWith({ video: expect.any(Object), audio: false });
  act(() => root.render(null));
  expect(stop).toHaveBeenCalledOnce();
});

it('discards a late stream when access is granted after cancelling', async () => {
  let grant!: () => void;
  getUserMedia.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        grant = () => resolve(stream);
      }),
  );
  await click('Start camera');
  await click('Cancel');
  await act(async () => grant());
  expect(stop).toHaveBeenCalledOnce();
  expect(host.textContent).toContain('Start camera');
});

it('allows retry after a denied request and stops on page hide', async () => {
  getUserMedia.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' }));
  await click('Start camera');
  expect(host.textContent).toContain('Allow camera access');
  await click('Start camera');
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
  expect(stop).toHaveBeenCalledOnce();
  expect(accept).not.toHaveBeenCalled();
});

it('requires review and accepts only the selected frame after a retake', async () => {
  await click('Start camera');
  Object.defineProperty(host.querySelector('video'), 'videoWidth', { value: 640 });
  await click('Take photo');
  expect(stop).toHaveBeenCalledOnce();
  await click('Retake');
  await click('Take photo');
  expect(stop).toHaveBeenCalledTimes(2);
  expect(accept).not.toHaveBeenCalled();
  await click('Use photo');
  expect(accept).toHaveBeenCalledWith(expect.any(Blob));
});
