import type { WorkerApp } from "../types";
import { admin, application } from "../common";
import { effectiveProposalStatus } from "./catalog";
import type { ProposalState } from "./catalog";
import { safeText, iso, validReceivedAt, readJson } from "../security";
import { transition } from "../transitions";
export function registerApplications(app: WorkerApp) {
app.get("/api/applications", async (c) => {
  const user = c.get("user");
  const sql = `SELECT applications.*, entities.name AS entity_name, proposals.name AS proposal_name, owners.name AS owner_name, realizations.amount_idr AS realized_amount_idr,
    (SELECT stage FROM follow_ups WHERE application_id=applications.id ORDER BY stage DESC LIMIT 1) AS current_follow_stage,
    (SELECT status FROM follow_ups WHERE application_id=applications.id ORDER BY stage DESC LIMIT 1) AS current_follow_status,
    (SELECT status FROM realization_requests WHERE application_id=applications.id) AS realization_request_status
    FROM applications JOIN entities ON entities.id=applications.entity_id JOIN users AS owners ON owners.id=applications.owner_user_id LEFT JOIN proposals ON proposals.id=applications.proposal_id LEFT JOIN realizations ON realizations.application_id=applications.id ${admin(user) ? "" : "WHERE owner_user_id=? OR applications.entity_id=(SELECT profile_entity_id FROM users WHERE id=?)"} ORDER BY applications.created_at DESC`;
  return c.json(
    (
      await c.env.DB.prepare(sql)
        .bind(...(admin(user) ? [] : [user.id, user.id]))
        .all()
    ).results,
  );
});
app.post("/api/applications", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Hanya admin utama dapat membuat pengajuan" }, 403);
  const b = await readJson(c.req.raw),
    entityId = safeText(b?.entity_id, 36);
  const ownerId = b?.owner_user_id === undefined ? c.get("user").id : safeText(b.owner_user_id, 36);
  if (b?.owner_user_id !== undefined && !(await c.env.DB.prepare("SELECT id FROM users WHERE id=? AND role='user' AND active=1")
    .bind(ownerId).first())) return c.json({ error: "Pilih nama pengaju aktif dari daftar pengguna" }, 400);
  if (
    !(await c.env.DB.prepare("SELECT id FROM entities WHERE id=?")
      .bind(entityId)
      .first())
  )
    return c.json({ error: "Entitas tidak ditemukan" }, 400);
  const received = safeText(b?.proposal_received_at, 16);
  if (received && !validReceivedAt(received))
    return c.json({ error: "Tanggal proposal tidak valid" }, 400);
  const proposalId = typeof b?.proposal_id === "string" ? b.proposal_id.trim() : "";
  if (b?.proposal_id !== undefined) {
    const proposal = await c.env.DB.prepare("SELECT status,starts_on,ends_on FROM proposals WHERE id=?")
      .bind(proposalId).first<ProposalState>();
    if (!proposal || effectiveProposalStatus(proposal) !== "active")
      return c.json({ error: "Proposal tidak aktif atau tidak ditemukan" }, 400);
    if (await c.env.DB.prepare("SELECT id FROM applications WHERE entity_id=? AND proposal_id=? AND status IN ('draft','submitted','revision_requested') LIMIT 1")
      .bind(entityId, proposalId).first())
      return c.json({ error: "Pengajuan untuk proposal ini masih diproses" }, 409);
  }
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      "INSERT INTO applications (id,entity_id,owner_user_id,proposal_received_at,proposal_id) VALUES (?,?,?,?,?)",
    )
      .bind(id, entityId, ownerId, received || null, proposalId || null)
      .run();
  } catch {
    return c.json({ error: "Pengajuan untuk proposal ini masih diproses" }, 409);
  }
  return c.json({ id }, 201);
});
app.get("/api/applications/:id", async (c) => {
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const [events, attachments, followUps, realizations, realizationRequest] = await Promise.all([
    c.env.DB.prepare(
      "SELECT * FROM events WHERE application_id=? ORDER BY rowid",
    )
      .bind(row.id)
      .all(),
    c.env.DB.prepare(
      "SELECT id,purpose,mime_type,byte_size,revision_no,created_at FROM attachments WHERE application_id=? ORDER BY created_at",
    )
      .bind(row.id)
      .all(),
    c.env.DB.prepare(
      "SELECT * FROM follow_ups WHERE application_id=? ORDER BY stage",
    )
      .bind(row.id)
      .all(),
    c.env.DB.prepare(
      "SELECT * FROM realizations WHERE application_id=? ORDER BY occurred_at",
    )
      .bind(row.id)
      .all(),
    c.env.DB.prepare("SELECT kind,description,amount_idr,occurred_at,status,review_note FROM realization_requests WHERE application_id=?")
      .bind(row.id).first(),
  ]);
  return c.json({
    ...row,
    events: events.results,
    attachments: attachments.results,
    followUps: followUps.results,
    realizations: realizations.results,
    realizationRequest,
  });
});
app.patch("/api/applications/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const b = await readJson(c.req.raw),
    date = safeText(b?.proposal_received_at, 16);
  if (date && !validReceivedAt(date))
    return c.json({ error: "Tanggal proposal tidak valid" }, 400);
  const updated = await c.env.DB.prepare(
    "UPDATE applications SET proposal_received_at=?,version=version+1,updated_at=? WHERE id=? AND version=?",
  ).bind(date || null, iso(), row.id, row.version).run();
  if (!updated.meta.changes) return c.json({ error: "Data berubah, muat ulang" }, 409);
  return c.json({ ok: true });
});
app.delete("/api/applications/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const files = await c.env.DB.prepare("SELECT object_key FROM attachments WHERE application_id=?")
    .bind(row.id).all<{ object_key: string }>();
  const deleteVersion = Number(row.version) + 1;
  const statements = [c.env.DB.prepare("UPDATE applications SET version=? WHERE id=? AND version=?")
    .bind(deleteVersion, row.id, row.version)];
  statements.push(...["realization_requests", "realizations", "attachments", "decisions", "events", "follow_ups"]
    .map((table) => c.env.DB.prepare(`DELETE FROM ${table} WHERE application_id=? AND EXISTS (SELECT 1 FROM applications WHERE id=? AND version=?)`)
      .bind(row.id, row.id, deleteVersion)));
  statements.push(c.env.DB.prepare("DELETE FROM applications WHERE id=? AND version=?").bind(row.id, deleteVersion));
  const results = await c.env.DB.batch(statements);
  if (!results[0].meta.changes || !results.at(-1)?.meta.changes) return c.json({ error: "Data berubah, muat ulang" }, 409);
  for (const file of files.results) {
    try { await c.env.UPLOADS.delete(file.object_key); }
    catch { console.error(JSON.stringify({ event: "attachment_cleanup_failed", application_id: row.id })); }
  }
  return c.json({ ok: true });
});
app.post("/api/applications/:id/submit", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (row.status !== "draft")
    return c.json({ error: "Status tidak sesuai" }, 409);
  if (!row.proposal_received_at)
    return c.json({ error: "Tanggal proposal masuk wajib" }, 400);
  const files = await c.env.DB.prepare(
    "SELECT COUNT(*) AS count FROM attachments WHERE application_id=? AND revision_no=?",
  )
    .bind(row.id, row.revision_no)
    .first<{ count: number }>();
  if (!files?.count)
    return c.json({ error: "Unggah bukti proposal dahulu" }, 400);
  if (
    !(await transition(
      c.env.DB,
      c.get("user").id,
      String(row.id),
      "draft",
      "submitted",
      "Pengajuan dikirim",
      Number(row.revision_no),
      Number(row.version),
    ))
  )
    return c.json({ error: "Data berubah, muat ulang" }, 409);
  return c.json({ ok: true });
});
app.post("/api/applications/:id/decision", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id")),
    b = await readJson(c.req.raw);
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const decision = safeText(b?.decision, 30),
    reason = safeText(b?.reason, 1000);
  if (
    row.status !== "submitted" ||
    !["approved", "rejected", "revision_requested"].includes(decision)
  )
    return c.json({ error: "Keputusan tidak valid" }, 409);
  if (decision !== "approved" && !reason)
    return c.json({ error: "Alasan wajib" }, 400);
  if (decision === "approved" && (await c.env.DB.prepare("SELECT status FROM follow_ups WHERE application_id=? ORDER BY stage DESC LIMIT 1")
    .bind(row.id).first<{ status: string }>())?.status !== "approved")
    return c.json({ error: "Terima bukti Follow up terakhir sebelum menyetujui pengajuan" }, 409);
  if (
    !(await transition(
      c.env.DB,
      c.get("user").id,
      String(row.id),
      "submitted",
      decision,
      reason,
      Number(row.revision_no),
      Number(row.version),
      decision,
    ))
  )
    return c.json({ error: "Data berubah, muat ulang" }, 409);
  return c.json({ ok: true });
});
app.post("/api/applications/:id/resubmit", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (row.status !== "revision_requested")
    return c.json({ error: "Revisi tidak diminta" }, 409);
  const nextRevision = Number(row.revision_no) + 1;
  const files = await c.env.DB.prepare(
    "SELECT COUNT(*) AS count FROM attachments WHERE application_id=? AND revision_no=?",
  )
    .bind(row.id, nextRevision)
    .first<{ count: number }>();
  if (!files?.count)
    return c.json({ error: "Unggah berkas revisi dahulu" }, 400);
  if (
    !(await transition(
      c.env.DB,
      c.get("user").id,
      String(row.id),
      "revision_requested",
      "submitted",
      "Revisi dikirim",
      nextRevision,
      Number(row.version),
    ))
  )
    return c.json({ error: "Data berubah, muat ulang" }, 409);
  return c.json({ ok: true });
});
}
