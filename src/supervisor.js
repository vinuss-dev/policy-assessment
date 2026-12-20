/**
 * Tiny process supervisor (no PM2 needed).
 * Starts src/server.js as a child process and starts it again whenever the child
 * exits with RESTART_EXIT_CODE (the CPU monitor does this at >= 70% CPU).
 * Any other exit code (crash, Ctrl+C) stops the supervisor too.
 */
const { fork } = require('child_process');
const path = require('path');
const { RESTART_EXIT_CODE } = require('./config/constants');

const entry = process.env.SERVER_ENTRY || path.join(__dirname, 'server.js');
let restartCount = 0;
let child = null;
let stopping = false;

function start() {
  child = fork(entry, [], {
    env: { ...process.env, SUPERVISED: '1', RESTART_COUNT: String(restartCount) },
  });

  child.on('exit', (code, signal) => {
    child = null;
    if (!stopping && code === RESTART_EXIT_CODE) {
      restartCount++;
      console.log(`[supervisor] server asked for a restart (#${restartCount}). Restarting in 1s...`);
      setTimeout(start, 1000);
    } else {
      console.log(`[supervisor] server exited (code=${code}, signal=${signal}). Supervisor stopping.`);
      process.exit(code === null ? 0 : code);
    }
  });
}

['SIGINT', 'SIGTERM'].forEach((sig) =>
  process.on(sig, () => {
    stopping = true;
    if (child) child.kill(sig);
    else process.exit(0);
  })
);

console.log(`[supervisor] starting ${path.basename(entry)}`);
start();
