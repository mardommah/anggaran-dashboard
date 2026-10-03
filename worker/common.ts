import type { Env, User } from "./types";

export const admin = (user: User) => user.role === "admin";
export async function application(
  c: { env: Env; get: (key: "user") => User },
  id: string,
) {
  const row = await c.env.DB.prepare(
    "SELECT applications.*, entities.name AS entity_name, proposals.name AS proposal_name, owners.name AS owner_name FROM applications JOIN entities ON entities.id=applications.entity_id JOIN users AS owners ON owners.id=applications.owner_user_id LEFT JOIN proposals ON proposals.id=applications.proposal_id WHERE applications.id=?",
  )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return null;
  if (admin(c.get("user")) || row.owner_user_id === c.get("user").id) return row;
  const profile = await c.env.DB.prepare("SELECT profile_entity_id FROM users WHERE id=?")
    .bind(c.get("user").id).first<{ profile_entity_id: string | null }>();
  return profile?.profile_entity_id === row.entity_id ? row : null;
}
