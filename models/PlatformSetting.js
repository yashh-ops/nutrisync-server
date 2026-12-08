import mongoose from 'mongoose';
import { SETTING_KEYS } from '../config/platformSettings.js';

// One row per setting that has been changed from its default. Defaults live in config/platformSettings.js.
const platformSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, enum: SETTING_KEYS },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true }
);

export default mongoose.model('PlatformSetting', platformSettingSchema);
