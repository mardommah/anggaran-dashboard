import type { WorkerApp } from "../types";
import { admin } from "../common";
export function registerDashboard(app: WorkerApp) {
app.get("/api/dashboard", async (c) => {
  if (!admin(c.get("user"))) return c.json({ error: "Terlarang" }, 403);
  const proposalId = c.req.query("proposal_id") || null;
  if (proposalId && !await c.env.DB.prepare("SELECT id FROM proposals WHERE id=?").bind(proposalId).first())
    return c.json({ error: "Proposal tidak ditemukan" }, 404);
  const scoped = proposalId
    ? "WITH scoped AS (SELECT rowid AS source_rowid,* FROM applications WHERE proposal_id=?) "
    : "WITH scoped AS (SELECT rowid AS source_rowid,* FROM applications) ";
  const query = (sql: string) => {
    const statement = c.env.DB.prepare(scoped + sql);
    return proposalId ? statement.bind(proposalId) : statement;
  };
  const totals = await query(
    `SELECT
    (SELECT COALESCE(SUM(r.amount_idr),0) FROM realizations r JOIN scoped a ON a.id=r.application_id) AS total_idr,
    (SELECT COUNT(DISTINCT entity_id) FROM scoped WHERE proposal_received_at IS NOT NULL) AS proposals,
    (SELECT COUNT(*) FROM scoped) AS applications,
    (SELECT COUNT(*) FROM entities e WHERE NOT EXISTS (SELECT 1 FROM scoped a WHERE a.entity_id=e.id AND a.proposal_received_at IS NOT NULL)) AS pending,
    (SELECT COUNT(DISTINCT a.entity_id) FROM scoped a JOIN realizations r ON r.application_id=a.id WHERE r.amount_idr>0) AS donors`,
  ).first();
  const followUps = (
    await query(
      "SELECT stage,COUNT(DISTINCT a.entity_id) AS count FROM follow_ups f JOIN scoped a ON a.id=f.application_id GROUP BY stage",
    ).all()
  ).results;
  const [donors, proposals, pending, followUpLists, applications] = await Promise.all([
    query(
      "SELECT e.id,e.name,SUM(r.amount_idr) AS amount_idr FROM entities e JOIN scoped a ON a.entity_id=e.id JOIN realizations r ON r.application_id=a.id GROUP BY e.id,e.name HAVING SUM(r.amount_idr)>0 ORDER BY amount_idr DESC",
    ).all(),
    query(
      "SELECT DISTINCT e.id,e.name FROM entities e JOIN scoped a ON a.entity_id=e.id WHERE a.proposal_received_at IS NOT NULL ORDER BY e.name",
    ).all(),
    query(
      "SELECT e.id,e.name FROM entities e WHERE NOT EXISTS (SELECT 1 FROM scoped a WHERE a.entity_id=e.id AND a.proposal_received_at IS NOT NULL) ORDER BY e.name",
    ).all(),
    query(
      "SELECT DISTINCT f.stage,e.id,e.name FROM follow_ups f JOIN scoped a ON a.id=f.application_id JOIN entities e ON e.id=a.entity_id ORDER BY f.stage,e.name",
    ).all(),
    query(`SELECT a.id,e.name,p.name AS proposal_name,a.status,
      (SELECT MAX(stage) FROM follow_ups WHERE application_id=a.id) AS follow_stage,
      EXISTS(SELECT 1 FROM realizations WHERE application_id=a.id) AS realized
      FROM entities e JOIN scoped a ON a.entity_id=e.id
      LEFT JOIN proposals p ON p.id=a.proposal_id
      ORDER BY a.created_at DESC,a.source_rowid DESC`).all<{ id: string; name: string; proposal_name: string | null; status: string; follow_stage: number | null; realized: number }>(),
  ]);
  const progressStages = [
    { key: "draft", label: "Draf" },
    { key: "submitted", label: "Diajukan" },
    { key: "follow_up_1", label: "Follow up 1" },
    { key: "follow_up_2", label: "Follow up 2" },
    { key: "follow_up_3", label: "Follow up 3" },
    { key: "revision_requested", label: "Perlu revisi" },
    { key: "approved", label: "Menunggu realisasi" },
    { key: "realized", label: "Realisasi" },
    { key: "rejected", label: "Ditolak" },
  ];
  const progressLists = Object.fromEntries(progressStages.map(({ key }) => [key, [] as Array<{ id: string; name: string }>]));
  for (const row of applications.results) {
    const key = row.status === "approved" && row.realized ? "realized"
      : row.status === "submitted" && row.follow_stage ? `follow_up_${row.follow_stage}`
      : row.status;
    progressLists[key]?.push({ id: row.id, name: row.proposal_name ? `${row.name} · ${row.proposal_name}` : row.name });
  }
  const progress = progressStages.map(({ key, label }) => ({ key, label, count: progressLists[key].length }));
  return c.json({
    ...totals,
    followUps,
    progress,
    lists: {
      donors: donors.results,
      proposals: proposals.results,
      pending: pending.results,
      followUps: followUpLists.results,
      progress: progressLists,
    },
  });
});
}
