const nodeSchedule = require('node-schedule');
const { Message, ScheduledMessage } = require('../models');

const jobs = new Map(); // scheduleId -> node-schedule Job

async function execute(id) {
  // Atomic claim: guarantees the message is inserted exactly once.
  const claimed = await ScheduledMessage.findOneAndUpdate(
    { _id: id, status: 'pending' },
    { status: 'processing' },
    { new: true }
  );
  if (!claimed) return;
  try {
    const saved = await Message.create({
      message: claimed.message,
      scheduledFor: claimed.runAt,
      scheduleId: claimed._id,
    });
    await ScheduledMessage.updateOne({ _id: id }, { status: 'done', executedAt: new Date(), messageId: saved._id });
    console.log(`[scheduler] inserted message ${saved._id} (scheduled for ${claimed.runAt.toISOString()})`);
  } catch (err) {
    await ScheduledMessage.updateOne({ _id: id }, { status: 'failed', error: err.message });
    console.error('[scheduler] failed:', err.message);
  } finally {
    jobs.delete(String(id));
  }
}

function register(doc) {
  const job = nodeSchedule.scheduleJob(doc.runAt, () => execute(doc._id));
  if (job) jobs.set(String(doc._id), job);
  else execute(doc._id); // runAt already passed (e.g. server was down) -> run right away
}

async function schedule({ message, day, time, timezone, runAt }) {
  const doc = await ScheduledMessage.create({ message, day, time, timezone, runAt });
  register(doc);
  return doc;
}

// Call on startup: re-create timers for everything that is still pending.
async function loadPending() {
  await ScheduledMessage.updateMany({ status: 'processing' }, { status: 'pending' }); // crashed mid-insert
  const pending = await ScheduledMessage.find({ status: 'pending' });
  pending.forEach(register);
  console.log(`[scheduler] restored ${pending.length} pending message(s)`);
}

module.exports = { schedule, loadPending, execute };
