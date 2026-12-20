const { Schema, model } = require('mongoose');

const policySchema = new Schema(
  {
    policyNumber: { type: String, required: true, unique: true, trim: true },
    policyStartDate: Date,
    policyEndDate: Date,
    policyCategory: { type: Schema.Types.ObjectId, ref: 'LOB', index: true },   // LOB collection id
    company: { type: Schema.Types.ObjectId, ref: 'Carrier', index: true },       // Carrier collection id
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    agentId: { type: Schema.Types.ObjectId, ref: 'Agent' }, // extra link so Agent isn't orphaned
  },
  { timestamps: true }
);

module.exports = model('Policy', policySchema);
