function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const POOLS = {
  win: {
    suave: ['Felicidades, ganaste {profit}. Eres una diva mayor.', 'Ganaste {profit}! La suerte te adora hoy.', 'Cobra, campeon: +{profit}.'],
    picante: ['Felicidades, ganaste {profit}. Eres una divota mayor, que rabia.', 'Ganaste {profit}. No se lo cuentes a nadie, que te lo roban.', 'Ganaste {profit}... suerte de principiante, seguro la gastas en nada.'],
    off: ['Ganaste {profit}.'],
  },
  lose: {
    suave: ['Perdiste {loss}. Ay, que dolor. La proxima es la vencida.', 'Se fueron {loss}. Respira, que es solo un juego.', 'Perdiste {loss}. La casa te manda un abrazo.'],
    picante: ['Perdiste {loss}, ay, perra, perdiste. Que espectaculo tan lindo.', 'Se fueron {loss}. Quien te manda a creerte con suerte?', 'Perdiste {loss}. Ni tu mama te salva de esta.'],
    off: ['Perdiste {loss}.'],
  },
  jackpot: {
    suave: ['JACKPOT! Ganaste {profit}. Eres una leyenda!', 'JACKPOT de {profit}! Hoy compras hasta el barrio.'],
    picante: ['JACKPOT de {profit}! Quien eres y que hiciste con tu vida para merecer esto?', 'JACKPOT! {profit}. Le vendiste el alma a la maquina, confiesa.'],
    off: ['JACKPOT! Ganaste {profit}.'],
  },
  push: {
    suave: ['Empate: te devuelvo tu apuesta.'],
    picante: ['Empate. Ni ganaste ni perdiste, que aburrida.'],
    off: ['Empate: se devuelve tu apuesta.'],
  },
  job: {
    suave: ['Trabajaste de {job} {emoji} y ganaste {amount}{bonus}. Empleado del mes!', 'Hoy fuiste {job} {emoji}: +{amount}{bonus}. Buen trabajo.'],
    picante: ['Trabajaste de {job} {emoji} y ganaste {amount}{bonus}. Ni para el mecato, pero ahi vas.', 'Hoy te toco ser {job} {emoji}: +{amount}{bonus}. Sueña mas alto, mi vida.'],
    off: ['Trabajaste de {job} {emoji} y ganaste {amount}{bonus}.'],
  },
  jobBig: {
    suave: ['Wow! Como {job} {emoji} sacaste {amount}{bonus}. Te luciste!', 'Dia de suerte: {job} {emoji} te pago {amount}{bonus}.'],
    picante: ['Como {job} {emoji} sacaste {amount}{bonus}. Ya quisieras trabajar asi todos los dias.', 'Te pagaron {amount}{bonus} de {job} {emoji}. Que injusticia para los demas, felicidades.'],
    off: ['Trabajaste de {job} {emoji} y ganaste {amount}{bonus}.'],
  },
  robOk: {
    suave: ['Le robaste {amount} a @{victim}. Que sinverguenza, felicidades.', 'Golpe perfecto: {amount} de @{victim} ahora son tuyos.'],
    picante: ['Le quitaste {amount} a @{victim}. Que talento para el delito, mi reina.', 'Le volaste {amount} a @{victim}. Duerme tranquilo, delincuente.'],
    off: ['Robo exitoso: {amount} de @{victim}.'],
  },
  robFail: {
    suave: ['Te pillaron! Pagas {fine} de multa a @{victim}.', 'Fallaste el robo. Le das {fine} a @{victim} por las molestias.'],
    picante: ['Te atraparon, ladron de cuarta! Le pagas {fine} a @{victim}.', 'Robo fallido, que pena ajena. {fine} para @{victim}.'],
    off: ['Robo fallido. Pagas {fine} a @{victim}.'],
  },
};

export function gline(key, mode, vars = {}) {
  const pool = POOLS[key];
  const options = pool[mode] || pool.suave;
  let text = pick(options);
  for (const [name, value] of Object.entries(vars)) {
    text = text.split('{' + name + '}').join(String(value));
  }
  return text;
}
