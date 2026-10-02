import type { D1Database } from "@cloudflare/workers-types";
import { iso } from "./security";

export async function transition(
  db: D1Database,
  actorId: string,
  id: string,
  from: string,
  to: string,
  note: string,
  revision: number,
  version: number,
  decision?: string,
) {
  const now = iso(),
    eventId = crypto.randomUUID();
  const statements = [
    db
      .prepare(
        "UPDATE applications SET status=?,revision_no=?,version=version+1,updated_at=? WHERE id=? AND status=? AND version=?",
      )
      .bind(to, revision, now, id, from, version),
    db
      .prepare(
        "INSERT INTO events (id,application_id,actor_user_id,kind,from_status,to_status,revision_no,note,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()>0",
      )
      .bind(eventId, id, actorId, to, from, to, revision, note, now),
  ];
  if (decision)
    statements.push(
      db
        .prepare(
          "INSERT INTO decisions (id,application_id,revision_no,decision,reason,actor_user_id) SELECT ?,?,?,?,?,? WHERE changes()>0",
        )
        .bind(crypto.randomUUID(), id, revision, decision, note, actorId),
    );
  const result = await db.batch(statements);
  return Boolean(result[0].meta.changes);
}
