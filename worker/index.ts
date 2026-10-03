import { Hono } from "hono";
import type { Env, User, Vars } from "./types";
import { originOk, sha, iso } from "./security";
import { registerPublicAuth, registerProtectedAuth } from "./routes/auth";
import { registerUsers } from "./routes/users";
import { registerCatalog } from "./routes/catalog";
import { registerApplications } from "./routes/applications";
import { registerAttachments } from "./routes/attachments";
import { registerFollowUps } from "./routes/follow-ups";
import { registerRealizations } from "./routes/realizations";
import { registerDashboard } from "./routes/dashboard";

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
registerPublicAuth(app);
app.use("/api/*", async (c, next) => {
  const token = /(?:^|; )session=([^;]+)/.exec(
    c.req.header("cookie") || "",
  )?.[1];
  if (!token) return c.json({ error: "Harus masuk" }, 401);
  const row = await c.env.DB.prepare(
    `SELECT users.id,users.email,users.name,users.role FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.revoked_at IS NULL AND sessions.expires_at>? AND users.active=1 AND (users.role='admin' OR ?='true')`,
  )
    .bind(await sha(token), iso(), c.env.ALLOW_USER_ACCESS || "false")
    .first<User>();
  if (!row) return c.json({ error: "Sesi berakhir" }, 401);
  c.set("user", row);
  await next();
});
registerProtectedAuth(app);
registerUsers(app);
registerCatalog(app);
registerApplications(app);
registerAttachments(app);
registerFollowUps(app);
registerRealizations(app);
registerDashboard(app);
app.onError((error, c) => {
  console.error(JSON.stringify({ event: "api_error", message: error.message }));
  return c.json({ error: "Kesalahan server" }, 500);
});
export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
    app.fetch(request, env, ctx),
};
