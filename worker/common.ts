import type { Env, User } from "./types";

export const admin = (user: User) => user.role === "admin";
export async function application(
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
