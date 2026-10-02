import type { D1Database } from '@cloudflare/workers-types';
import { sha } from './security';

export async function withinRateLimit(db: D1Database, scope: string, identity: string, maxPerMinute: number): Promise<boolean> {
  const key = await sha(`${scope}:${identity}`);
  const window = Math.floor(Date.now() / 60_000);
  await db.prepare('INSERT INTO rate_limits (key,window,count) VALUES (?,?,1) ON CONFLICT(key,window) DO UPDATE SET count=count+1').bind(key,window).run();
  const row = await db.prepare('SELECT count FROM rate_limits WHERE key=? AND window=?').bind(key,window).first<{count:number}>();
  await db.prepare('DELETE FROM rate_limits WHERE window<?').bind(window - 1440).run();
  return Boolean(row && row.count <= maxPerMinute);
}
