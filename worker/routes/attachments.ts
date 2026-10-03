import type { WorkerApp } from "../types";
import { admin, application } from "../common";
import { safeText, MAX_IMAGE, imageType } from "../security";
import { optimizeImage } from "../images";
import { withinRateLimit } from "../rate-limit";
export function registerAttachments(app: WorkerApp) {
app.post("/api/applications/:id/attachments", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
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
    row.status === "approved" &&
    !await c.env.DB.prepare("SELECT id FROM realization_requests WHERE application_id=? AND status IN ('pending','approved')")
      .bind(row.id).first() &&
    !await c.env.DB.prepare("SELECT id FROM realizations WHERE application_id=?")
      .bind(row.id).first();
  const followStage = /^follow_up_([1-3])$/.exec(purpose)?.[1];
  const followUp = followStage ? await c.env.DB.prepare("SELECT status,due_on FROM follow_ups WHERE application_id=? AND stage=?")
    .bind(row.id, Number(followStage)).first<{ status: string; due_on: string | null }>() : null;
  const followUpProof = !!followUp && followUp.status === "pending" &&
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
app.delete("/api/applications/:id/attachments/:attachmentId", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Pengajuan tidak ditemukan" }, 404);
  const attachment = await c.env.DB.prepare("SELECT id,purpose,object_key FROM attachments WHERE id=? AND application_id=?")
    .bind(c.req.param("attachmentId"), row.id).first<{ id: string; purpose: string; object_key: string }>();
  if (!attachment) return c.json({ error: "Bukti tidak ditemukan" }, 404);
  const stage = /^follow_up_([1-3])$/.exec(attachment.purpose)?.[1];
  if (!stage && attachment.purpose !== "realisasi") return c.json({ error: "Bukti tidak dapat dihapus" }, 409);
  const deleted = stage
    ? await c.env.DB.prepare(
      "DELETE FROM attachments WHERE id=? AND application_id=? AND purpose=? AND EXISTS (SELECT 1 FROM follow_ups WHERE application_id=? AND stage=? AND status='pending') AND EXISTS (SELECT 1 FROM applications WHERE id=? AND status IN ('submitted','revision_requested'))",
    ).bind(attachment.id, row.id, attachment.purpose, row.id, Number(stage), row.id).run()
    : await c.env.DB.prepare(
      "DELETE FROM attachments WHERE id=? AND application_id=? AND purpose='realisasi' AND EXISTS (SELECT 1 FROM applications WHERE id=? AND status='approved') AND NOT EXISTS (SELECT 1 FROM realization_requests WHERE application_id=? AND status IN ('pending','approved')) AND NOT EXISTS (SELECT 1 FROM realizations WHERE application_id=?)",
    ).bind(attachment.id, row.id, row.id, row.id, row.id).run();
  if (!deleted.meta.changes) return c.json({ error: "Bukti yang sudah diajukan atau dinilai tidak dapat dihapus" }, 409);
  try {
    await c.env.UPLOADS.delete(attachment.object_key);
  } catch {
    console.error(JSON.stringify({ event: "attachment_cleanup_failed", attachment_id: attachment.id }));
  }
  return c.json({ ok: true });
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
