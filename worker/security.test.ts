import { describe, expect, test } from 'bun:test';
import { imageType, originOk, passwordHash, safeText, sha, validPassword, validDate, validReceivedAt, verifyPassword, MAX_IMAGE } from './security';

describe('validasi kata sandi', () => {
  test.each(['Abcdef1!', 'a1!aaaaa', '123456a$', 'A9#bcdef'])('menerima %s', value => expect(validPassword(value)).toBe(true));
  test.each(['Ab1!', 'abcdefgh!', '12345678!', 'Abcdef12', 'Abc 1234'])('menolak %s', value => expect(validPassword(value)).toBe(false));
  test('hash diberi salt dan verifikasi gagal untuk kata sandi salah', async () => {
    const first = await passwordHash('Abcdef1!'), second = await passwordHash('Abcdef1!');
    expect(first).not.toBe(second);
    expect(await verifyPassword('Abcdef1!', first)).toBe(true);
    expect(await verifyPassword('salah', first)).toBe(false);
    expect(await verifyPassword('Abcdef1!', 'rusak')).toBe(false);
  });
});

describe('batas trust', () => {
  test('origin asing ditolak', () => {
    expect(originOk(new Request('https://app.example/api/x',{headers:{Origin:'https://evil.example'}}))).toBe(false);
    expect(originOk(new Request('https://app.example/api/x',{headers:{Origin:'https://app.example'}}))).toBe(true);
  });
  test('teks dibatasi dan hash stabil', async () => {
    expect(safeText('  panjang  ',4)).toBe('panj');
    expect(await sha('abc')).toBe(await sha('abc'));
  });
  test('signature gambar dan batas 5 MB', () => {
    expect(MAX_IMAGE).toBe(5_000_000);
    expect(imageType(new Uint8Array([255,216,255,0]))).toBe('image/jpeg');
    expect(imageType(new Uint8Array([137,80,78,71,0]))).toBe('image/png');
    expect(imageType(new TextEncoder().encode('RIFFxxxxWEBP'))).toBe('image/webp');
    expect(imageType(new TextEncoder().encode('not an image'))).toBeNull();
  });
  test('tanggal kalender ISO valid', () => {
    expect(validDate('2026-02-28')).toBe(true);
    expect(validDate('2024-02-29')).toBe(true);
    expect(validDate('2026-02-30')).toBe(false);
    expect(validDate('2026-13-01')).toBe(false);
    expect(validReceivedAt('2026-10-02T18:55')).toBe(true);
    expect(validReceivedAt('2026-10-02T25:55')).toBe(false);
    expect(validReceivedAt('2026-02-30T18:55')).toBe(false);
  });
});
