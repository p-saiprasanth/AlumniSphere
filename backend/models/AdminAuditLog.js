const mongoose = require('mongoose');

/**
 * Append-only admin audit log adapted from WebShield's AdminService.audit() concept.
 * Never stores secrets, passwords, tokens, cookies, or full personal profile payloads.
 */
const adminAuditLogSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'USER_ROLE_CHANGED',
        'USER_DELETED',
        'USER_SUSPENDED',
        'USER_UNSUSPENDED',
        'OPPORTUNITY_DELETED',
      ],
      index: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    targetResourceId: {
      type: String,
      default: '',
      maxlength: 64,
    },
    requestId: {
      type: String,
      default: '',
      maxlength: 64,
    },
    summary: {
      type: String,
      default: '',
      maxlength: 240,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

adminAuditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AdminAuditLog', adminAuditLogSchema);
