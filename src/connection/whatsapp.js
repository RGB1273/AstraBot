import makeWASocket, { useMultiFileAuthState, DisconnectReason } from 'baileys';
import readline from 'node:readline/promises';
import { log, baileysLog } from '../infra/logger.js';
import { getPaths } from '../infra/paths.js';
import { cachedMeta } from '../core/groupcache.js';
import { attachHandler } from '../core/handler.js';
import '../commands/basic.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function askNumber() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Numero de WhatsApp con codigo de pais, solo digitos (ej. 573001234567): ');
  rl.close();
  return answer.replace(/[^0-9]/g, '');
}

async function requestCode(sock, config) {
  const number = config.pairingNumber || (await askNumber());
  if (number.length < 8 || number.length > 15) {
    log.error('Numero invalido. Reinicia y escribe solo digitos con codigo de pais.');
    return;
  }
  try {
    const code = await sock.requestPairingCode(number);
    console.log('');
    console.log('==============================');
    console.log(' CODIGO DE EMPAREJAMIENTO: ' + code);
    console.log('==============================');
    console.log('WhatsApp > Dispositivos vinculados > Vincular dispositivo >');
    console.log('Vincular con el numero de telefono, y escribe el codigo.');
    console.log('');
  } catch (err) {
    log.error({ err }, 'No se pudo pedir el codigo de emparejamiento');
  }
}

export async function startConnection(config) {
  const paths = getPaths(config);
  let attempts = 0;
  let current = null;

  const shutdown = (signal) => {
    log.info({ signal }, 'Cerrando de forma segura');
    try {
      current?.end(undefined);
    } finally {
      process.exit(0);
    }
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  async function connect() {
    const { state, saveCreds } = await useMultiFileAuthState(paths.auth);
    const sock = makeWASocket({ auth: state, logger: baileysLog, cachedGroupMetadata: async (jid) => cachedMeta(jid) });
    current = sock;
    let pairingAsked = false;

    sock.ev.on('creds.update', saveCreds);
    attachHandler(sock, config);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && !sock.authState.creds.registered && !pairingAsked) {
        pairingAsked = true;
        await requestCode(sock, config);
      }

      if (connection === 'open') {
        attempts = 0;
        log.info({ id: sock.user?.id }, 'Conectado a WhatsApp');
      }

      if (connection === 'close') {
        const status = lastDisconnect?.error?.output?.statusCode;
        log.warn({ status }, 'Conexion cerrada');

        if (status === DisconnectReason.loggedOut) {
          log.error('Sesion cerrada desde el telefono. Borra la carpeta ' + paths.auth + ' y vuelve a vincular.');
          process.exit(1);
        }

        if (status === DisconnectReason.restartRequired) {
          await connect();
          return;
        }

        attempts += 1;
        if (attempts > config.maxReconnectAttempts) {
          log.error('Demasiados intentos de reconexion. Deteniendo para proteger la cuenta.');
          process.exit(1);
        }
        const delay = Math.min(2000 * 2 ** (attempts - 1), 60000) + Math.floor(Math.random() * 1000);
        log.info({ attempts, delay }, 'Reconectando con espera');
        await sleep(delay);
        await connect();
      }
    });

    return sock;
  }

  return connect();
}
