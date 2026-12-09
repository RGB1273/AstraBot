const queues = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function enqueue(jid, task, minGap = 1000, maxGap = 2000) {
  const previous = queues.get(jid) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      await sleep(minGap + Math.floor(Math.random() * (maxGap - minGap)));
      return task();
    });
  queues.set(jid, next);
  return next;
}
