import PlatformSetting from '../models/PlatformSetting.js';
import { SETTING_KEYS, validateSettingValue } from '../config/platformSettings.js';
import { recordAudit } from '../services/auditService.js';
import { clearSettingsCache, describeSettings, getAllSettings, getPublicSettings } from '../services/settingsService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export const listSettings = asyncHandler(async (req, res) => sendSuccess(res, { settings: await describeSettings() }));

export const updateSetting = asyncHandler(async (req, res) => {
  const { key } = req.params;
  if (!SETTING_KEYS.includes(key)) throw new AppError(404, 'Setting not found.', 'NOT_FOUND');
  let value;
  try {
    value = validateSettingValue(key, req.body.value);
  } catch (error) {
    throw new AppError(422, error.message, 'VALIDATION_ERROR', [{ field: 'value', message: error.message }]);
  }

  const before = (await getAllSettings())[key];
  await PlatformSetting.findOneAndUpdate({ key }, { $set: { value, updatedBy: req.admin._id } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  clearSettingsCache();
  await recordAudit({ actor: req.admin, req, action: 'settings.update', resourceType: 'Setting', resourceId: key, metadata: { key, from: before, to: value } });
  sendSuccess(res, { settings: await describeSettings() }, 'Setting saved');
});

export const publicSettings = asyncHandler(async (req, res) => sendSuccess(res, await getPublicSettings()));
