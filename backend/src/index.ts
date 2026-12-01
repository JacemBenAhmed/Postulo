import { config } from './config';
import { buildApp } from './app';
import { openDb } from './db';

const db = openDb(config.dbPath);
const app = await buildApp({ db, secret: config.secret, version: config.version });

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}
