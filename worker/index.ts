import { Hono } from "hono";
import type { Env, User, Vars } from "./types";
import {
  MAX_IMAGE,
  safeText,
  iso,
  hex,
  sha,
  passwordHash,
  verifyPassword,
  validPassword,
  validDate,
  readJson,
  originOk,
  imageType,
} from "./security";
import { transition } from "./transitions";
import { optimizeImage } from "./images";
import { withinRateLimit } from "./rate-limit";

export const app = new Hono<{ Bindings: Env; Variables: Vars }>();
app.use("/api/*", async (c, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(c.req.method) &&
    !originOk(c.req.raw)
  )
    return c.json({ error: "Origin tidak diizinkan" }, 403);
  c.header("Cache-Control", "no-store");
  await next();
});
app.post("/api/setup", async (c) => {
  if (!await withinRateLimit(c.env.DB, 'setup', c.req.header('CF-Connecting-IP') || 'unknown', 5)) return c.json({ error: 'Terlalu banyak percobaan' }, 429);
  const body = await readJson(c.req.raw);
  if (
    !body ||
    !c.env.ADMIN_SETUP_KEY ||
    c.req.header("x-setup-key") !== c.env.ADMIN_SETUP_KEY
  )
    return c.json({ error: "Tidak diizinkan" }, 403);
  const existing = await c.env.DB.prepare(
    "SELECT id FROM users LIMIT 1",
  ).first();
  if (existing) return c.json({ error: "Admin sudah dibuat" }, 409);
  const email = safeText(body.email, 254).toLowerCase(),
    name = safeText(body.name, 100),
    password = String(body.password || "");
  if (!email.includes("@") || !name || !validPassword(password))
    return c.json(
      {
        error:
          "Nama, email, dan kata sandi minimal 8 karakter berisi huruf, angka, simbol wajib",
      },
      400,
    );
  await c.env.DB.prepare(
    "INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)",
  )
    .bind(
      crypto.randomUUID(),
      email,
      name,
      await passwordHash(password),
      "admin",
    )
    .run();
  return c.json({ ok: true }, 201);
});
app.post("/api/login", async (c) => {
  if (!await withinRateLimit(c.env.DB, 'login', c.req.header('CF-Connecting-IP') || 'unknown', 20)) return c.json({ error: 'Terlalu banyak percobaan, tunggu satu menit' }, 429);
  const body = await readJson(c.req.raw);
  const email = safeText(body?.email, 254).toLowerCase(),
    password = String(body?.password || "");
  const row = await c.env.DB.prepare(
    "SELECT * FROM users WHERE email=? AND active=1",
  )
    .bind(email)
    .first<Record<string, unknown>>();
  if (!row || !(await verifyPassword(password, String(row.password_hash))))
    return c.json({ error: "Email atau kata sandi salah" }, 401);
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + 7 * 86400000).toISOString();
  await c.env.DB.prepare(
    "INSERT INTO sessions (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)",
  )
    .bind(crypto.randomUUID(), row.id, await sha(token), expires)
    .run();
  c.header(
    "Set-Cookie",
    `session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`,
  );
  return c.json({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    pic_phone: row.pic_phone,
    position: row.position,
    entity_id: row.profile_entity_id,
    organization_name: row.profile_entity_id ? (await c.env.DB.prepare("SELECT name FROM entities WHERE id=?").bind(row.profile_entity_id).first<{ name: string }>())?.name || "" : "",
  });
});
app.use("/api/*", async (c, next) => {
  const token = /(?:^|; )session=([^;]+)/.exec(
    c.req.header("cookie") || "",
  )?.[1];
  if (!token) return c.json({ error: "Harus masuk" }, 401);
  const row = await c.env.DB.prepare(
    `SELECT users.id,users.email,users.name,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.revoked_at IS NULL AND sessions.expires_at>? AND users.active=1`,
  )
    .bind(await sha(token), iso())
    .first<User>();
  if (!row) return c.json({ error: "Sesi berakhir" }, 401);
  c.set("user", row);
  await next();
});
app.get("/api/me", async (c) => {
  const row = await c.env.DB.prepare("SELECT users.id,users.email,users.name,users.role,users.pic_phone,users.position,users.profile_entity_id AS entity_id,COALESCE(entities.name,'') AS organization_name FROM users LEFT JOIN entities ON entities.id=users.profile_entity_id WHERE users.id=?")
    .bind(c.get("user").id).first();
  return c.json(row);
});
app.patch("/api/me", async (c) => {
  const user = c.get("user");
  if (user.role !== "user") return c.json({ error: "Profil pengguna saja" }, 403);
  const b = await readJson(c.req.raw);
  const name = safeText(b?.name, 100), email = safeText(b?.email, 254).toLowerCase();
  const phone = safeText(b?.pic_phone, 30), position = safeText(b?.position, 100), organization = safeText(b?.organization_name, 180);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !phone || !position || !organization)
    return c.json({ error: "Lengkapi nama, email, nomor PIC, jabatan, dan instansi" }, 400);
  const current = await c.env.DB.prepare("SELECT profile_entity_id FROM users WHERE id=?")
    .bind(user.id).first<{ profile_entity_id: string | null }>();
  try {
    if (current?.profile_entity_id) {
      await c.env.DB.batch([
        c.env.DB.prepare("UPDATE entities SET name=?,pic_phone=? WHERE id=?").bind(organization, phone, current.profile_entity_id),
        c.env.DB.prepare("UPDATE users SET name=?,email=?,pic_phone=?,position=? WHERE id=?").bind(name, email, phone, position, user.id),
      ]);
    } else {
      const entityId = crypto.randomUUID();
      await c.env.DB.batch([
        c.env.DB.prepare("INSERT INTO entities (id,name,type,pic_phone) VALUES (?,?,'instansi',?)").bind(entityId, organization, phone),
        c.env.DB.prepare("UPDATE users SET name=?,email=?,pic_phone=?,position=?,profile_entity_id=? WHERE id=? AND profile_entity_id IS NULL").bind(name, email, phone, position, entityId, user.id),
      ]);
    }
  } catch {
    return c.json({ error: "Email sudah digunakan atau profil berubah" }, 409);
  }
  return c.json({ ok: true });
});
app.post("/api/logout", async (c) => {
  const token = /(?:^|; )session=([^;]+)/.exec(
    c.req.header("cookie") || "",
  )?.[1];
  if (token)
    await c.env.DB.prepare(
      "UPDATE sessions SET revoked_at=? WHERE token_hash=?",
    )
      .bind(iso(), await sha(token))
      .run();
  c.header(
    "Set-Cookie",
    "session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
  );
  return c.json({ ok: true });
});
app.post("/api/change-password", async (c) => {
  const b = await readJson(c.req.raw),
    current = String(b?.current || ""),
    password = String(b?.password || "");
  if (!validPassword(password))
    return c.json(
      {
        error: "Kata sandi baru minimal 8 karakter berisi huruf, angka, simbol",
      },
      400,
    );
  const user = c.get("user");
  const row = await c.env.DB.prepare(
    "SELECT password_hash FROM users WHERE id=?",
  )
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(current, row.password_hash)))
    return c.json({ error: "Kata sandi saat ini salah" }, 403);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET password_hash=? WHERE id=?").bind(
      await passwordHash(password),
      user.id,
    ),
    c.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=?").bind(
      iso(),
      user.id,
    ),
  ]);
  c.header(
    "Set-Cookie",
    "session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
  );
  return c.json({ ok: true });
});
app.post("/api/change-email", async (c) => {
  const user = c.get("user");
  if (user.role !== "admin") return c.json({ error: "Terlarang" }, 403);
  const body = await readJson(c.req.raw);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const current = String(body?.current || "");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return c.json({ error: "Email tidak valid" }, 400);
  const row = await c.env.DB.prepare("SELECT password_hash FROM users WHERE id=?")
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(current, row.password_hash)))
    return c.json({ error: "Kata sandi saat ini salah" }, 403);
  try {
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE users SET email=? WHERE id=?").bind(email, user.id),
      c.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=?").bind(iso(), user.id),
    ]);
  } catch {
    return c.json({ error: "Email sudah digunakan" }, 409);
  }
  c.header("Set-Cookie", "session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
  return c.json({ ok: true });
});
const admin = (user: User) => user.role === "admin";
async function application(
  c: { env: Env; get: (key: "user") => User },
  id: string,
) {
  const row = await c.env.DB.prepare(
    "SELECT applications.*, entities.name AS entity_name, proposals.name AS proposal_name FROM applications JOIN entities ON entities.id=applications.entity_id LEFT JOIN proposals ON proposals.id=applications.proposal_id WHERE applications.id=?",
  )
    .bind(id)
    .first<Record<string, unknown>>();
  return row && (admin(c.get("user")) || row.owner_user_id === c.get("user").id)
    ? row
    : null;
}
app.get("/api/users", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  return c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,email,name,role,active FROM users ORDER BY created_at DESC",
      ).all()
    ).results,
  );
});
app.post("/api/users", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const b = await readJson(c.req.raw),
    email = safeText(b?.email, 254).toLowerCase(),
    name = safeText(b?.name, 100),
    password = String(b?.password || "");
  if (!email.includes("@") || !name || !validPassword(password))
    return c.json(
      { error: "Kata sandi minimal 8 karakter berisi huruf, angka, simbol" },
      400,
    );
  try {
    await c.env.DB.prepare(
      "INSERT INTO users (id,email,name,password_hash,role) VALUES (?,?,?,?,?)",
    )
      .bind(
        crypto.randomUUID(),
        email,
        name,
        await passwordHash(password),
        "user",
      )
      .run();
  } catch {
    return c.json({ error: "Email sudah digunakan" }, 409);
  }
  return c.json({ ok: true }, 201);
});
app.patch("/api/users/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const target = await c.env.DB.prepare("SELECT id,role,email,active FROM users WHERE id=?")
    .bind(c.req.param("id"))
    .first<{ id: string; role: string; email: string; active: number }>();
  if (!target) return c.json({ error: "Pengguna tidak ditemukan" }, 404);
  if (target.role !== "user") return c.json({ error: "Admin utama tidak dapat diubah di sini" }, 403);
  const body = await readJson(c.req.raw);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password === undefined ? "" : String(body.password);
  const active = body?.active;
  if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof active !== "boolean" || (password && !validPassword(password)))
    return c.json({ error: "Nama, email, status, atau kata sandi tidak valid" }, 400);
  const revoke = email !== target.email || Number(active) !== target.active || !!password;
  const statements = [c.env.DB.prepare(
    "UPDATE users SET name=?,email=?,password_hash=COALESCE(?,password_hash),active=? WHERE id=? AND role='user'",
  ).bind(name, email, password ? await passwordHash(password) : null, Number(active), target.id)];
  if (revoke) statements.push(c.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=?").bind(iso(), target.id));
  try {
    await c.env.DB.batch(statements);
  } catch {
    return c.json({ error: "Email sudah digunakan" }, 409);
  }
  return c.json({ ok: true });
});
app.delete("/api/users/:id", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const target = await c.env.DB.prepare("SELECT id,role,active FROM users WHERE id=?")
    .bind(c.req.param("id"))
    .first<{ id: string; role: string; active: number }>();
  if (!target) return c.json({ error: "Pengguna tidak ditemukan" }, 404);
  if (target.role !== "user") return c.json({ error: "Admin utama tidak dapat dihapus" }, 403);
  if (!target.active) return c.json({ error: "Akun sudah dinonaktifkan" }, 409);
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE users SET active=0 WHERE id=? AND role='user'").bind(target.id),
    c.env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=?").bind(iso(), target.id),
  ]);
  return c.json({ ok: true });
});
type ProposalState = { status: string; starts_on: string | null; ends_on: string | null };
function todayMakassar() {
  return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function effectiveProposalStatus(proposal: ProposalState, today = todayMakassar()) {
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
  const b = await readJson(c.req.raw),
    name = safeText(b?.name, 180);
  if (!name) return c.json({ error: "Nama wajib" }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    "INSERT INTO entities (id,name,type,address,pic_phone,target_year) VALUES (?,?,?,?,?,?)",
  )
    .bind(
      id,
      name,
      safeText(b?.type, 30) || "perusahaan",
      safeText(b?.address),
      safeText(b?.pic_phone, 30),
      Number.isInteger(Number(b?.target_year)) ? Number(b?.target_year) : null,
    )
    .run();
  return c.json({ id }, 201);
});
app.get("/api/applications", async (c) => {
  const user = c.get("user");
  const sql = `SELECT applications.*, entities.name AS entity_name, proposals.name AS proposal_name, realizations.amount_idr AS realized_amount_idr FROM applications JOIN entities ON entities.id=applications.entity_id LEFT JOIN proposals ON proposals.id=applications.proposal_id LEFT JOIN realizations ON realizations.application_id=applications.id ${admin(user) ? "" : "WHERE owner_user_id=?"} ORDER BY applications.created_at DESC`;
  return c.json(
    (
      await c.env.DB.prepare(sql)
        .bind(...(admin(user) ? [] : [user.id]))
        .all()
    ).results,
  );
});
app.post("/api/applications", async (c) => {
  const b = await readJson(c.req.raw),
    entityId = safeText(b?.entity_id, 36);
  if (
    !(await c.env.DB.prepare("SELECT id FROM entities WHERE id=?")
      .bind(entityId)
      .first())
  )
    return c.json({ error: "Entitas tidak ditemukan" }, 400);
  if (!admin(c.get("user")) && !(await c.env.DB.prepare("SELECT id FROM users WHERE id=? AND profile_entity_id=?")
    .bind(c.get("user").id, entityId).first()))
    return c.json({ error: "Lengkapi profil instansi terlebih dahulu" }, 403);
  const received = safeText(b?.proposal_received_at, 10);
  if (received && !validDate(received))
    return c.json({ error: "Tanggal proposal tidak valid" }, 400);
  const proposalId = typeof b?.proposal_id === "string" ? b.proposal_id.trim() : "";
  if (b?.proposal_id !== undefined) {
    const proposal = await c.env.DB.prepare("SELECT status,starts_on,ends_on FROM proposals WHERE id=?")
      .bind(proposalId).first<ProposalState>();
    if (!proposal || effectiveProposalStatus(proposal) !== "active")
      return c.json({ error: "Proposal tidak aktif atau tidak ditemukan" }, 400);
    if (await c.env.DB.prepare("SELECT id FROM applications WHERE owner_user_id=? AND proposal_id=? AND status IN ('draft','submitted','revision_requested') LIMIT 1")
      .bind(c.get("user").id, proposalId).first())
      return c.json({ error: "Pengajuan untuk proposal ini masih diproses" }, 409);
  }
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(
      "INSERT INTO applications (id,entity_id,owner_user_id,proposal_received_at,proposal_id) VALUES (?,?,?,?,?)",
    )
      .bind(id, entityId, c.get("user").id, received || null, proposalId || null)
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
  const row = await application(c, c.req.param("id"));
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  if (row.status !== "draft")
    return c.json({ error: "Hanya draf dapat diubah" }, 409);
  const b = await readJson(c.req.raw),
    date = safeText(b?.proposal_received_at, 10);
  if (date && !validDate(date))
    return c.json({ error: "Tanggal proposal tidak valid" }, 400);
  await c.env.DB.prepare(
    "UPDATE applications SET proposal_received_at=?,version=version+1,updated_at=? WHERE id=?",
  )
    .bind(date || null, iso(), row.id)
    .run();
  return c.json({ ok: true });
});
app.post("/api/applications/:id/submit", async (c) => {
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
  if (decision === "approved" && !(await c.env.DB.prepare("SELECT id FROM follow_ups WHERE application_id=? AND stage=1 AND status='approved' LIMIT 1")
    .bind(row.id).first()))
    return c.json({ error: "Terima bukti Follow up tahap 1 sebelum menyetujui pengajuan" }, 409);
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
  const followUpProof = !!followUp && followUp.status === "pending" && (!followUp.due_on || followUp.due_on >= todayMakassar()) &&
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
app.post("/api/applications/:id/follow-ups", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const row = await application(c, c.req.param("id")),
    b = await readJson(c.req.raw);
  if (!row) return c.json({ error: "Tidak ditemukan" }, 404);
  const stage = Number(b?.stage),
    note = safeText(b?.note, 1000),
    date = safeText(b?.occurred_at, 10);
  if (![1, 2, 3].includes(stage) || !note || !validDate(date))
    return c.json({ error: "Tahap, tanggal, dan catatan wajib" }, 400);
  if (row.status === "draft")
    return c.json({ error: "Proposal belum dikirim" }, 409);
  if (
    stage > 1 &&
    !(await c.env.DB.prepare(
      "SELECT id FROM follow_ups WHERE application_id=? AND stage=?",
    )
      .bind(row.id, stage - 1)
      .first())
  )
    return c.json({ error: "Tahap sebelumnya belum dicatat" }, 409);
  try {
    await c.env.DB.prepare(
      "INSERT INTO follow_ups (id,application_id,stage,occurred_at,note,actor_user_id) VALUES (?,?,?,?,?,?)",
    )
      .bind(crypto.randomUUID(), row.id, stage, date, note, c.get("user").id)
      .run();
  } catch {
    return c.json({ error: "Tahap follow up sudah ada" }, 409);
  }
  return c.json({ ok: true }, 201);
});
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
    await c.env.DB.prepare(
      "INSERT INTO realizations (id,application_id,amount_idr,occurred_at,confirmed_by) VALUES (?,?,?,?,?)",
    )
      .bind(crypto.randomUUID(), row.id, amount, date, c.get("user").id)
      .run();
  } catch {
    return c.json({ error: "Realisasi sudah dicatat" }, 409);
  }
  return c.json({ ok: true }, 201);
});
app.post("/api/applications/:id/realization-request", async (c) => {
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
  await c.env.DB.prepare("INSERT INTO realization_requests (id,application_id,kind,description,amount_idr,occurred_at) VALUES (?,?,?,?,?,?) ON CONFLICT(application_id) DO UPDATE SET kind=excluded.kind,description=excluded.description,amount_idr=excluded.amount_idr,occurred_at=excluded.occurred_at,status='pending',review_note=NULL,reviewed_by=NULL,updated_at=? WHERE status='rejected'")
    .bind(crypto.randomUUID(), row.id, kind, description, kind === "money" ? amount : null, date, iso()).run();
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
app.get("/api/dashboard", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const totals = await c.env.DB.prepare(
    `SELECT
    (SELECT COALESCE(SUM(amount_idr),0) FROM realizations) AS total_idr,
    (SELECT COUNT(DISTINCT entity_id) FROM applications WHERE proposal_received_at IS NOT NULL) AS proposals,
    (SELECT COUNT(*) FROM entities WHERE id NOT IN (SELECT entity_id FROM applications WHERE proposal_received_at IS NOT NULL)) AS pending,
    (SELECT COUNT(DISTINCT a.entity_id) FROM applications a JOIN realizations r ON r.application_id=a.id WHERE r.amount_idr>0) AS donors`,
  ).first();
  const followUps = (
    await c.env.DB.prepare(
      "SELECT stage,COUNT(DISTINCT a.entity_id) AS count FROM follow_ups f JOIN applications a ON a.id=f.application_id GROUP BY stage",
    ).all()
  ).results;
  const [donors, proposals, pending, followUpLists] = await Promise.all([
    c.env.DB.prepare(
      "SELECT e.id,e.name,SUM(r.amount_idr) AS amount_idr FROM entities e JOIN applications a ON a.entity_id=e.id JOIN realizations r ON r.application_id=a.id GROUP BY e.id,e.name HAVING SUM(r.amount_idr)>0 ORDER BY amount_idr DESC",
    ).all(),
    c.env.DB.prepare(
      "SELECT DISTINCT e.id,e.name FROM entities e JOIN applications a ON a.entity_id=e.id WHERE a.proposal_received_at IS NOT NULL ORDER BY e.name",
    ).all(),
    c.env.DB.prepare(
      "SELECT e.id,e.name FROM entities e WHERE e.id NOT IN (SELECT entity_id FROM applications WHERE proposal_received_at IS NOT NULL) ORDER BY e.name",
    ).all(),
    c.env.DB.prepare(
      "SELECT DISTINCT f.stage,e.id,e.name FROM follow_ups f JOIN applications a ON a.id=f.application_id JOIN entities e ON e.id=a.entity_id ORDER BY f.stage,e.name",
    ).all(),
  ]);
  return c.json({
    ...totals,
    followUps,
    lists: {
      donors: donors.results,
      proposals: proposals.results,
      pending: pending.results,
      followUps: followUpLists.results,
    },
  });
});
app.onError((error, c) => {
  console.error(JSON.stringify({ event: "api_error", message: error.message }));
  return c.json({ error: "Kesalahan server" }, 500);
});
export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
    app.fetch(request, env, ctx),
};
