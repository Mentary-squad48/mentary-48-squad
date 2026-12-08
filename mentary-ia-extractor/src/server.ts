import 'dotenv/config';
import { app } from './app.js';
import { prisma } from './lib/prisma.js';
import { startExtractionWorker, stopExtractionWorker } from './services/extraction-queue.service.js';

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser um número entre 1 e 65535.');
}

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`API Mentary disponível na porta ${port}`);
  startExtractionWorker();
});

let shutdownPromise: Promise<void> | undefined;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (shutdownPromise) return;
    const serverClosed = new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    shutdownPromise = Promise.all([serverClosed, stopExtractionWorker()])
      .then(() => prisma.$disconnect())
      .then(() => { process.exit(0); })
      .catch((error: unknown) => {
        console.error('Falha ao encerrar a API:', error);
        process.exit(1);
      });
  });
}
