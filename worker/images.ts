import type { ImagesBinding, ReadableStream as WorkerReadableStream } from '@cloudflare/workers-types';
import { MAX_IMAGE } from './security';

export async function optimizeImage(images: ImagesBinding, source: Uint8Array): Promise<Uint8Array> {
  for (const [width, quality] of [[2200, 78], [1600, 65], [1200, 50]] as const) {
    const input = new Blob([new Uint8Array(source)]).stream();
    // DOM and Workers declare the same runtime stream with incompatible TypeScript reader signatures.
    const result = await images.input(input as unknown as WorkerReadableStream<Uint8Array>).transform({ width, height: width, fit: 'scale-down' }).output({ format: 'image/jpeg', quality });
    const bytes = new Uint8Array(await result.response().arrayBuffer());
    if (bytes.byteLength && bytes.byteLength <= MAX_IMAGE) return bytes;
  }
  throw new Error('Gambar tidak dapat dikompresi sampai 5 MB');
}
