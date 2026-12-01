import { randomInt } from 'node:crypto';
import { now, type Db } from '../../db';
import { hashToken } from '../../lib/crypto';

/**
 * Recovery codes: the way back into an account after a forgotten password, without email.
 * 8 one-time codes are shown once (at sign-up, or when the user makes new ones); only their
 * hashes are stored, in user_tokens with purpose "recovery".
 */
export const RECOVERY_CODE_COUNT = 8;
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // no 0/o, 1/l/i: easy to copy by hand
const NEVER = '9999-12-31T00:00:00.000Z';

/** Case, spaces and dashes don't matter when typing a code. */
const normalize = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '');

function newCode(): string {
  const chars = Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/** Replaces the user's recovery codes with new ones and returns them (the only time they are visible). */
export function issueRecoveryCodes(db: Db, userId: string): string[] {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newCode);
  db.prepare("DELETE FROM user_tokens WHERE user_id = ? AND purpose = 'recovery'").run(userId);
  const insert = db.prepare("INSERT INTO user_tokens (token_hash, user_id, purpose, expires_at, created_at) VALUES (?, ?, 'recovery', ?, ?)");
  for (const c of codes) insert.run(hashToken(`${userId}:${normalize(c)}`), userId, NEVER, now());
  return codes;
}

/** Uses up one recovery code of this user. False if it is wrong or was already used. */
export function useRecoveryCode(db: Db, userId: string, code: string): boolean {
  const hash = hashToken(`${userId}:${normalize(code)}`);
  const res = db
    .prepare("UPDATE user_tokens SET used_at = ? WHERE token_hash = ? AND user_id = ? AND purpose = 'recovery' AND used_at IS NULL")
    .run(now(), hash, userId);
  return res.changes === 1;
}

export function recoveryCodesLeft(db: Db, userId: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM user_tokens WHERE user_id = ? AND purpose = 'recovery' AND used_at IS NULL").get(userId) as { n: number }).n;
}
