const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true, index: true },
    dob: Date,
    address: String,
    phone: String,
    state: String,
    zip: String, // string: some zips look like "27101-3843"
    email: { type: String, lowercase: true, trim: true },
    gender: String,
    userType: String,
  },
  { timestamps: true }
);

module.exports = model('User', userSchema);
