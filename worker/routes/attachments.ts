import type { WorkerApp } from "../types";
import { admin, application } from "../common";
import { todayMakassar } from "./catalog";
import { safeText, MAX_IMAGE, imageType } from "../security";
import { optimizeImage } from "../images";
import { withinRateLimit } from "../rate-limit";
export function registerAttachments(app: WorkerApp) {
app.post("/api/applications/:id/attachments", async (c) => {
  if (!await withinRateLimit(c.env.DB, 'upload', c.get('user').id, 30)) return c.json({ error: 'Terlalu banyak unggahan, tunggu satu menit' }, 429);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const purpose =
    safeText(c.req.header("x-attachment-purpose"), 50) || "proposal";
  const regular =
    ["draft", "revision_requested"].includes(String(row.status)) &&
    (purpose === "proposal" || purpose === "revisi");
  const realizationProof =
    purpose === "realisasi" &&
    row.status === "approved";
  const followStage = /^follow_up_([1-3])$/.exec(purpose)?.[1];
  const followUp = followStage ? await c.env.DB.prepare("SELECT status,due_on FROM follow_ups WHERE application_id=? AND stage=?")
    .bind(row.id, Number(followStage)).first<{ status: string; due_on: string | null }>() : null;
  const followUpProof = !admin(c.get("user")) && !!followUp && followUp.status === "pending" && (!followUp.due_on || followUp.due_on >= todayMakassar()) &&
    ["submitted", "revision_requested"].includes(String(row.status));
  if (!regular && !realizationProof && !followUpProof)
    return c.json({ error: "Lampiran tidak dapat diubah" }, 409);
  if (Number(c.req.header("content-length") || 0) > MAX_IMAGE + 100_000)
    return c.json({ error: "Maksimum 5 MB" }, 413);
  const form = await c.req.formData(),
    file = form.get("file");
  if (!(file instanceof File) || file.size > MAX_IMAGE || file.size < 16)
    return c.json({ error: "Gambar wajib, maksimum 5 MB" }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer()),
    mime = imageType(bytes);
  if (!mime)
    return c.json(
      { error: "Gunakan JPEG, PNG, atau WebP setelah konversi" },
      415,
    );
  let optimized: Uint8Array;
  try {
    optimized = await optimizeImage(c.env.IMAGES, bytes);
  } catch {
    return c.json({ error: "Gambar tidak dapat diproses atau dikompresi" }, 415);
  }
  const id = crypto.randomUUID(),
    key = `${row.id}/${id}`;
  await c.env.UPLOADS.put(key, optimized, { httpMetadata: { contentType: "image/jpeg" } });
  const revision =
    Number(row.revision_no) + (row.status === "revision_requested" ? 1 : 0);
  try {
    const inserted = await c.env.DB.prepare(
      "INSERT INTO attachments (id,application_id,revision_no,purpose,object_key,mime_type,byte_size,uploaded_by) SELECT ?,?,?,?,?,?,?,? FROM applications WHERE id=? AND status=? AND version=?",
    )
      .bind(
        id,
        row.id,
        revision,
        purpose,
        key,
        "image/jpeg",
        optimized.byteLength,
        c.get("user").id,
        row.id,
        row.status,
        row.version,
      )
      .run();
    if (!inserted.meta.changes) {
      await c.env.UPLOADS.delete(key);
      return c.json({ error: "Data berubah, muat ulang" }, 409);
    }
  } catch (error) {
    await c.env.UPLOADS.delete(key);
    throw error;
  }
  return c.json({ id }, 201);
});
app.get("/api/attachments/:id", async (c) => {
  const attachment = await c.env.DB.prepare(
    "SELECT * FROM attachments WHERE id=?",
  )
    .bind(c.req.param("id"))
    .first<Record<string, unknown>>();
  if (!attachment || !(await application(c, String(attachment.application_id))))
    return c.json({ error: "Tidak ditemukan" }, 404);
  const object = await c.env.UPLOADS.get(String(attachment.object_key));
  if (!object) return c.json({ error: "Berkas tidak ditemukan" }, 404);
  return new Response(object.body as unknown as ReadableStream, {
    headers: {
      "Content-Type": String(attachment.mime_type),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
}
