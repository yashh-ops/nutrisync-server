import mongoose from 'mongoose';

// One stored image: where it is served from and the id needed to delete it from Cloudinary.
// A real sub-schema (not a plain object) so Mongoose validates the parts and keeps them typed.
export const imageField = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 500, validate: { validator: (u) => /^https:\/\/[^\s]+$/i.test(u), message: 'Use an https link' } },
    publicId: { type: String, required: true, trim: true, maxlength: 300 },
    width: Number,
    height: Number,
  },
  { _id: false }
);

// What the public API shows: just the address, or null when there is no image.
export const imageUrl = (doc) => doc?.image?.url ?? null;
