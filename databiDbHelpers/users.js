const User = require('../models/users'); 
const bcrypt = require('bcrypt');

User.methods.setPassword = async function (plain) {
  this.passwordHash = await bcrypt.hash(plain, SALT_ROUNDS);
};

User.methods.verifyPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};