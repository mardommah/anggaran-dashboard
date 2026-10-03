import type { WorkerApp } from "../types";
import { admin, application } from "../common";
import { todayMakassar } from "./catalog";
import { safeText, iso, validDate, readJson } from "../security";
export function registerFollowUps(app: WorkerApp) {
app.post("/api/applications/:id/follow-ups", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id")),
    b = await readJson(c.req.raw);
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const note = safeText(b?.note, 1000), date = safeText(b?.occurred_at, 10), dueOn = safeText(b?.due_on, 10);
  if (!note || !validDate(date) || !validDate(dueOn) || dueOn < date)
    return c.json({ error: "Catatan dan periode follow up yang valid wajib" }, 400);
  if (row.status !== "submitted") return c.json({ error: "Proposal belum dalam peninjauan" }, 409);
  try {
    await c.env.DB.prepare(
      "INSERT INTO follow_ups (id,application_id,stage,occurred_at,note,actor_user_id,due_on,status) VALUES (?,?,1,?,?,?,?,'pending')",
    )
      .bind(crypto.randomUUID(), row.id, date, note, c.get("user").id, dueOn)
      .run();
  } catch {
    return c.json({ error: "Tahap follow up sudah ada" }, 409);
  }
  return c.json({ ok: true }, 201);
});
app.patch("/api/applications/:id/follow-ups/:stage", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const b = await readJson(c.req.raw), dueOn = safeText(b?.due_on, 10);
  const follow = await c.env.DB.prepare("SELECT occurred_at FROM follow_ups WHERE application_id=? AND stage=? AND status='pending'")
    .bind(row.id, Number(c.req.param("stage"))).first<{ occurred_at: string }>();
  const occurredAt = b?.occurred_at === undefined ? follow?.occurred_at : safeText(b.occurred_at, 10);
  if (!follow || !occurredAt || !validDate(occurredAt) || !validDate(dueOn) || dueOn < occurredAt)
    return c.json({ error: "Periode follow up tidak valid" }, 400);
  const updated = await c.env.DB.prepare("UPDATE follow_ups SET occurred_at=?,due_on=? WHERE application_id=? AND stage=? AND status='pending'")
    .bind(occurredAt, dueOn, row.id, Number(c.req.param("stage"))).run();
  if (!updated.meta.changes) return c.json({ error: "Follow up tidak dapat diubah" }, 409);
  return c.json({ ok: true });
});
app.post("/api/applications/:id/follow-ups/:stage/review", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (!["submitted", "revision_requested"].includes(String(row.status))) return c.json({ error: "Pengajuan tidak dalam peninjauan" }, 409);
  const stage = Number(c.req.param("stage"));
  const follow = await c.env.DB.prepare("SELECT id,status FROM follow_ups WHERE application_id=? AND stage=?")
    .bind(row.id, stage).first<{ id: string; status: string }>();
  if (!follow || follow.status !== "pending") return c.json({ error: "Follow up tidak menunggu penilaian" }, 409);
  const proof = await c.env.DB.prepare("SELECT id FROM attachments WHERE application_id=? AND purpose=? LIMIT 1")
    .bind(row.id, `follow_up_${stage}`).first();
  if (!proof) return c.json({ error: "Bukti follow up belum diunggah" }, 400);
  const b = await readJson(c.req.raw), decision = safeText(b?.decision, 20), note = safeText(b?.note, 1000), nextDue = safeText(b?.next_due_on, 10);
  if (!["approved", "rejected"].includes(decision) || (decision === "rejected" && !note) ||
    (decision === "rejected" && stage < 3 && (!validDate(nextDue) || nextDue < todayMakassar())))
    return c.json({ error: "Keputusan, alasan, atau tanggal berikutnya tidak valid" }, 400);
  const statements = [c.env.DB.prepare("UPDATE follow_ups SET status=?,review_note=?,reviewed_by=? WHERE id=? AND status='pending' AND EXISTS (SELECT 1 FROM attachments WHERE application_id=? AND purpose=?)")
    .bind(decision, note, c.get("user").id, follow.id, row.id, `follow_up_${stage}`)];
  if (decision === "rejected" && stage < 3) statements.push(c.env.DB.prepare(
    "INSERT INTO follow_ups (id,application_id,stage,occurred_at,note,actor_user_id,due_on,status) SELECT ?,?,?,?,?,?,?,'pending' WHERE changes()>0",
  ).bind(crypto.randomUUID(), row.id, stage + 1, todayMakassar(), note, c.get("user").id, nextDue));
  if (decision === "rejected" && stage === 3) {
    const now = iso();
    statements.push(c.env.DB.prepare("UPDATE applications SET status='rejected',version=version+1,updated_at=? WHERE id=? AND status IN ('submitted','revision_requested') AND EXISTS (SELECT 1 FROM follow_ups WHERE id=? AND status='rejected')")
      .bind(now, row.id, follow.id));
    statements.push(c.env.DB.prepare("INSERT INTO events (id,application_id,actor_user_id,kind,from_status,to_status,revision_no,note,created_at) SELECT ?,?,?,'rejected',?,'rejected',?,?,? WHERE changes()>0")
      .bind(crypto.randomUUID(), row.id, c.get("user").id, row.status, row.revision_no, note, now));
    statements.push(c.env.DB.prepare("INSERT INTO decisions (id,application_id,revision_no,decision,reason,actor_user_id) SELECT ?,?,?,'rejected',?,? WHERE changes()>0")
      .bind(crypto.randomUUID(), row.id, row.revision_no, note, c.get("user").id));
  }
  try {
    const result = await c.env.DB.batch(statements);
    if (!result[0].meta.changes) return c.json({ error: "Data berubah, muat ulang" }, 409);
  } catch {
    return c.json({ error: "Follow up berubah, muat ulang" }, 409);
  }
  return c.json({ ok: true });
});
}
