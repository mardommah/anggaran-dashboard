import { expect, test } from 'bun:test';
import { optimizeImage } from './images';
import type { ImagesBinding } from '@cloudflare/workers-types';

test('Cloudflare Images mengulang kompresi hingga hasil maksimum 5 MB', async () => {
  const attempts:number[]=[];
  const binding={input(){return {transform(options:{width:number}){attempts.push(options.width);return {output(){return {response(){return new Response(new Uint8Array(attempts.length===1?5_000_001:100))}}}}}}}} as unknown as ImagesBinding;
  const result=await optimizeImage(binding,new Uint8Array([255,216,255,0]));
  expect(result.byteLength).toBe(100);
  expect(attempts).toEqual([2200,1600]);
});

test('Cloudflare Images menolak gambar yang tetap di atas 5 MB', async () => {
  const binding={input(){return {transform(){return {output(){return {response(){return new Response(new Uint8Array(5_000_001))}}}}}}}} as unknown as ImagesBinding;
  expect(optimizeImage(binding,new Uint8Array([255,216,255,0]))).rejects.toThrow('5 MB');
});
