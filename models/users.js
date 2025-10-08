const { Schema, model, Types } = require('mongoose');
const bcrypt = require('bcrypt');

// número de rondas de salting para bcrypt
const SALT_ROUNDS = 12; 

const UserSchema = new Schema({
  companyId: { type: Types.ObjectId, ref: 'Company', required: true, index: true },
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, index: true },
  passwordHash: { type: String, required: true },
  roles: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date },
  logingTries: { type: Number, default: 0 }
});


UserSchema.index({ companyId: 1, email: 1 }, { unique: true });

module.exports = model('User', UserSchema);