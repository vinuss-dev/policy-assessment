// Importing this file registers every model with Mongoose.
// Needed so populate() / $lookup can resolve refs in any process.
module.exports = {
  Agent: require('./Agent'),
  User: require('./User'),
  UserAccount: require('./UserAccount'),
  LOB: require('./LOB'),
  Carrier: require('./Carrier'),
  Policy: require('./Policy'),
  Message: require('./Message'),
  ScheduledMessage: require('./ScheduledMessage'),
};
