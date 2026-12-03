const mongoose = require('mongoose');

const attendanceLogSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: [true, 'Employee ID is required'],
      index: true
    },
    date: {
      type: String, // Stored as YYYY-MM-DD for easy filtering and uniqueness per day
      required: [true, 'Attendance date is required']
    },
    dayType: {
      type: String,
      enum: ['Regular Day', 'Special Holiday', 'Regular Holiday', 'Rest Day'],
      default: 'Regular Day'
    },
    project: {
      type: String,
      default: 'Internal Operations',
      trim: true
    },
    timeIn: {
      type: Date,
      default: null
    },
    timeOut: {
      type: Date,
      default: null
    },
    regularHours: {
      type: Number,
      min: 0,
      default: 0
    },
    otHours: {
      type: Number,
      min: 0,
      default: 0
    },
    leaveType: {
      type: String,
      enum: ['None', 'VL', 'SL', 'Offset'],
      default: 'None'
    },
    leaveHours: {
      type: Number,
      min: 0,
      default: 0
    },
    lwopHours: {
      type: Number,
      min: 0,
      default: 0
    },
    status: {
      type: String,
      enum: ['Present', 'Late', 'Half-Day', 'On Leave', 'Absent'],
      default: 'Present'
    },
    approvalStatus: {
      type: String,
      enum: ['Pending', 'Filed and Approved'],
      default: 'Filed and Approved'
    },
    remarks: {
      type: String,
      default: '',
      trim: true
    }
  },
  {
    timestamps: true
  }
);

// Prevent duplicate attendance rows for the same employee on the same YYYY-MM-DD date
attendanceLogSchema.index({ employeeId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('AttendanceLog', attendanceLogSchema);
