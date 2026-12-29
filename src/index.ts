import { routerApp, Server, type ServerOptions } from '@/app';
import envs from './config/envs';
import { AuthService } from './modules/auth';
import { checkConnection } from './shared/db';

(async () => {
  main();
})();

async function main() {
  const options: ServerOptions = {
    port: envs.PORT,
    router: routerApp(),
  };

  await checkConnection();
  await new AuthService().bootstrapSuperadmin();
  const app = new Server(options);

  app.run();
}
