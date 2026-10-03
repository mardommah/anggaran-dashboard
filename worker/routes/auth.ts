import type { WorkerApp } from "../types";
import { safeText, iso, hex, sha, passwordHash, verifyPassword, validPassword, readJson } from "../security";
import { withinRateLimit } from "../rate-limit";
export function registerPublicAuth(app: WorkerApp) {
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
    "SELECT * FROM users WHERE email=? AND active=1 AND (role='admin' OR ?='true')",
  )
    .bind(email, c.env.ALLOW_USER_ACCESS || "false")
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
}

export function registerProtectedAuth(app: WorkerApp) {
app.get("/api/me", async (c) => {
  const row = await c.env.DB.prepare("SELECT users.id,users.email,users.name,users.role,users.pic_phone,users.position,users.profile_entity_id AS entity_id,COALESCE(entities.name,'') AS organization_name FROM users LEFT JOIN entities ON entities.id=users.profile_entity_id WHERE users.id=?")
    .bind(c.get("user").id).first();
  return c.json(row);
});
app.patch("/api/admin-profile", async (c) => {
  const user = c.get("user");
  if (user.role !== "admin") return c.json({ error: "Terlarang" }, 403);
  const b = await readJson(c.req.raw);
  const name = safeText(b?.name, 100), position = safeText(b?.position, 100), phone = safeText(b?.pic_phone, 30);
  if (!name || !position || !/^[+0-9() .-]{6,30}$/.test(phone))
    return c.json({ error: "Isi nama, jabatan, dan nomor telepon petugas yang valid" }, 400);
  await c.env.DB.prepare("UPDATE users SET name=?,position=?,pic_phone=? WHERE id=? AND role='admin'")
    .bind(name, position, phone, user.id).run();
  return c.json({ ok: true });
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
}
