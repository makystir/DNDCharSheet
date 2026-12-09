import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  validatePortraitFile,
  downscaleImage,
  PORTRAIT_MAX_BYTES,
} from '../portrait';

/** Build a File with a controlled size (jsdom cannot set .size from content). */
function makeFile(type: string, size: number): File {
  const file = new File(['x'], 'portrait', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('validatePortraitFile', () => {
  it('accepts JPEG, PNG, and WebP images under the size limit', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validatePortraitFile(makeFile(type, 1024)).valid).toBe(true);
    }
  });

  it('rejects a non-image MIME type', () => {
    const result = validatePortraitFile(makeFile('application/pdf', 1024));
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/JPEG, PNG, or WebP/);
  });

  it('rejects a file larger than PORTRAIT_MAX_BYTES', () => {
    const result = validatePortraitFile(makeFile('image/png', PORTRAIT_MAX_BYTES + 1));
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/5 MB or smaller/);
  });

  it('accepts a file exactly at the size limit', () => {
    expect(validatePortraitFile(makeFile('image/png', PORTRAIT_MAX_BYTES)).valid).toBe(true);
  });

  it('PORTRAIT_MAX_BYTES is 5 MB', () => {
    expect(PORTRAIT_MAX_BYTES).toBe(5 * 1024 * 1024);
  });
});
describe('downscaleImage', () => {
  // Restore document before the global afterEach in test-setup touches document.body.
  afterEach(() => vi.unstubAllGlobals());
  const big = new Blob([new Uint8Array(1000)], { type: 'image/png' });

  function stubCanvas(blobFor: (type: string) => Blob | null, ctx: unknown = { drawImage: vi.fn() }) {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ctx,
      toBlob: (cb: (b: Blob | null) => void, type: string) => cb(blobFor(type)),
    };
    vi.stubGlobal('document', { createElement: () => canvas });
    return canvas;
  }

  it('returns the original when createImageBitmap or document is unavailable', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await downscaleImage(big, 400)).toBe(big);
  });

  it('returns the original when the image already fits', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 300, height: 200, close }));
    stubCanvas(() => null);
    expect(await downscaleImage(big, 400)).toBe(big);
    expect(close).toHaveBeenCalled();
  });

  it('scales the longer side down to maxSide and returns the smaller blob', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 400, close: vi.fn() }));
    const small = new Blob([new Uint8Array(10)], { type: 'image/webp' });
    const canvas = stubCanvas(() => small);
    expect(await downscaleImage(big, 400)).toBe(small);
    expect(canvas.width).toBe(400);
    expect(canvas.height).toBe(200);
  });

  it('keeps PNG as PNG and others as WebP', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 800, close: vi.fn() }));
    const types: string[] = [];
    stubCanvas((type) => {
      types.push(type);
      return null;
    });
    await downscaleImage(big, 400);
    await downscaleImage(new Blob([new Uint8Array(1000)], { type: 'image/jpeg' }), 400);
    expect(types).toEqual(['image/png', 'image/webp']);
  });

  it('returns the original when the re-encoded blob is not smaller or is empty', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 800, close: vi.fn() }));
    stubCanvas(() => new Blob([new Uint8Array(2000)]));
    expect(await downscaleImage(big, 400)).toBe(big);
    stubCanvas(() => new Blob([]));
    expect(await downscaleImage(big, 400)).toBe(big);
  });

  it('returns the original when there is no 2d context', async () => {
    vi.stubGlobal('createImageBitmap', async () => ({ width: 800, height: 800, close: vi.fn() }));
    stubCanvas(() => null, null);
    expect(await downscaleImage(big, 400)).toBe(big);
  });

  it('returns the original when decoding fails', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('bad image');
    });
    stubCanvas(() => null);
    expect(await downscaleImage(big, 400)).toBe(big);
  });
});