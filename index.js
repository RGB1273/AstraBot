import { config } from './src/config.js';
import { log } from './src/infra/logger.js';
import { startConnection } from './src/connection/whatsapp.js';

process.on('unhandledRejection', (err) => log.error({ err }, 'unhandledRejection'));
process.on('uncaughtException', (err) => log.error({ err }, 'uncaughtException'));

log.info({ bot: config.botName, session: config.sessionId }, 'Iniciando');
await startConnection(config);
