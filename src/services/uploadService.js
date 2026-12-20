const path = require('path');
const { Worker } = require('worker_threads');

function processFileInWorker(filePath) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, '../workers/uploadWorker.js'), {
      workerData: { filePath, mongoUri: process.env.MONGO_URI },
    });
    let settled = false;
    const done = (fn, val) => { if (!settled) { settled = true; fn(val); } };

    worker.once('message', (msg) => (msg.ok ? done(resolve, msg) : done(reject, new Error(msg.error))));
    worker.once('error', (err) => done(reject, err));
    worker.once('exit', (code) => { if (code !== 0) done(reject, new Error(`Worker exited with code ${code}`)); });
  });
}

module.exports = { processFileInWorker };
