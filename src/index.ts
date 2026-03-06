import { env } from './env.js';
import { RealtimeServer } from './ws.js';
import { startNeurosity } from './neurosity.js';

async function main() {
  const server = new RealtimeServer(env.PORT);

  const stop = await startNeurosity(server);

  const shutdown = () => {
    console.log('\n[app] shutting down');
    stop();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('[app] fatal error', error);
  process.exit(1);
});
