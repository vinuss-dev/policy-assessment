const { Worker } = require('worker_threads');
const cpuMonitor = require('../services/cpuMonitor');

// GET /api/cpu  -> current usage + last 60 samples
exports.getCpu = (_req, res) => res.json({ success: true, ...cpuMonitor.getSnapshot() });

// GET /api/cpu/stream -> real-time updates via Server-Sent Events (one event per sample)
exports.streamCpu = (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const send = (sample) => res.write(`data: ${JSON.stringify(sample)}\n\n`);
  if (cpuMonitor.latest) send(cpuMonitor.latest);
  cpuMonitor.on('sample', send);
  req.on('close', () => cpuMonitor.off('sample', send));
};

// POST /api/cpu/stress  {seconds, threads}  -> burns CPU in worker threads so you can
// demo the 70% restart. Workers are used so the event loop (and the monitor) stay responsive.
exports.stress = (req, res) => {
  if (process.env.ENABLE_STRESS_TEST === 'false') {
    return res.status(403).json({ success: false, message: 'Stress test disabled' });
  }
  const seconds = Math.min(Math.max(Number(req.body?.seconds) || 10, 1), 60);
  const threads = Math.min(Math.max(Number(req.body?.threads) || 1, 1), 4);
  for (let i = 0; i < threads; i++) {
    new Worker('const e=Date.now()+require("worker_threads").workerData*1000;while(Date.now()<e){}', {
      eval: true,
      workerData: seconds,
    });
  }
  res.json({ success: true, message: `Burning CPU on ${threads} thread(s) for ${seconds}s` });
};
