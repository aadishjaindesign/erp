const bcrypt = require('bcryptjs');
const settingsRepository = require('../repositories/settingsRepository');
const Settings = require('../models/Settings');
const { sendSuccess } = require('../utils/responseHelper');
const asyncHandler = require('../utils/asyncHandler');
const { BadRequestError } = require('../utils/customErrors');
const notificationService = require('../services/notificationService');

const DEFAULT_FEES_MODULE_PASSWORD = process.env.FEES_MODULE_PASSWORD || '7976451466';

const verifyFeesPasswordValue = async (inputPassword, storedHash) => {
  if (!inputPassword) return false;
  if (storedHash) {
    return bcrypt.compare(String(inputPassword), storedHash);
  }
  return String(inputPassword) === DEFAULT_FEES_MODULE_PASSWORD;
};

/**
 * Settings Controller - Manages reads, modifications, and default configuration fallback logic.
 * Enforces email checks, mobile phone length constraints, unique prefixes, and FY syntax formatting.
 */

const getSettings = asyncHandler(async (req, res) => {
  const settings = await settingsRepository.findOrCreate();
  return sendSuccess(res, 'Settings configuration retrieved', settings, 200);
});

const updateSettings = asyncHandler(async (req, res) => {
  const { institute, fee, receipt, invoice, general } = req.body;

  // 1. Validations: Email check
  if (institute && institute.email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(institute.email)) {
      throw new BadRequestError('Invalid email address format.');
    }
  }

  // 2. Validations: Phone check
  if (institute && institute.mobile) {
    const phoneRegex = /^\d{10}$/;
    if (!phoneRegex.test(institute.mobile)) {
      throw new BadRequestError('Mobile number must be exactly 10 digits.');
    }
  }

  // 3. Validations: Prefixes check (No duplicates)
  if (fee) {
    const { receiptPrefix, invoicePrefix, studentPrefix } = fee;
    if (receiptPrefix && invoicePrefix && receiptPrefix === invoicePrefix) {
      throw new BadRequestError('Receipt prefix and Invoice prefix cannot be identical.');
    }
    if (receiptPrefix && studentPrefix && receiptPrefix === studentPrefix) {
      throw new BadRequestError('Receipt prefix and Student prefix cannot be identical.');
    }
    if (invoicePrefix && studentPrefix && invoicePrefix === studentPrefix) {
      throw new BadRequestError('Invoice prefix and Student prefix cannot be identical.');
    }

    // 4. Financial year validation
    if (fee.financialYear) {
      const fyRegex = /^\d{4}-\d{4}$/;
      if (!fyRegex.test(fee.financialYear)) {
        throw new BadRequestError('Financial Year must follow the format YYYY-YYYY (e.g. 2026-2027).');
      }
    }
  }

  const settings = await settingsRepository.update(req.body);

  // Dynamic Notifications Center Trigger
  const userId = req.user.id || req.user._id;
  await notificationService.create({
    title: 'Settings Updated',
    message: 'Global ERP Billing configurations & parameters were modified by administrator.',
    module: 'System',
    type: 'WARNING',
    priority: 'HIGH',
    targetUser: userId,
    createdBy: userId,
    referenceId: settings._id,
    referenceType: 'Settings',
    actionUrl: '/fees-management?tab=settings'
  });

  return sendSuccess(res, 'Settings updated successfully', settings, 200);
});

const resetSettings = asyncHandler(async (req, res) => {
  const settings = await settingsRepository.reset();

  // Dynamic Notifications Center Trigger
  const userId = req.user.id || req.user._id;
  await notificationService.create({
    title: 'Settings Reset',
    message: 'Global ERP Billing configurations were reset to factory defaults by administrator.',
    module: 'System',
    type: 'ERROR',
    priority: 'CRITICAL',
    targetUser: userId,
    createdBy: userId,
    referenceId: settings._id,
    referenceType: 'Settings',
    actionUrl: '/fees-management?tab=settings'
  });

  return sendSuccess(res, 'Settings reset to original defaults', settings, 200);
});

const verifyFeesModulePassword = asyncHandler(async (req, res) => {
  const { password } = req.body;
  if (!password) {
    return res.status(400).json({ success: false, message: 'Password is required.' });
  }

  let settings = await Settings.findOne({}).select('+fee.modulePasswordHash');
  if (!settings) {
    settings = await settingsRepository.findOrCreate();
  }

  const storedHash = settings?.fee?.modulePasswordHash || '';
  const isValid = await verifyFeesPasswordValue(password, storedHash);

  if (!isValid) {
    return res.status(401).json({ success: false, message: 'Incorrect password. Access denied.' });
  }

  return sendSuccess(res, 'Fees module unlocked', { unlocked: true }, 200);
});

const changeFeesModulePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    throw new BadRequestError('Current password and new password are required.');
  }

  if (String(newPassword).trim().length < 4) {
    throw new BadRequestError('New password must be at least 4 characters long.');
  }

  let settings = await Settings.findOne({}).select('+fee.modulePasswordHash');
  if (!settings) {
    settings = await settingsRepository.findOrCreate();
  }

  const storedHash = settings?.fee?.modulePasswordHash || '';
  const isValid = await verifyFeesPasswordValue(currentPassword, storedHash);

  if (!isValid) {
    return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
  }

  const salt = await bcrypt.genSalt(10);
  const hashed = await bcrypt.hash(String(newPassword), salt);

  settings.fee.modulePasswordHash = hashed;
  await settings.save();

  return sendSuccess(res, 'Fees Management password updated successfully.', { updated: true }, 200);
});

module.exports = {
  getSettings,
  updateSettings,
  resetSettings,
  verifyFeesModulePassword,
  changeFeesModulePassword
};
