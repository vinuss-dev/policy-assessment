const { Schema, model } = require('mongoose');

const agentSchema = new Schema(
  { agentName: { type: String, required: true, unique: true, trim: true } },
  { timestamps: true }
);

module.exports = model('Agent', agentSchema);
