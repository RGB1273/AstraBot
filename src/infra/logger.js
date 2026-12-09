import pino from 'pino';

export const log = pino({ level: process.env.LOG_LEVEL || 'info' });
export const baileysLog = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' });
