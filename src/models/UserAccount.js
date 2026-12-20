const { Schema, model } = require('mongoose');

const userAccountSchema = new Schema(
  {
    accountName: { type: String, required: true, trim: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  },
  { timestamps: true }
);

module.exports = model('UserAccount', userAccountSchema);
