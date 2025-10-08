const Company = require('../models/company'); 
const { Types } = require('mongoose');

async function createCompany(data) {
  const company = new Company(data);
  await company.save();
  return company;
}

async function addBusinessToCompany(companyId, businessData) {
  const company = await Company.findById(companyId);
  if (!company) throw new Error('Company not found');

  company.businessesId.push(businessData);
  await company.save();
  return company.businessesId[company.businessesId.length - 1];
}

module.exports = {
  createCompany,
  addBusinessToCompany
};