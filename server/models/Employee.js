const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    employeeCode: {
      type: String,
      trim: true,
      unique: true,
      sparse: true
    },
    name: {
      type: String,
      required: [true, 'Employee name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: [true, 'Password is required']
    },
    role: {
      type: String,
      enum: ['employee', 'admin'],
      default: 'employee'
    },
    position: {
      type: String,
      default: 'Software Engineer',
      trim: true
    },
    department: {
      type: String,
      default: 'Engineering',
      trim: true
    },
    employmentType: {
      type: String,
      enum: ['Full-Time', 'Part-Time', 'Probationary', 'Contract'],
      default: 'Full-Time'
    },
    status: {
      type: String,
      enum: ['Active', 'On Leave', 'Inactive'],
      default: 'Active'
    },

    // Compensation (Monthly base + cumulative/cutoff attendance & overtime counters)
    monthlySalary: {
      type: Number,
      required: [true, 'Monthly salary is required'],
      min: [0, 'Monthly salary cannot be negative'],
      default: 30000
    },
    daysWorked: {
      type: Number,
      min: [0, 'Days worked cannot be negative'],
      default: 0
    },
    hoursWorked: {
      type: Number,
      min: [0, 'Hours worked cannot be negative'],
      default: 0
    },
    overtimeHours: {
      type: Number,
      min: [0, 'Overtime hours cannot be negative'],
      default: 0
    },
    lwopHours: {
      type: Number,
      min: [0, 'LWOP hours cannot be negative'],
      default: 0
    },

    // Leave Credits & Monthly Usage
    vacationLeavesTotal: {
      type: Number,
      min: [0, 'Vacation leave total cannot be negative'],
      default: 10
    },
    vacationLeavesUsed: {
      type: Number,
      min: [0, 'Vacation leave used cannot be negative'],
      default: 0
    },
    sickLeavesTotal: {
      type: Number,
      min: [0, 'Sick leave total cannot be negative'],
      default: 10
    },
    sickLeavesUsed: {
      type: Number,
      min: [0, 'Sick leave used cannot be negative'],
      default: 0
    },

    // Optional Profile & Benefits Fields
    contactNumber: {
      type: String,
      default: '',
      trim: true
    },
    bio: {
      type: String,
      default: '',
      trim: true
    },
    skills: {
      type: [String],
      default: []
    },
    avatarUrl: {
      type: String,
      default: ''
    },
    allowances: {
      type: Number,
      min: [0, 'Allowances cannot be negative'],
      default: 0
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('Employee', employeeSchema);