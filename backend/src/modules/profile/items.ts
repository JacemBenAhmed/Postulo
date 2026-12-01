import { PROFILE_ITEM_KINDS, profileItemSchema, type ProfileItem, type ProfileItemInput } from '../../contracts';
import { now, type Db } from '../../db';
import { newId } from '../../lib/crypto';
import { HttpError } from '../../lib/errors';

interface Row {
  id: string;
  kind: ProfileItem['kind'];
  title: string;
  organization: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
  bullets_json: string;
  skills_json: string;
  tags_json: string;
  level: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

const toItem = (r: Row): ProfileItem => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  organization: r.organization,
  location: r.location,
  startDate: r.start_date,
  endDate: r.end_date,
  description: r.description,
  bullets: JSON.parse(r.bullets_json) as string[],
  skills: JSON.parse(r.skills_json) as string[],
  tags: JSON.parse(r.tags_json) as string[],
  level: r.level,
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const KIND_ORDER = Object.fromEntries(PROFILE_ITEM_KINDS.map((k, i) => [k, i]));

export function listItems(db: Db, userId: string): ProfileItem[] {
  const rows = db.prepare('SELECT * FROM profile_items WHERE user_id = ? ORDER BY position, created_at').all(userId) as unknown as Row[];
  return rows.map(toItem).sort((a, b) => KIND_ORDER[a.kind]! - KIND_ORDER[b.kind]! || a.position - b.position);
}

export function getItem(db: Db, userId: string, id: string): ProfileItem {
  const row = db.prepare('SELECT * FROM profile_items WHERE id = ? AND user_id = ?').get(id, userId) as Row | undefined;
  if (!row) throw new HttpError(404, 'not_found', 'This profile entry does not exist.');
  return toItem(row);
}

export function insertItem(db: Db, userId: string, input: ProfileItemInput): ProfileItem {
  const id = newId();
  const ts = now();
  const { n } = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM profile_items WHERE user_id = ? AND kind = ?').get(userId, input.kind) as {
    n: number;
  };
  db.prepare(
    `INSERT INTO profile_items (id, user_id, kind, title, organization, location, start_date, end_date, description,
      bullets_json, skills_json, tags_json, level, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    input.kind,
    input.title,
    input.organization || null,
    input.location || null,
    input.startDate || null,
    input.endDate || null,
    input.description || null,
    JSON.stringify(input.bullets),
    JSON.stringify(input.skills),
    JSON.stringify(input.tags),
    input.level || null,
    n,
    ts,
    ts,
  );
  return getItem(db, userId, id);
}

export function updateItem(db: Db, userId: string, id: string, patch: Partial<ProfileItemInput> & { position?: number }): ProfileItem {
  const current = getItem(db, userId, id);
  const next = profileItemSchema.parse({ ...current, ...patch });
  db.prepare(
    `UPDATE profile_items SET kind = ?, title = ?, organization = ?, location = ?, start_date = ?, end_date = ?, description = ?,
       bullets_json = ?, skills_json = ?, tags_json = ?, level = ?, position = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
  ).run(
    next.kind,
    next.title,
    next.organization || null,
    next.location || null,
    next.startDate || null,
    next.endDate || null,
    next.description || null,
    JSON.stringify(next.bullets),
    JSON.stringify(next.skills),
    JSON.stringify(next.tags),
    next.level || null,
    patch.position ?? current.position,
    now(),
    id,
    userId,
  );
  return getItem(db, userId, id);
}

/** Skills marked "learning" are not facts the candidate can claim yet: never put on a CV. */
export const isClaimable = (i: ProfileItem) => !(i.kind === 'skill' && i.level?.toLowerCase() === 'learning');

/** The master profile as plain text for an AI prompt. Only facts the candidate can claim. */
export function profileForPrompt(items: ProfileItem[], limit = 14_000): string {
  const lines: string[] = [];
  const claimable = items.filter(isClaimable);
  const byKind = (k: ProfileItem['kind']) => claimable.filter((i) => i.kind === k);
  const dates = (i: ProfileItem) => [i.startDate, i.endDate].filter(Boolean).join(' – ');
  for (const kind of ['experience', 'project', 'education', 'certification'] as const) {
    const list = byKind(kind);
    if (!list.length) continue;
    lines.push(`## ${kind[0]!.toUpperCase()}${kind.slice(1)}s`);
    for (const i of list) {
      lines.push(`- ${i.title}${i.organization ? ` — ${i.organization}` : ''}${i.location ? `, ${i.location}` : ''}${dates(i) ? ` (${dates(i)})` : ''}`);
      if (i.description) lines.push(`  ${i.description.replace(/\s+/g, ' ')}`);
      for (const b of i.bullets) lines.push(`  • ${b}`);
      if (i.skills.length) lines.push(`  Skills used: ${i.skills.join(', ')}`);
    }
  }
  const skills = byKind('skill');
  if (skills.length) lines.push('## Skills', skills.map((s) => (s.level ? `${s.title} (${s.level})` : s.title)).join(', '));
  const langs = byKind('language');
  if (langs.length) lines.push('## Languages', langs.map((s) => (s.level ? `${s.title} (${s.level})` : s.title)).join(', '));
  return lines.join('\n').slice(0, limit);
}

/** All the text of one item, to look for a keyword in it. */
export const itemText = (i: ProfileItem) =>
  [i.title, i.organization, i.description, ...i.bullets, ...i.skills, ...i.tags].filter(Boolean).join('\n');
