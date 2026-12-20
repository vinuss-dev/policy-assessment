require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
require('./models'); // register ALL models once
const cpuMonitor = require('./services/cpuMonitor');
const scheduler = require('./services/messageScheduler');
const { RESTART_EXIT_CODE } = require('./config/constants');

const PORT = process.env.PORT || 3000;
let server;
let shuttingDown = false;

async function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  setTimeout(() => process.exit(code), 5000).unref(); // hard stop if something hangs
  try {
    await new Promise((resolve) => (server ? (server.close(resolve), server.closeAllConnections()) : resolve()));
    await mongoose.disconnect();
  } catch (_) { /* ignore */ }
  process.exit(code);
}

function startCpuMonitor() {
  cpuMonitor.start({
    thresholdPercent: Number(process.env.CPU_THRESHOLD || 70),
    intervalMs: Number(process.env.CPU_INTERVAL_MS || 1000),
    consecutiveSamples: Number(process.env.CPU_CONSECUTIVE_SAMPLES || 3),
    graceMs: Number(process.env.CPU_GRACE_MS || 10000),
    mode: process.env.CPU_MODE || 'process',
    log: process.env.CPU_LOG === 'true',
    onThreshold: (sample) => {
      console.warn(`[cpu] ${sample.cpuPercent}% >= ${sample.thresholdPercent}% -> restarting server`);
      if (!process.env.SUPERVISED) {
        console.warn('[cpu] not running under the supervisor, so the server will only stop. Use "npm start" / "npm run dev".');
      }
      shutdown(RESTART_EXIT_CODE);
    },
  });
}

(async () => {
  try {
    await connectDB();
    console.log('MongoDB Atlas connected');
    await scheduler.loadPending();
    server = app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}` + (process.env.RESTART_COUNT > 0 ? ` (restart #${process.env.RESTART_COUNT})` : ''));
      startCpuMonitor();
    });
  } catch (err) {
    console.error('Failed to start:', err.message);
    process.exit(1);
  }
})();

['SIGINT', 'SIGTERM'].forEach((sig) => process.on(sig, () => shutdown(0)));
