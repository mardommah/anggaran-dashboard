import type { WorkerApp } from "../types";
import { admin } from "../common";
export function registerDashboard(app: WorkerApp) {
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
  const [donors, proposals, pending, followUpLists, currentApplications] = await Promise.all([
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
    c.env.DB.prepare(`SELECT e.id,e.name,a.status,
      (SELECT MAX(stage) FROM follow_ups WHERE application_id=a.id) AS follow_stage,
      EXISTS(SELECT 1 FROM realizations WHERE application_id=a.id) AS realized
      FROM entities e JOIN applications a ON a.entity_id=e.id
      WHERE a.proposal_received_at IS NOT NULL AND a.rowid=(
        SELECT latest.rowid FROM applications latest
        WHERE latest.entity_id=e.id AND latest.proposal_received_at IS NOT NULL
        ORDER BY latest.created_at DESC,latest.rowid DESC LIMIT 1
      ) ORDER BY e.name`).all<{ id: string; name: string; status: string; follow_stage: number | null; realized: number }>(),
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
  for (const row of currentApplications.results) {
    const key = row.status === "approved" && row.realized ? "realized"
      : row.status === "submitted" && row.follow_stage ? `follow_up_${row.follow_stage}`
      : row.status;
    progressLists[key]?.push({ id: row.id, name: row.name });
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
