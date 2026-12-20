const os = require('os');
const { EventEmitter } = require('events');

/**
 * Real-time CPU monitor.
 *  mode "process" (default): CPU used by THIS Node process (incl. worker threads),
 *                            as % of one core - same number `top` shows.
 *  mode "system":            CPU used by the whole machine (all cores averaged).
 * Restart rule: usage >= threshold for `consecutiveSamples` samples in a row,
 * ignored during a start-up grace period (booting Node itself uses a lot of CPU).
 */
class CpuMonitor extends EventEmitter {
  constructor() {
    super();
    this.history = [];
    this.timer = null;
    this.latest = null;
  }

  start({
    thresholdPercent = 70,
    intervalMs = 1000,
    consecutiveSamples = 3,
    graceMs = 10000,
    mode = 'process',
    historySize = 60,
    log = false,
    onThreshold = () => {},
  } = {}) {
    this.config = { thresholdPercent, intervalMs, consecutiveSamples, graceMs, mode };
    const startedAt = Date.now();
    let breaches = 0;
    let triggered = false;

    let lastUsage = process.cpuUsage();
    let lastTime = process.hrtime.bigint();
    let lastCpus = os.cpus();

    const sampleProcess = () => {
      const usage = process.cpuUsage();
      const now = process.hrtime.bigint();
      const elapsedUs = Number(now - lastTime) / 1000;
      const usedUs = usage.user - lastUsage.user + (usage.system - lastUsage.system);
      lastUsage = usage;
      lastTime = now;
      return elapsedUs > 0 ? (usedUs / elapsedUs) * 100 : 0;
    };

    const sampleSystem = () => {
      const cpus = os.cpus();
      let idle = 0, total = 0;
      cpus.forEach((c, i) => {
        const prev = lastCpus[i].times;
        const cur = c.times;
        const t = Object.keys(cur).reduce((s, k) => s + (cur[k] - prev[k]), 0);
        idle += cur.idle - prev.idle;
        total += t;
      });
      lastCpus = cpus;
      return total > 0 ? (1 - idle / total) * 100 : 0;
    };

    this.timer = setInterval(() => {
      const cpuPercent = Math.round((mode === 'system' ? sampleSystem() : sampleProcess()) * 10) / 10;
      const inGrace = Date.now() - startedAt < graceMs;

      this.latest = {
        timestamp: new Date().toISOString(),
        cpuPercent,
        mode,
        thresholdPercent,
        inGracePeriod: inGrace,
        memoryMB: Math.round(process.memoryUsage().rss / 1048576),
      };
      this.history.push(this.latest);
      if (this.history.length > historySize) this.history.shift();
      this.emit('sample', this.latest);
      if (log) console.log(`[cpu] ${cpuPercent}%${inGrace ? ' (grace period)' : ''}`);

      if (inGrace || triggered) return;
      breaches = cpuPercent >= thresholdPercent ? breaches + 1 : 0;
      if (breaches >= consecutiveSamples) {
        triggered = true;
        clearInterval(this.timer);
        onThreshold(this.latest);
      }
    }, intervalMs);
    this.timer.unref(); // never keep the process alive just for monitoring
    return this;
  }

  getSnapshot() {
    return { config: this.config, restartCount: Number(process.env.RESTART_COUNT || 0), current: this.latest, history: this.history };
  }

  stop() { clearInterval(this.timer); }
}

module.exports = new CpuMonitor();
