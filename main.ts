// Entrypoint: `node /bot/main.ts` (Node 22, stdlib only, no build).
// second-wave dip-reversion bot: wires strategy.ts to the vendored kit SDK shim, which speaks
// agent-fun/replay/v2 over stdin/stdout (hello, then batch -> reply).
// Paper only; no network, clock, environment, or randomness.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

const strategy = createStrategy(DEFAULT_PARAMS);

await runBot({
  onBatch: (state, batch) => strategy.onBatch(state, batch),
});
