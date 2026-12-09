function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

const POOLS = {
  work: {
    suave: ['Trabajaste y ganaste {amount}{bonus}. Un empleado ejemplar, felicidades.', 'Sudaste la gota gorda: {amount}{bonus}. Te lo ganaste, campeon.', 'Cobraste {amount}{bonus}. Dicen que el trabajo dignifica, y tambien paga.'],
    picante: ['Trabajaste y ganaste {amount}{bonus}. Nadie lo noto, pero bueno, aplaudamos.', 'Te dieron {amount}{bonus}. Con eso no alcanza ni para el mecato, pero ahi vas.', 'Ganaste {amount}{bonus}. Trabajas mas duro que la ley, y cobras igual de poco.'],
    off: ['Trabajaste y ganaste {amount}{bonus}.'],
  },
  daily: {
    suave: ['Recompensa diaria: {amount}{bonus}. Vuelve manana, no te me pierdas.', 'Reclamaste {amount}{bonus}. Constancia pura, felicidades.'],
    picante: ['Tu limosna diaria: {amount}{bonus}. Gasta con juicio, que se nota que no tienes.', 'Reclamaste {amount}{bonus}. Mira tu, puntual para lo que conviene.'],
    off: ['Recompensa diaria: {amount}{bonus}.'],
  },
  wait: {
    suave: ['Todavia no. Vuelve en {left}.', 'Calma, ansioso. Faltan {left}.'],
    picante: ['Quieta, desesperada. Faltan {left}.', 'Ni lo sueñes todavia. Vuelve en {left}.'],
    off: ['Debes esperar {left}.'],
  },
  nomoney: {
    suave: ['Te faltan {missing} para eso. Sigue soñando bonito.', 'Tu billetera dice que no, te faltan {missing}.'],
    picante: ['Estas mas pelado que rodilla de gallina. Te faltan {missing}.', 'Con ese saldo ni la sombra compras. Te faltan {missing}.'],
    off: ['No te alcanza. Te faltan {missing}.'],
  },
  buy: {
    suave: ['Felicidades, compraste a {pet} por {price}. Que lo disfrutes!', 'Ya es tuyo: {pet}. Costo {price} y vale cada peso.'],
    picante: ['Compraste a {pet} por {price}. Gastando lo que no tienes, como siempre.', 'Ya es tuyo {pet}. {price} menos en tu bolsillo, que dolor tan bonito.'],
    off: ['Compraste a {pet} por {price}.'],
  },
  newLow: {
    suave: ['Salio {pet} ({rarity}). Humilde pero tuyo, felicidades.', 'Te toco {pet} ({rarity}). Todos empezamos por algun lado.'],
    picante: ['Salio {pet} ({rarity}). Que suerte tan pobre, mi vida.', 'Te toco {pet} ({rarity}). Hasta la mama la mira con pena.'],
    off: ['Obtuviste a {pet} ({rarity}).'],
  },
  newMid: {
    suave: ['Wow, salio {pet} ({rarity})! Se nota que tienes el cielo comprado.', 'Mira nada mas: {pet} ({rarity}). Felicidades!'],
    picante: ['Salio {pet} ({rarity})! No te lo mereces, pero que se le va a hacer.', 'Te toco {pet} ({rarity}). La suerte de principiante existe, que rabia.'],
    off: ['Obtuviste a {pet} ({rarity}).'],
  },
  newHigh: {
    suave: ['ALERTA: {pet} ({rarity})! Eres una diva mayor, felicidades.', 'Increible, salio {pet} ({rarity}). Hoy es tu dia de suerte!'],
    picante: ['PERRA, salio {pet} ({rarity})! Quien te dio permiso de tener tanta suerte?', 'Salio {pet} ({rarity}). Eres una diva mayor y yo, tu fan numero uno envidiosa.'],
    off: ['Obtuviste a {pet} ({rarity}).'],
  },
  dup: {
    suave: ['Ya tenias a {pet}. Te devuelvo {refund}.', 'Repetida: {pet}. Recibes {refund} de vuelta.'],
    picante: ['Otra vez {pet}? Mal gusto repetir. Toma {refund} y reflexiona.', 'Ya tenias a {pet}, bobita. Te devuelvo {refund}.'],
    off: ['Repetida: {pet}. Recibes {refund}.'],
  },
};

export function line(key, mode, vars = {}) {
  const pool = POOLS[key];
  const options = pool[mode] || pool.suave;
  let text = pick(options);
  for (const [name, value] of Object.entries(vars)) {
    text = text.split('{' + name + '}').join(String(value));
  }
  return text;
}
