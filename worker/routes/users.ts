import type { WorkerApp } from "../types";
import { admin } from "../common";
import { safeText, iso, hex, passwordHash, validPassword, readJson } from "../security";
export function registerUsers(app: WorkerApp) {
app.get("/api/users", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  return c.json(
    (
      await c.env.DB.prepare(
        "SELECT id,CASE WHEN email=id||'@no-login.invalid' THEN '' ELSE email END AS email,name,role,active,pic_phone FROM users ORDER BY created_at DESC",
      ).all()
    ).results,
  );
});
app.post("/api/users", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const b = await readJson(c.req.raw),
    email = safeText(b?.email, 254).toLowerCase(),
    name = safeText(b?.name, 100),
    phone = safeText(b?.pic_phone, 30),
    password = String(b?.password || "");
  if (!name || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || (phone && !/^[+0-9() .-]{6,30}$/.test(phone)) || (password && !validPassword(password)))
    return c.json({ error: "Nama wajib; email, telepon, atau kata sandi tidak valid" }, 400);
  const id = crypto.randomUUID();
  const storedEmail = email || `${id}@no-login.invalid`;
  const initialPassword = password || hex(crypto.getRandomValues(new Uint8Array(32)));
  try {
    await c.env.DB.prepare(
      "INSERT INTO users (id,email,name,password_hash,role,pic_phone) VALUES (?,?,?,?,?,?)",
    )
      .bind(
        id,
        storedEmail,
        name,
        await passwordHash(initialPassword),
        "user",
        phone,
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
  const phone = safeText(body?.pic_phone, 30);
  const password = body?.password === undefined ? "" : String(body.password);
  const active = body?.active;
  if (!name || name.length > 100 || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || (phone && !/^[+0-9() .-]{6,30}$/.test(phone)) || typeof active !== "boolean" || (password && !validPassword(password)))
    return c.json({ error: "Nama, email, telepon, status, atau kata sandi tidak valid" }, 400);
  const storedEmail = email || `${target.id}@no-login.invalid`;
  const revoke = storedEmail !== target.email || Number(active) !== target.active || !!password;
  const statements = [c.env.DB.prepare(
    "UPDATE users SET name=?,email=?,pic_phone=?,password_hash=COALESCE(?,password_hash),active=? WHERE id=? AND role='user'",
  ).bind(name, storedEmail, phone, password ? await passwordHash(password) : null, Number(active), target.id)];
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
}
