/**
 * Our example pictures are AVIF files. Model servers and exports expect a JPEG,
 * so an example that goes into a project is converted first.
 */
export async function examplePicture(url: string, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(url, { signal });
  const file = await response.blob();
  if (!response.ok || !file.size || !/^image\/(avif|jpeg)/.test(file.type)) throw Error('The example picture could not be loaded.');
  if (file.type === 'image/jpeg') return file;
  const image = await createImageBitmap(file);
  try {
    signal.throwIfAborted();
    const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return await new Promise((resolve, reject) => canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('The example picture could not be read.'))), 'image/jpeg', 0.95));
  } finally {
    image.close();
  }
}
