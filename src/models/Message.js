const { Schema, model } = require('mongoose');

// The row that gets inserted at the scheduled day & time.
const messageSchema = new Schema(
  {
    message: { type: String, required: true },
    scheduledFor: { type: Date, required: true },
    scheduleId: { type: Schema.Types.ObjectId, ref: 'ScheduledMessage' },
  },
  { timestamps: true } // createdAt = the moment it was really inserted
);

module.exports = model('Message', messageSchema);
