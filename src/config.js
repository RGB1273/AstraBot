try {
  process.loadEnvFile('.env');
} catch {
  // Sin .env: se usan valores por defecto y variables del sistema
}

export const config = Object.freeze({
  botName: process.env.BOT_NAME || 'AstraBot',
  prefix: process.env.BOT_PREFIX || '#',
  language: process.env.LANGUAGE || 'es',
  timezone: process.env.TIMEZONE || 'UTC',
  dataDir: process.env.DATA_DIR || './data',
  sessionId: process.env.SESSION_ID || 'main',
  pairingNumber: (process.env.PAIRING_NUMBER || '').replace(/D/g, ''),
  maxReconnectAttempts: Number(process.env.MAX_RECONNECT_ATTEMPTS || 10),
});
