import fs from 'node:fs';
import path from 'node:path';

export function getPaths(config) {
  const root = path.resolve(config.dataDir);
  const session = path.join(root, 'sessions', config.sessionId);
  const result = {
    root,
    session,
    auth: path.join(session, 'auth'),
    logs: path.join(root, 'logs'),
    temp: path.join(root, 'temp'),
    storage: path.join(root, 'storage'),
    backups: path.join(root, 'backups'),
  };
  for (const dir of Object.values(result)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return result;
}
