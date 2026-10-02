export async function compress(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name))
    throw new Error("Pilih gambar JPEG, PNG, WebP, atau HEIC/HEIF");
  let image: CanvasImageSource,
    width: number,
    height: number,
    close = () => {};
  try {
    const bitmap = await createImageBitmap(file);
    image = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    close = () => bitmap.close();
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const element = new Image();
      element.src = url;
      await element.decode();
      image = element;
      width = element.naturalWidth;
      height = element.naturalHeight;
      close = () => URL.revokeObjectURL(url);
    } catch {
      URL.revokeObjectURL(url);
      throw new Error(
        "Foto ini tidak dapat dibuka. Coba ubah HEIC menjadi JPEG di perangkat.",
      );
    }
  }
  const maxSide = 2200,
    scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    close();
    throw new Error("Perangkat tidak dapat memproses gambar");
  }
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  close();
  for (const quality of [0.85, 0.72, 0.58, 0.42]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= 5_000_000) return blob;
  }
  throw new Error("Gambar masih di atas 5 MB. Pilih foto lain.");
}
