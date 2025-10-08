const ExternalDB = require('../models/externalDB'); 

async function createExternalDB(data) {
  const externalDB = new ExternalDB(data);
  await externalDB.save();
  return externalDB;
}

module.exports = {
  createExternalDB
};