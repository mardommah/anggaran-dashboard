import type { WorkerApp } from "../types";
import { admin, application } from "../common";
import { safeText, iso, validDate, readJson } from "../security";
export function registerRealizations(app: WorkerApp) {
app.post("/api/applications/:id/realizations", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id")),
    b = await readJson(c.req.raw);
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const amount = Number(b?.amount_idr),
    date = safeText(b?.occurred_at, 10);
  if (!Number.isSafeInteger(amount) || amount < 0 || !validDate(date))
    return c.json({ error: "Nominal atau tanggal tidak valid" }, 400);
  if (row.status !== "approved")
    return c.json({ error: "Pengajuan belum disetujui" }, 409);
  const proof = await c.env.DB.prepare(
    "SELECT id FROM attachments WHERE application_id=? AND purpose='realisasi' LIMIT 1",
  )
    .bind(row.id)
    .first();
  if (!proof) return c.json({ error: "Unggah bukti realisasi dahulu" }, 400);
  try {
    const inserted = await c.env.DB.prepare(
      "INSERT INTO realizations (id,application_id,amount_idr,occurred_at,confirmed_by) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM attachments WHERE application_id=? AND purpose='realisasi')",
    )
      .bind(crypto.randomUUID(), row.id, amount, date, c.get("user").id, row.id)
      .run();
    if (!inserted.meta.changes) return c.json({ error: "Bukti realisasi sudah tidak tersedia" }, 409);
  } catch {
    return c.json({ error: "Realisasi sudah dicatat" }, 409);
  }
  return c.json({ ok: true }, 201);
});
app.patch("/api/applications/:id/realization-date", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (row.status !== "approved") return c.json({ error: "Pengajuan belum dalam tahap realisasi" }, 409);
  const b = await readJson(c.req.raw);
  const date = safeText(b?.occurred_at, 10);
  const previousDate = safeText(b?.previous_date, 10);
  if (!validDate(date) || !validDate(previousDate)) return c.json({ error: "Tanggal realisasi tidak valid" }, 400);
  const result = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE realizations SET occurred_at=? WHERE application_id=? AND occurred_at=?")
      .bind(date, row.id, previousDate),
    c.env.DB.prepare("UPDATE realization_requests SET occurred_at=?,updated_at=? WHERE application_id=? AND status='approved' AND changes()>0")
      .bind(date, iso(), row.id),
  ]);
  if (!result[0].meta.changes) return c.json({ error: "Realisasi berubah atau belum tercatat, muat ulang" }, 409);
  return c.json({ ok: true });
});
app.post("/api/applications/:id/realization-request", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (row.status !== "approved") return c.json({ error: "Pengajuan belum disetujui" }, 409);
  if (await c.env.DB.prepare("SELECT id FROM realizations WHERE application_id=?").bind(row.id).first())
    return c.json({ error: "Realisasi sudah disetujui" }, 409);
  const b = await readJson(c.req.raw);
  const kind = safeText(b?.kind, 20), description = safeText(b?.description, 1000), date = safeText(b?.occurred_at, 10);
  const amount = b?.amount_idr == null || b.amount_idr === "" ? null : Number(b.amount_idr);
  if (!["money", "service", "goods"].includes(kind) || !validDate(date) ||
    (kind === "money" && (!Number.isSafeInteger(amount) || Number(amount) <= 0)) ||
    (kind !== "money" && !description))
    return c.json({ error: "Jenis, tanggal, nominal uang, atau deskripsi tidak valid" }, 400);
  const proof = await c.env.DB.prepare("SELECT id FROM attachments WHERE application_id=? AND purpose='realisasi' LIMIT 1")
    .bind(row.id).first();
  if (!proof) return c.json({ error: "Unggah bukti realisasi dahulu" }, 400);
  const existing = await c.env.DB.prepare("SELECT status FROM realization_requests WHERE application_id=?")
    .bind(row.id).first<{ status: string }>();
  if (existing && existing.status !== "rejected") return c.json({ error: "Realisasi sedang ditinjau atau sudah disetujui" }, 409);
  const inserted = await c.env.DB.prepare("INSERT INTO realization_requests (id,application_id,kind,description,amount_idr,occurred_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM attachments WHERE application_id=? AND purpose='realisasi') ON CONFLICT(application_id) DO UPDATE SET kind=excluded.kind,description=excluded.description,amount_idr=excluded.amount_idr,occurred_at=excluded.occurred_at,status='pending',review_note=NULL,reviewed_by=NULL,updated_at=? WHERE status='rejected' AND EXISTS (SELECT 1 FROM attachments WHERE application_id=excluded.application_id AND purpose='realisasi')")
    .bind(crypto.randomUUID(), row.id, kind, description, kind === "money" ? amount : null, date, row.id, iso()).run();
  if (!inserted.meta.changes) return c.json({ error: "Bukti realisasi sudah tidak tersedia" }, 409);
  return c.json({ ok: true }, 201);
});
app.post("/api/applications/:id/realization-decision", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const b = await readJson(c.req.raw);
  const decision = safeText(b?.decision, 20), note = safeText(b?.note, 1000);
  if (!["approved", "rejected"].includes(decision) || (decision === "rejected" && !note))
    return c.json({ error: "Keputusan atau alasan tidak valid" }, 400);
  const request = await c.env.DB.prepare("SELECT * FROM realization_requests WHERE application_id=? AND status='pending'")
    .bind(row.id).first<{ id: string; kind: string; amount_idr: number | null; occurred_at: string }>();
  if (!request) return c.json({ error: "Tidak ada realisasi menunggu tinjauan" }, 409);
  const statements = [c.env.DB.prepare("UPDATE realization_requests SET status=?,review_note=?,reviewed_by=?,updated_at=? WHERE id=? AND status='pending'")
    .bind(decision, note, c.get("user").id, iso(), request.id)];
  if (decision === "approved") statements.push(c.env.DB.prepare("INSERT INTO realizations (id,application_id,amount_idr,occurred_at,confirmed_by) SELECT ?,?,?,?,? WHERE changes()>0")
    .bind(crypto.randomUUID(), row.id, request.kind === "money" ? request.amount_idr : 0, request.occurred_at, c.get("user").id));
  try {
    const results = await c.env.DB.batch(statements);
    if (!results[0].meta.changes) return c.json({ error: "Data berubah, muat ulang" }, 409);
  } catch {
    return c.json({ error: "Realisasi sudah dicatat" }, 409);
  }
  return c.json({ ok: true });
});
}
