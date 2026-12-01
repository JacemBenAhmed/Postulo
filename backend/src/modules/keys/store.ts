import { AI_PROVIDERS, type AiProviderId, type ApiKeyInfo, type KeyStatus } from '../../contracts';
import { now, type Db } from '../../db';
import type { KeyEvent } from '../../lib/ai-client';
import { open, seal } from '../../lib/crypto';

interface KeyRow {
  provider: AiProviderId;
  ciphertext: Uint8Array;
  iv: Uint8Array;
  tag: Uint8Array;
  last4: string;
  status: KeyStatus;
  status_message: string | null;
  checked_at: string | null;
  updated_at: string;
}

const aad = (userId: string, provider: AiProviderId) => `${userId}:${provider}`;

/** Encrypted per-user API keys. Plaintext keys exist only in memory, during one AI call. */
export class KeyStore {
  constructor(
    private db: Db,
    private secret: Buffer,
  ) {}

  list(userId: string): ApiKeyInfo[] {
    const rows = this.db
      .prepare('SELECT * FROM api_keys WHERE user_id = ? ORDER BY provider')
      .all(userId) as unknown as KeyRow[];
    return rows.map((r) => ({
      provider: r.provider,
      last4: r.last4,
      status: r.status,
      statusMessage: r.status_message,
      checkedAt: r.checked_at,
      updatedAt: r.updated_at,
    }));
  }

  info(userId: string, provider: AiProviderId) {
    return this.list(userId).find((k) => k.provider === provider) as ApiKeyInfo;
  }

  save(userId: string, provider: AiProviderId, key: string, status: KeyStatus, message: string | null) {
    const sealed = seal(this.secret, key, aad(userId, provider));
    const ts = now();
    this.db
      .prepare(
        `INSERT INTO api_keys (user_id, provider, ciphertext, iv, tag, last4, status, status_message, checked_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, provider) DO UPDATE SET
           ciphertext = excluded.ciphertext, iv = excluded.iv, tag = excluded.tag, last4 = excluded.last4,
           status = excluded.status, status_message = excluded.status_message,
           checked_at = excluded.checked_at, updated_at = excluded.updated_at`,
      )
      .run(userId, provider, sealed.ciphertext, sealed.iv, sealed.tag, key.slice(-4), status, message, status === 'unchecked' ? null : ts, ts);
  }

  remove(userId: string, provider: AiProviderId) {
    this.db.prepare('DELETE FROM api_keys WHERE user_id = ? AND provider = ?').run(userId, provider);
  }

  setStatus(userId: string, provider: AiProviderId, status: KeyStatus, message: string | null) {
    this.db
      .prepare('UPDATE api_keys SET status = ?, status_message = ?, checked_at = ? WHERE user_id = ? AND provider = ?')
      .run(status, message, now(), userId, provider);
  }

  get(userId: string, provider: AiProviderId): string | null {
    const r = this.db
      .prepare('SELECT ciphertext, iv, tag FROM api_keys WHERE user_id = ? AND provider = ?')
      .get(userId, provider) as Pick<KeyRow, 'ciphertext' | 'iv' | 'tag'> | undefined;
    if (!r) return null;
    try {
      return open(
        this.secret,
        { ciphertext: Buffer.from(r.ciphertext), iv: Buffer.from(r.iv), tag: Buffer.from(r.tag) },
        aad(userId, provider),
      );
    } catch {
      // Secret changed since the key was saved: the user has to enter it again.
      this.setStatus(userId, provider, 'invalid', 'This key can no longer be read on the server. Enter it again.');
      return null;
    }
  }

  /** The user's decrypted keys, to send to the ai-service for one request. */
  keysFor(userId: string): Partial<Record<AiProviderId, string>> {
    const keys: Partial<Record<AiProviderId, string>> = {};
    for (const p of AI_PROVIDERS) {
      const k = this.get(userId, p);
      if (k) keys[p] = k;
    }
    return keys;
  }

  /** Store what the ai-service learned: a key turned invalid / limited, or works again. */
  applyEvents(userId: string, events: KeyEvent[], feature = 'other') {
    const ts = now();
    const log = this.db.prepare('INSERT INTO ai_usage (user_id, provider, feature, ok, created_at) VALUES (?, ?, ?, ?, ?)');
    for (const e of events) log.run(userId, e.provider, feature, e.status === 'valid' ? 1 : 0, ts);
    for (const e of events) {
      const row = this.db
        .prepare('SELECT status FROM api_keys WHERE user_id = ? AND provider = ?')
        .get(userId, e.provider) as { status: KeyStatus } | undefined;
      if (!row) continue;
      if (e.status === 'valid' && row.status === 'valid') continue; // nothing new
      this.setStatus(userId, e.provider, e.status, e.message);
    }
  }

  /** Callback for callAi's onKeyEvents that also records which feature used the AI. */
  track(userId: string, feature: string) {
    return (events: KeyEvent[]) => this.applyEvents(userId, events, feature);
  }
}
