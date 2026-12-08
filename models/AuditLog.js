import mongoose from 'mongoose';

// Append-only record of admin actions. Never store passwords, tokens, or
// unnecessary personal data in `metadata`.
const auditLogSchema = new mongoose.Schema(
  {
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    adminEmail: { type: String, required: true }, // snapshot, survives admin changes
    action: { type: String, required: true, maxlength: 64, index: true },
    resourceType: { type: String, maxlength: 64 },
    resourceId: { type: String, maxlength: 64 },
    metadata: { type: mongoose.Schema.Types.Mixed },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ admin: 1, createdAt: -1 });

// Application-level protection: block updates and deletes through Mongoose.
// Real protection also needs a database user that cannot update/delete this
// collection (see docs/SECURITY notes in AUTH_AND_RBAC.md).
const appendOnly = function (next) {
  next(new Error('Audit logs are append-only'));
};
for (const op of [
  'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace', 'replaceOne',
  'deleteMany', 'findOneAndDelete',
]) {
  auditLogSchema.pre(op, appendOnly);
}
auditLogSchema.pre('deleteOne', { document: true, query: true }, appendOnly);
auditLogSchema.pre('save', function (next) {
  if (!this.isNew) return next(new Error('Audit logs are append-only'));
  next();
});

export default mongoose.model('AuditLog', auditLogSchema);
