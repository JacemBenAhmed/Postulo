/**
 * Admin: set a new password for a user who lost both their password and their recovery codes.
 *   npm run reset-password -- user@example.com
 * Prints a random temporary password and logs the user out everywhere. Tell them to change it
 * (Settings → Account) and to make new recovery codes.
 */
import { randomBytes } from 'node:crypto';
import { config } from '../src/config';
import { openDb } from '../src/db';
import { hashPassword } from '../src/lib/crypto';

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error('Usage: npm run reset-password -- user@example.com');
  process.exit(1);
}
const db = openDb(config.dbPath);
const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
if (!user) {
  console.error(`No account for ${email}.`);
  process.exit(1);
}
const password = randomBytes(9).toString('base64url');
db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(password), user.id);
db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
db.close();
console.log(`Temporary password for ${email}: ${password}`);
