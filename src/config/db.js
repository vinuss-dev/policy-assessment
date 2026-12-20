const mongoose = require('mongoose');

async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) throw new Error('MONGO_URI is not set. Copy .env.example to .env and fill it in.');
  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = connectDB;
