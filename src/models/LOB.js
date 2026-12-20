const { Schema, model } = require('mongoose');

// Policy Category (Line of Business)
const lobSchema = new Schema(
  { categoryName: { type: String, required: true, unique: true, trim: true } },
  { timestamps: true }
);

module.exports = model('LOB', lobSchema);
