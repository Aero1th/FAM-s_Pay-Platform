const mongoose = require('mongoose');

const loginAuditSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    role: {
      type: String,
      enum: ['employee', 'admin', 'unknown'],
      default: 'unknown'
    },
    status: {
      type: String,
      enum: ['Success', 'Failed'],
      required: true
    },
    reason: {
      type: String,
      default: 'Authenticated successfully'
    },
    ipAddress: {
      type: String,
      default: 'Unknown'
    },
    userAgent: {
      type: String,
      default: 'Unknown'
    }
  },
  {
    timestamps: true // Automatically adds createdAt (exact login timestamp) and updatedAt
  }
);

module.exports = mongoose.model('LoginAudit', loginAuditSchema);
