import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import { CONTENT_TYPES } from '../config/contentTypes.js';

// One collection for all managed content; `type` decides which fields matter (rules: config/contentTypes.js).
// Text only: validators reject markup, and the apps render these values as plain text.
const contentItemSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, enum: CONTENT_TYPES, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, trim: true, maxlength: 1500 },
    linkUrl: { type: String, trim: true, maxlength: 500 },
    linkLabel: { type: String, trim: true, maxlength: 40 },
    slot: { type: String, trim: true, maxlength: 30 },
    sortOrder: { type: Number, default: 0, min: 0, max: 1000 },
    image: imageField,
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    startsAt: Date,
    endsAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  {
    timestamps: true,
    toJSON: { transform(doc, ret) { ret.id = ret._id; delete ret._id; delete ret.__v; return ret; } },
  }
);

contentItemSchema.index({ type: 1, status: 1, sortOrder: 1 });
// At most one SEO entry per page.
contentItemSchema.index({ slot: 1 }, { unique: true, partialFilterExpression: { type: 'seo' } });
// One hero per place (landing page, dashboard).
contentItemSchema.index({ type: 1, slot: 1 }, { unique: true, partialFilterExpression: { type: 'hero' } });

export default mongoose.model('ContentItem', contentItemSchema);
