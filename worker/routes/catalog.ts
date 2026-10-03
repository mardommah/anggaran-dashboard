import type { WorkerApp } from "../types";
import { admin } from "../common";
import { safeText, iso, validDate, readJson, MAX_IMAGE, imageType } from "../security";
import { optimizeImage } from "../images";
import { withinRateLimit } from "../rate-limit";
export type ProposalState = { status: string; starts_on: string | null; ends_on: string | null };
export function todayMakassar() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
export function effectiveProposalStatus(proposal: ProposalState, today = todayMakassar()) {
  if (proposal.status !== "scheduled") return proposal.status;
  if (!proposal.starts_on || !proposal.ends_on) return "closed";
  if (today < proposal.starts_on) return "scheduled";
  if (today > proposal.ends_on) return "closed";
  return "active";
}
function proposalInput(body: Record<string, unknown> | null) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const status = body?.status;
  const startsOn = status === "scheduled" && typeof body?.starts_on === "string" ? body.starts_on.trim() : null;
  const endsOn = status === "scheduled" && typeof body?.ends_on === "string" ? body.ends_on.trim() : null;
  if (!name || name.length > 180 || description.length > 2000 || !["active", "closed", "scheduled"].includes(status as string)) return null;
  if (status === "scheduled" && (!startsOn || !endsOn || !validDate(startsOn) || !validDate(endsOn) || startsOn > endsOn)) return null;
  return { name, description, status: status as string, startsOn, endsOn };
}
function entityInput(body: Record<string, unknown> | null) {
  const name = safeText(body?.name, 180);
  const type = safeText(body?.type, 30) || "perusahaan";
  const year = body?.target_year === "" || body?.target_year == null ? null : Number(body.target_year);
  if (!name || !["perusahaan", "instansi", "individu"].includes(type) ||
    (year !== null && (!Number.isInteger(year) || year < 2020 || year > 2100))) return null;
  return { name, type, address: safeText(body?.address), pic_phone: safeText(body?.pic_phone, 30), target_year: year };
}

export function registerCatalog(app: WorkerApp) {
app.get("/api/proposals", async (c) => {
  const rows = (await c.env.DB.prepare("SELECT id,name,description,status,starts_on,ends_on,created_at,thumbnail_key,background_key FROM proposals").all<ProposalState & { id: string; name: string; thumbnail_key: string | null; background_key: string | null }>()).results;
  const proposals = rows.map(({ thumbnail_key, background_key, ...row }) => ({ ...row, thumbnail_url: thumbnail_key ? `/api/proposals/${row.id}/images/thumbnail` : null, background_url: background_key ? `/api/proposals/${row.id}/images/background` : null, effective_status: effectiveProposalStatus(row) }));
  const order: Record<string, number> = { active: 0, scheduled: 1, closed: 2 };
  proposals.sort((a, b) => order[a.effective_status] - order[b.effective_status] || a.name.localeCompare(b.name, "id"));
  return c.json(proposals);
});
app.post("/api/proposals", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const data = proposalInput(await readJson(c.req.raw));
  if (!data) return c.json({ error: "Data atau rentang tanggal proposal tidak valid" }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare("INSERT INTO proposals (id,name,description,status,starts_on,ends_on) VALUES (?,?,?,?,?,?)")
    .bind(id, data.name, data.description, data.status, data.startsOn, data.endsOn)
    .run();
  return c.json({ id }, 201);
});
app.patch("/api/proposals/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const target = await c.env.DB.prepare("SELECT id FROM proposals WHERE id=?")
    .bind(c.req.param("id")).first();
  if (!target) return c.json({ error: "Proposal tidak ditemukan" }, 404);
  const data = proposalInput(await readJson(c.req.raw));
  if (!data) return c.json({ error: "Data atau rentang tanggal proposal tidak valid" }, 400);
  await c.env.DB.prepare("UPDATE proposals SET name=?,description=?,status=?,starts_on=?,ends_on=?,updated_at=? WHERE id=?")
    .bind(data.name, data.description, data.status, data.startsOn, data.endsOn, iso(), c.req.param("id"))
    .run();
  return c.json({ ok: true });
});
app.delete("/api/proposals/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const id = c.req.param("id");
  const proposal = await c.env.DB.prepare("SELECT thumbnail_key,background_key FROM proposals WHERE id=?")
    .bind(id).first<{ thumbnail_key: string | null; background_key: string | null }>();
  if (!proposal) return c.json({ error: "Proposal tidak ditemukan" }, 404);
  let deleted = false;
  try {
    const result = await c.env.DB.prepare(`DELETE FROM proposals WHERE id=? AND thumbnail_key IS ? AND background_key IS ?
      AND NOT EXISTS (SELECT 1 FROM applications WHERE proposal_id=?)`)
      .bind(id, proposal.thumbnail_key, proposal.background_key, id).run();
    deleted = !!result.meta.changes;
  } catch (error) {
    if (!(error instanceof Error) || !/FOREIGN KEY constraint failed/i.test(error.message)) throw error;
    return c.json({ error: "Terdeteksi pengajuan untuk proposal ini. Hapus pengajuannya terlebih dahulu." }, 409);
  }
  if (!deleted) {
    const application = await c.env.DB.prepare("SELECT id FROM applications WHERE proposal_id=? LIMIT 1").bind(id).first();
    return c.json({ error: application
      ? "Terdeteksi pengajuan untuk proposal ini. Hapus pengajuannya terlebih dahulu."
      : "Data proposal berubah; muat ulang." }, 409);
  }
  for (const key of [proposal.thumbnail_key, proposal.background_key]) {
    if (!key) continue;
    try { await c.env.UPLOADS.delete(key); }
    catch { console.error(JSON.stringify({ event: "proposal_image_cleanup_failed", proposal_id: id })); }
  }
  return c.json({ ok: true });
});
app.post("/api/proposals/:id/images/:kind", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const kind = c.req.param("kind");
  if (kind !== "thumbnail" && kind !== "background") return c.json({ error: "Jenis gambar tidak valid" }, 400);
  const proposal = await c.env.DB.prepare("SELECT id,thumbnail_key,background_key FROM proposals WHERE id=?")
    .bind(c.req.param("id")).first<{ id: string; thumbnail_key: string | null; background_key: string | null }>();
  if (!proposal) return c.json({ error: "Proposal tidak ditemukan" }, 404);
  if (!await withinRateLimit(c.env.DB, "upload", c.get("user").id, 30)) return c.json({ error: "Terlalu banyak unggahan, tunggu satu menit" }, 429);
  if (Number(c.req.header("content-length") || 0) > MAX_IMAGE + 100_000) return c.json({ error: "Maksimum 5 MB" }, 413);
  const file = (await c.req.formData()).get("file");
  if (!(file instanceof File) || file.size > MAX_IMAGE || file.size < 16) return c.json({ error: "Gambar wajib, maksimum 5 MB" }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!imageType(bytes)) return c.json({ error: "Gunakan JPEG, PNG, atau WebP setelah konversi" }, 415);
  let optimized: Uint8Array;
  try { optimized = await optimizeImage(c.env.IMAGES, bytes); }
  catch { return c.json({ error: "Gambar tidak dapat diproses atau dikompresi" }, 415); }
  const key = `proposals/${proposal.id}/${kind}/${crypto.randomUUID()}`;
  await c.env.UPLOADS.put(key, optimized, { httpMetadata: { contentType: "image/jpeg" } });
  const column = kind === "thumbnail" ? "thumbnail_key" : "background_key";
  try {
    const previous = kind === "thumbnail" ? proposal.thumbnail_key : proposal.background_key;
    const updated = await c.env.DB.prepare(`UPDATE proposals SET ${column}=?,updated_at=? WHERE id=? AND ${column} IS ?`)
      .bind(key, iso(), proposal.id, previous).run();
    if (!updated.meta.changes) {
      await c.env.UPLOADS.delete(key);
      return c.json({ error: "Data berubah, muat ulang" }, 409);
    }
  } catch (error) {
    await c.env.UPLOADS.delete(key);
    throw error;
  }
  const previous = kind === "thumbnail" ? proposal.thumbnail_key : proposal.background_key;
  if (previous) await c.env.UPLOADS.delete(previous);
  return c.json({ ok: true });
});
app.get("/api/proposals/:id/images/:kind", async (c) => {
  const kind = c.req.param("kind");
  if (kind !== "thumbnail" && kind !== "background") return c.json({ error: "Tidak ditemukan" }, 404);
  const column = kind === "thumbnail" ? "thumbnail_key" : "background_key";
  const proposal = await c.env.DB.prepare(`SELECT ${column} AS object_key FROM proposals WHERE id=?`)
    .bind(c.req.param("id")).first<{ object_key: string | null }>();
  if (!proposal?.object_key) return c.json({ error: "Gambar tidak ditemukan" }, 404);
  const object = await c.env.UPLOADS.get(proposal.object_key);
  if (!object) return c.json({ error: "Gambar tidak ditemukan" }, 404);
  return new Response(object.body as unknown as ReadableStream, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
});
app.get("/api/entities", async (c) =>
  c.json((await c.env.DB.prepare(c.get("user").role === "admin" ? "SELECT * FROM entities ORDER BY name" : "SELECT entities.* FROM entities JOIN users ON users.profile_entity_id=entities.id WHERE users.id=?")
    .bind(...(c.get("user").role === "admin" ? [] : [c.get("user").id])).all()).results),
);
app.post("/api/entities", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const input = entityInput(await readJson(c.req.raw));
  if (!input) return c.json({ error: "Data entitas tidak valid" }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    "INSERT INTO entities (id,name,type,address,pic_phone,target_year) VALUES (?,?,?,?,?,?)",
  )
    .bind(id, input.name, input.type, input.address, input.pic_phone, input.target_year)
    .run();
  return c.json({ id }, 201);
});
app.patch("/api/entities/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const input = entityInput(await readJson(c.req.raw));
  if (!input) return c.json({ error: "Data entitas tidak valid" }, 400);
  const result = await c.env.DB.prepare("UPDATE entities SET name=?,type=?,address=?,pic_phone=?,target_year=? WHERE id=?")
    .bind(input.name, input.type, input.address, input.pic_phone, input.target_year, c.req.param("id")).run();
  return result.meta.changes ? c.json({ ok: true }) : c.json({ error: "Entitas tidak ditemukan" }, 404);
});
app.delete("/api/entities/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const id = c.req.param("id");
  try {
    const result = await c.env.DB.prepare(`DELETE FROM entities WHERE id=?
      AND NOT EXISTS (SELECT 1 FROM applications WHERE entity_id=?)
      AND NOT EXISTS (SELECT 1 FROM users WHERE profile_entity_id=?)`)
      .bind(id, id, id).run();
    if (result.meta.changes) return c.json({ ok: true });
  } catch (error) {
    if (!(error instanceof Error) || !/FOREIGN KEY constraint failed/i.test(error.message)) throw error;
  }
  const [application, user, exists] = await Promise.all([
    c.env.DB.prepare("SELECT id FROM applications WHERE entity_id=? LIMIT 1").bind(id).first(),
    c.env.DB.prepare("SELECT id FROM users WHERE profile_entity_id=? LIMIT 1").bind(id).first(),
    c.env.DB.prepare("SELECT id FROM entities WHERE id=?").bind(id).first(),
  ]);
  if (application) return c.json({ error: "Instansi ini memiliki riwayat pengajuan proposal. Hapus seluruh pengajuan terkait di menu Pengajuan terlebih dahulu." }, 409);
  if (user) return c.json({ error: "Instansi ini terhubung ke profil pengguna. Pindahkan instansi pada profil pengguna terlebih dahulu." }, 409);
  return exists
    ? c.json({ error: "Instansi masih dipakai data lain; muat ulang" }, 409)
    : c.json({ error: "Entitas tidak ditemukan" }, 404);
});
}
