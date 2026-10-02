import { expect, test } from 'bun:test';
import { compress } from './image';

test('kompresi menurunkan dimensi dan kualitas sampai di bawah 5 MB', async () => {
  const priorBitmap = globalThis.createImageBitmap, priorDocument = globalThis.document;
  let closed = false, width = 0, height = 0;
  const qualities:number[]=[];
  try {
    globalThis.createImageBitmap = (async () => ({width:3000,height:1500,close(){closed=true}})) as typeof createImageBitmap;
    globalThis.document = {createElement(){return {
      set width(value:number){width=value},set height(value:number){height=value},
      get width(){return width},get height(){return height},
      getContext(){return {drawImage(){}}},
      toBlob(done:(blob:Blob)=>void,_type:string,quality:number){qualities.push(quality);done(new Blob([new Uint8Array(quality===.85?5_000_001:4_000_000)]))}
    }}} as unknown as Document;
    const blob=await compress(new File(['x'],'ios.heic',{type:'image/heic'}));
    expect(blob.size).toBe(4_000_000);
    expect(width).toBe(2200);
    expect(height).toBe(1100);
    expect(qualities).toEqual([.85,.72]);
    expect(closed).toBe(true);
  } finally {globalThis.createImageBitmap=priorBitmap;globalThis.document=priorDocument}
});

test('format asing ditolak sebelum decode', async () => {
  expect(compress(new File(['x'],'file.txt',{type:'text/plain'}))).rejects.toThrow('Pilih gambar');
});

test('foto iOS memakai decoder Image saat createImageBitmap gagal', async () => {
  const previous={bitmap:globalThis.createImageBitmap,document:globalThis.document,Image:globalThis.Image,create:URL.createObjectURL,revoke:URL.revokeObjectURL};
  let revoked=false;
  try {
    globalThis.createImageBitmap=(async()=>{throw new Error('unsupported')}) as typeof createImageBitmap;
    globalThis.Image=class {src='';naturalWidth=100;naturalHeight=100;async decode(){}} as unknown as typeof Image;
    URL.createObjectURL=()=> 'blob:test';URL.revokeObjectURL=()=>{revoked=true};
    globalThis.document={createElement(){return {width:0,height:0,getContext(){return {drawImage(){}}},toBlob(done:(blob:Blob)=>void){done(new Blob(['ok']))}}}} as unknown as Document;
    const result=await compress(new File(['x'],'foto.HEIC',{type:''}));
    expect(result.size).toBe(2);
    expect(revoked).toBe(true);
  } finally {globalThis.createImageBitmap=previous.bitmap;globalThis.document=previous.document;globalThis.Image=previous.Image;URL.createObjectURL=previous.create;URL.revokeObjectURL=previous.revoke}
});
