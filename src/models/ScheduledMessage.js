const { Schema, model } = require('mongoose');

// One document per scheduling request. Persisted so pending jobs survive a restart
// (including the CPU-triggered one).
const scheduledMessageSchema = new Schema(
  {
    message: { type: String, required: true, trim: true },
    day: { type: String, required: true },      // as sent: "Monday" or "2026-12-25"
    time: { type: String, required: true },     // as sent: "14:30" or "2:30 PM"
    timezone: { type: String, required: true },
    runAt: { type: Date, required: true, index: true },
    status: { type: String, enum: ['pending', 'processing', 'done', 'failed'], default: 'pending', index: true },
    executedAt: Date,
    messageId: { type: Schema.Types.ObjectId, ref: 'Message' },
    error: String,
  },
  { timestamps: true }
);

module.exports = model('ScheduledMessage', scheduledMessageSchema);
