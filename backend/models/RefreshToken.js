const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    familyId: {
      type: String,
      required: true,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      default: null,
    },
    replacedByTokenHash: {
      type: String,
      default: null,
    },
    rememberMe: {
      type: Boolean,
      default: true,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 200,
    },
    ip: {
      type: String,
      default: '',
      maxlength: 64,
    },
  },
  { timestamps: true }
);

// Automatically remove expired refresh token records from MongoDB
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);
