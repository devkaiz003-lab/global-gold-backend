import { app } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/database.js';

const server = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`Global Gold Market API listening on port ${env.PORT}`);
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received; shutting down`);

  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();

  server.close(async (error) => {
    try {
      await pool?.end();
      if (error) {
        console.error('HTTP server shutdown error:', error.message);
        process.exitCode = 1;
      }
    } catch (dbError) {
      console.error('Database pool shutdown error:', dbError.message);
      process.exitCode = 1;
    } finally {
      clearTimeout(forceExit);
      process.exit();
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
