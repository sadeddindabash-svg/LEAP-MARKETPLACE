// patch-product-photos: the photo worker, a separate process at the lowest priority, so the shop never waits for it.
// It loads the models once, then improves one photo per message: { id, data (Buffer), rules } -> { id, ok, ...result } | { id, ok: false, error }.
const { improve } = require('./engine');
const { loadModels } = require('./models');

let models = null;
process.on('message', async (msg) => {
  if (!msg || msg.type !== 'improve') return;
  const t = Date.now();
  try {
    if (!models) models = await loadModels();
    const r = await improve(Buffer.from(msg.data), msg.rules, models);
    process.send({ id: msg.id, ok: true, ...r, seconds: (Date.now() - t) / 1000 });
  } catch (err) {
    process.send({ id: msg.id, ok: false, error: String(err && err.message || err).slice(0, 300) });
  }
});
process.send({ type: 'ready' });
