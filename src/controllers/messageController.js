const { Message, ScheduledMessage } = require('../models');
const scheduler = require('../services/messageScheduler');
const { computeRunAt, ScheduleError } = require('../utils/scheduleTime');

const DEFAULT_TZ = process.env.TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;

// POST /api/messages/schedule  { message, day, time, timezone? }
exports.scheduleMessage = async (req, res) => {
  try {
    const { message, day, time, timezone = DEFAULT_TZ } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, message: '"message" is required' });
    }
    if (message.length > 1000) return res.status(400).json({ success: false, message: '"message" is too long (max 1000 chars)' });
    if (!day || !time) return res.status(400).json({ success: false, message: '"day" and "time" are required' });

    const runAt = computeRunAt({ day, time, timezone });
    const doc = await scheduler.schedule({ message: message.trim(), day: String(day), time: String(time), timezone, runAt });

    res.status(201).json({
      success: true,
      id: doc._id,
      message: doc.message,
      timezone,
      runAt: doc.runAt.toISOString(),
      status: doc.status,
    });
  } catch (err) {
    if (err instanceof ScheduleError) return res.status(400).json({ success: false, message: err.message });
    res.status(500).json({ success: false, error: err.message });
  }
};

// GET /api/messages/scheduled  -> schedule requests and their status
exports.listScheduled = async (_req, res) => {
  const items = await ScheduledMessage.find().sort({ runAt: 1 }).limit(100).lean();
  res.json({ success: true, count: items.length, items });
};

// GET /api/messages  -> messages that have actually been inserted by the scheduler
exports.listMessages = async (_req, res) => {
  const items = await Message.find().sort({ createdAt: -1 }).limit(100).lean();
  res.json({ success: true, count: items.length, items });
};
