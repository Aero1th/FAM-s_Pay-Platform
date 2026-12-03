require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const Employee = require('./models/Employee');
const Complaint = require('./models/Complaint');
const PayAdjustment = require('./models/PayAdjustment');
const LoginAudit = require('./models/LoginAudit');
const AttendanceLog = require('./models/AttendanceLog');

const app = express();
app.use(express.json());
app.use(cors());

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/famspay';
const JWT_SECRET = process.env.JWT_SECRET || 'famspay_super_secret_key';

mongoose.connect(MONGO_URI)
  .then(() => console.log('🟢 MongoDB Connected Successfully'))
  .catch((err) => console.error('🔴 MongoDB Connection Error:', err));

// Helper middleware to verify JWT and extract user info
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied. No token provided.' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
};

// --- AUTH ROUTES ---

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, position, department, role, adminToken } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const requestedRole = role === 'admin' ? 'admin' : 'employee';

    if (requestedRole === 'admin') {
      const expectedToken = process.env.ADMIN_REGISTER_TOKEN;
      if (!expectedToken || !adminToken || adminToken.trim() !== expectedToken) {
        return res.status(403).json({
          message: 'Invalid or missing Admin Registration Token.'
        });
      }
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await Employee.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'Email is already registered.' });
    }

    const employeeCount = await Employee.countDocuments();
    const employeeCode = `EMP-${1001 + employeeCount}-${Math.floor(10 + Math.random() * 90)}`;

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await Employee.create({
      employeeCode,
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: requestedRole,
      position: position?.trim() || (requestedRole === 'admin' ? 'HR & Payroll Administrator' : 'Software Engineer'),
      department: department?.trim() || (requestedRole === 'admin' ? 'Human Resources' : 'Engineering'),
      monthlySalary: requestedRole === 'admin' ? 45000 : 35000,
      daysWorked: 0,
      hoursWorked: 0,
      overtimeHours: 0,
      lwopHours: 0,
      vacationLeavesTotal: 10,
      vacationLeavesUsed: 0,
      sickLeavesTotal: 10,
      sickLeavesUsed: 0,
      status: 'Active'
    });

    const token = jwt.sign(
      { id: newUser._id, role: newUser.role, email: newUser.email },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    const userObj = newUser.toObject();
    delete userObj.password;

    return res.status(201).json({ token, user: userObj });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ message: 'Server error during registration.' });
  }
});

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const normalizedEmail = (req.body.email || '').toLowerCase().trim();
  const { password } = req.body;
  const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'Unknown';
  const userAgent = req.headers['user-agent'] || 'Unknown';

  try {
    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await Employee.findOne({
      email: { $regex: `^${escapedEmail}$`, $options: 'i' }
    });

    if (!user) {
      await LoginAudit.create({
        email: normalizedEmail || 'empty',
        role: 'unknown',
        status: 'Failed',
        reason: 'Account not found',
        ipAddress,
        userAgent
      });
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      await LoginAudit.create({
        employeeId: user._id,
        email: user.email,
        role: user.role,
        status: 'Failed',
        reason: 'Incorrect password',
        ipAddress,
        userAgent
      });
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    await LoginAudit.create({
      employeeId: user._id,
      email: user.email,
      role: user.role,
      status: 'Success',
      reason: 'Authenticated successfully',
      ipAddress,
      userAgent
    });

    const token = jwt.sign(
      { id: user._id, role: user.role, email: user.email },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    const userObj = user.toObject();
    delete userObj.password;

    return res.json({ token, user: userObj });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ message: 'Server error during login.' });
  }
});

// GET /api/admin/login-audits (Admin only)
app.get('/api/admin/login-audits', verifyToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  try {
    const logs = await LoginAudit.find()
      .populate('employeeId', 'name employeeCode position department')
      .sort({ createdAt: -1 })
      .limit(100);
    return res.json(logs);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load login audits.' });
  }
});

// --- EMPLOYEE & PROFILE ROUTES ---

app.get('/api/employees', async (req, res) => {
  try {
    const employees = await Employee.find().select('-password').sort({ createdAt: -1 });
    res.json(employees);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/employees', async (req, res) => {
  try {
    const hashedPassword = await bcrypt.hash(req.body.password || 'default123', 10);
    const newEmployee = new Employee({ ...req.body, password: hashedPassword });
    const saved = await newEmployee.save();
    const obj = saved.toObject();
    delete obj.password;
    res.status(201).json(obj);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/employees/:id', async (req, res) => {
  try {
    const updated = await Employee.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    ).select('-password');
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/employees/:id', async (req, res) => {
  try {
    await Employee.findByIdAndDelete(req.params.id);
    res.json({ message: 'Employee deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- COMPLAINTS & REVIEWS ROUTES ---

app.get('/api/complaints', verifyToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: HR Admin access required.' });
    }

    const complaints = await Complaint.find().sort({ createdAt: -1 });
    const sanitized = complaints.map((item) => {
      const obj = item.toObject();
      if (obj.isAnonymous) {
        obj.authorName = 'Anonymous Employee';
      }
      return obj;
    });
    res.json(sanitized);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/complaints', async (req, res) => {
  try {
    const { employeeId, authorName, isAnonymous, category, subject, message } = req.body;
    const newComplaint = new Complaint({
      employeeId,
      authorName,
      isAnonymous: Boolean(isAnonymous),
      category,
      subject,
      message
    });
    const saved = await newComplaint.save();
    const obj = saved.toObject();
    if (obj.isAnonymous) {
      obj.authorName = 'Anonymous Employee';
    }
    res.status(201).json(obj);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/complaints/:id', async (req, res) => {
  try {
    const { status, adminResponse } = req.body;
    const updated = await Complaint.findByIdAndUpdate(
      req.params.id,
      { status, adminResponse },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Complaint not found' });
    const obj = updated.toObject();
    if (obj.isAnonymous) {
      obj.authorName = 'Anonymous Employee';
    }
    res.json(obj);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// --- ATTENDANCE & TIME CLOCK ROUTES (PHASE 2) ---

const getTodayDateKey = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// GET today's attendance & recent logs for current user (or specific employeeId for admin)
app.get('/api/attendance/me', verifyToken, async (req, res) => {
  try {
    const targetId =
      req.user.role === 'admin' && req.query.employeeId
        ? req.query.employeeId
        : req.user.id;

    const today = getTodayDateKey();
    const todayLog = await AttendanceLog.findOne({ employeeId: targetId, date: today });
    const logs = await AttendanceLog.find({ employeeId: targetId })
      .sort({ date: -1, createdAt: -1 })
      .limit(30);

    return res.json({ todayLog, logs });
  } catch (err) {
    console.error('Fetch attendance error:', err);
    return res.status(500).json({ message: 'Failed to load attendance logs.' });
  }
});

// GET pending attendance logs (Admin only)
app.get('/api/attendance/pending', verifyToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  try {
    const logs = await AttendanceLog.find({ approvalStatus: 'Pending' })
      .populate('employeeId', 'name email employeeCode department position')
      .sort({ date: -1, createdAt: -1 });
    return res.json(logs);
  } catch (err) {
    console.error('Fetch pending attendance error:', err);
    return res.status(500).json({ message: 'Failed to load pending attendance logs.' });
  }
});

// PUT approve or reject a pending attendance log (Admin only)
app.put('/api/attendance/:id/approval', verifyToken, async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required.' });
  }
  try {
    const { action } = req.body; // 'approve' | 'reject'
    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ message: 'Action must be "approve" or "reject".' });
    }

    const logDoc = await AttendanceLog.findById(req.params.id);
    if (!logDoc) {
      return res.status(404).json({ message: 'Attendance log not found.' });
    }

    if (action === 'approve') {
      logDoc.approvalStatus = 'Filed and Approved';
      await logDoc.save();
      return res.json({ message: 'Attendance log approved.', log: logDoc });
    }

    // If rejected, reverse any hours/days previously synced from this entry onto Employee
    const employee = await Employee.findById(logDoc.employeeId);
    if (employee && logDoc.timeIn && logDoc.timeOut) {
      employee.daysWorked = Math.max(0, Number(employee.daysWorked || 0) - 1);
      employee.hoursWorked = Math.max(
        0,
        Number((Number(employee.hoursWorked || 0) - Number(logDoc.regularHours || 0)).toFixed(2))
      );
      employee.overtimeHours = Math.max(
        0,
        Number((Number(employee.overtimeHours || 0) - Number(logDoc.otHours || 0)).toFixed(2))
      );
      employee.lwopHours = Math.max(
        0,
        Number((Number(employee.lwopHours || 0) - Number(logDoc.lwopHours || 0)).toFixed(2))
      );
      await employee.save();
    }

    await AttendanceLog.findByIdAndDelete(logDoc._id);
    return res.json({ message: 'Attendance log rejected and removed.', deletedId: logDoc._id });
  } catch (err) {
    console.error('Approval update error:', err);
    return res.status(500).json({ message: 'Failed to update attendance approval.' });
  }
});

// POST Time-In
app.post('/api/attendance/time-in', verifyToken, async (req, res) => {
  try {
    const employeeId = req.user.id;
    const today = getTodayDateKey();
    const now = new Date();

    const existing = await AttendanceLog.findOne({ employeeId, date: today });
    if (existing && existing.timeIn) {
      return res.status(400).json({ message: 'You have already timed in today.' });
    }

    const minutesSinceMidnight = now.getHours() * 60 + now.getMinutes();
    const isLate = minutesSinceMidnight > 9 * 60 + 15;

    const logDoc = existing || new AttendanceLog({ employeeId, date: today });
    logDoc.dayType = req.body.dayType || logDoc.dayType || 'Regular Day';
    logDoc.project = req.body.project?.trim() || logDoc.project || 'Internal Operations';
    logDoc.remarks = req.body.remarks?.trim() || logDoc.remarks || '';
    logDoc.timeIn = now;
    logDoc.status = isLate ? 'Late' : 'Present';

    await logDoc.save();
    return res.status(201).json({ message: 'Time-in recorded.', log: logDoc });
  } catch (err) {
    console.error('Time-in error:', err);
    return res.status(500).json({ message: 'Server error during time-in.' });
  }
});

// POST Time-Out (Auto-OT & Auto-LWOP calculation)
app.post('/api/attendance/time-out', verifyToken, async (req, res) => {
  try {
    const employeeId = req.user.id;
    const today = getTodayDateKey();
    const now = new Date();

    const logDoc = await AttendanceLog.findOne({ employeeId, date: today });
    if (!logDoc || !logDoc.timeIn) {
      return res.status(400).json({ message: 'You need to Time-In before timing out.' });
    }
    if (logDoc.timeOut) {
      return res.status(400).json({ message: 'You have already timed out today.' });
    }

    logDoc.timeOut = now;
    if (req.body.remarks?.trim()) {
      logDoc.remarks = req.body.remarks.trim();
    }

    const diffHours = Math.max(0, (now.getTime() - new Date(logDoc.timeIn).getTime()) / (1000 * 60 * 60));
    const roundedTotal = Number(diffHours.toFixed(2));

    const standardShiftHours = 8;
    const regularHours = Number(Math.min(standardShiftHours, roundedTotal).toFixed(2));
    const otHours =
      roundedTotal > standardShiftHours
        ? Number((roundedTotal - standardShiftHours).toFixed(2))
        : 0;
    const lwopHours =
      roundedTotal < standardShiftHours && logDoc.leaveType === 'None'
        ? Number((standardShiftHours - roundedTotal).toFixed(2))
        : 0;

    if (roundedTotal < 4 && logDoc.leaveType === 'None') {
      logDoc.status = 'Half-Day';
    }

    logDoc.regularHours = regularHours;
    logDoc.otHours = otHours;
    logDoc.lwopHours = lwopHours;
    await logDoc.save();

    const employee = await Employee.findById(employeeId);
    if (employee) {
      employee.daysWorked = Number(employee.daysWorked || 0) + 1;
      employee.hoursWorked = Number((Number(employee.hoursWorked || 0) + regularHours).toFixed(2));
      employee.overtimeHours = Number((Number(employee.overtimeHours || 0) + otHours).toFixed(2));
      employee.lwopHours = Number((Number(employee.lwopHours || 0) + lwopHours).toFixed(2));
      await employee.save();
    }

    const updatedUser = employee ? employee.toObject() : null;
    if (updatedUser) delete updatedUser.password;

    return res.json({
      message: `Time-out recorded (${regularHours}h reg, ${otHours}h OT, ${lwopHours}h LWOP).`,
      log: logDoc,
      user: updatedUser
    });
  } catch (err) {
    console.error('Time-out error:', err);
    return res.status(500).json({ message: 'Server error during time-out.' });
  }
});

// --- PAYRAISE & PAYCUT ROUTES (HR ADMIN) ---

app.get('/api/pay-adjustments', verifyToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: HR Admin access required.' });
    }

    const logs = await PayAdjustment.find().sort({ createdAt: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/pay-adjustments', verifyToken, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden: HR Admin access required.' });
    }

    const {
      employeeId,
      adjustmentType,
      amountChange,
      performanceRating,
      requirementNotes,
      adjustedBy,
      forceOverride
    } = req.body;

    const numericChange = Number(amountChange);
    if (!employeeId || !['Payraise', 'Paycut'].includes(adjustmentType)) {
      return res.status(400).json({ error: 'Invalid employee or adjustment type.' });
    }
    if (!numericChange || numericChange <= 0) {
      return res.status(400).json({ error: 'Adjustment amount must be greater than 0.' });
    }
    if (!requirementNotes || !requirementNotes.trim()) {
      return res.status(400).json({ error: 'Requirement evaluation notes are required for audit logging.' });
    }

    const employee = await Employee.findById(employeeId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    const meetsPayraiseRequirement = employee.hoursWorked >= 160 && employee.status === 'Active';
    if (adjustmentType === 'Payraise' && !meetsPayraiseRequirement && !forceOverride) {
      return res.status(400).json({
        error: `Employee does not meet standard payraise requirements (${employee.hoursWorked} hrs worked, status: ${employee.status}). Enable HR Override to apply anyway.`
      });
    }

    const previousRate = Number(employee.hourlyRate || 0);
    const computedNewRate =
      adjustmentType === 'Payraise'
        ? previousRate + numericChange
        : Math.max(0, previousRate - numericChange);

    const actualDelta = computedNewRate - previousRate;

    employee.hourlyRate = computedNewRate;
    await employee.save();

    const auditRecord = new PayAdjustment({
      employeeId: employee._id,
      employeeName: employee.name,
      adjustmentType,
      previousRate,
      newRate: computedNewRate,
      amountChange: Math.abs(actualDelta),
      performanceRating:
        performanceRating ||
        (adjustmentType === 'Payraise' ? 'Meets / Exceeds Requirements' : 'Below Standard'),
      requirementNotes: requirementNotes.trim(),
      adjustedBy: adjustedBy || 'HR Admin'
    });

    const savedLog = await auditRecord.save();
    const updatedEmployee = employee.toObject();
    delete updatedEmployee.password;

    res.status(201).json({
      adjustment: savedLog,
      employee: updatedEmployee
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Shared helper to compute Regular, OT, LWOP, and Status from Time-In & Time-Out
const computeShiftBreakdown = (timeInDate, timeOutDate, leaveType = 'None') => {
  const diffHours = Math.max(
    0,
    (timeOutDate.getTime() - timeInDate.getTime()) / (1000 * 60 * 60)
  );
  const roundedTotal = Number(diffHours.toFixed(2));
  const standardShiftHours = 8;

  const regularHours = Number(Math.min(standardShiftHours, roundedTotal).toFixed(2));
  const otHours =
    roundedTotal > standardShiftHours
      ? Number((roundedTotal - standardShiftHours).toFixed(2))
      : 0;
  const lwopHours =
    roundedTotal < standardShiftHours && leaveType === 'None'
      ? Number((standardShiftHours - roundedTotal).toFixed(2))
      : 0;

  const minutesSinceMidnight = timeInDate.getHours() * 60 + timeInDate.getMinutes();
  const isLate = minutesSinceMidnight > 9 * 60 + 15;

  let status = isLate ? 'Late' : 'Present';
  if (roundedTotal < 4 && leaveType === 'None') {
    status = 'Half-Day';
  }

  return { regularHours, otHours, lwopHours, status };
};

// POST Manual / Missed Time-In & Time-Out Entry
app.post('/api/attendance/manual', verifyToken, async (req, res) => {
  try {
    const {
      date,
      timeIn,
      timeOut,
      dayType,
      project,
      remarks,
      employeeId: requestedEmployeeId
    } = req.body;

    if (!date || !timeIn || !timeOut) {
      return res
        .status(400)
        .json({ message: 'Date, Time In, and Time Out are all required.' });
    }

    const todayKey = getTodayDateKey();
    if (date > todayKey) {
      return res
        .status(400)
        .json({ message: 'Cannot log manual attendance for future dates.' });
    }

    const parsedIn = new Date(`${date}T${timeIn}`);
    const parsedOut = new Date(`${date}T${timeOut}`);

    if (Number.isNaN(parsedIn.getTime()) || Number.isNaN(parsedOut.getTime())) {
      return res.status(400).json({ message: 'Invalid date or time format.' });
    }

    if (parsedOut <= parsedIn) {
      parsedOut.setDate(parsedOut.getDate() + 1);
    }

    const targetEmployeeId =
      req.user.role === 'admin' && requestedEmployeeId
        ? requestedEmployeeId
        : req.user.id;

    const existing = await AttendanceLog.findOne({
      employeeId: targetEmployeeId,
      date
    });

    const hadCompletedShift = Boolean(existing && existing.timeIn && existing.timeOut);
    const prevReg = hadCompletedShift ? Number(existing.regularHours || 0) : 0;
    const prevOt = hadCompletedShift ? Number(existing.otHours || 0) : 0;
    const prevLwop = hadCompletedShift ? Number(existing.lwopHours || 0) : 0;

    const leaveType = existing?.leaveType || 'None';
    const { regularHours, otHours, lwopHours, status } = computeShiftBreakdown(
      parsedIn,
      parsedOut,
      leaveType
    );

    const logDoc =
      existing || new AttendanceLog({ employeeId: targetEmployeeId, date });

    logDoc.dayType = dayType || logDoc.dayType || 'Regular Day';
    logDoc.project = project?.trim() || logDoc.project || 'Internal Operations';
    logDoc.timeIn = parsedIn;
    logDoc.timeOut = parsedOut;
    logDoc.regularHours = regularHours;
    logDoc.otHours = otHours;
    logDoc.lwopHours = lwopHours;
    logDoc.status = status;
    logDoc.approvalStatus =
      req.user.role === 'admin' ? 'Filed and Approved' : 'Pending';
    logDoc.remarks =
      remarks?.trim() || logDoc.remarks || 'Manual attendance entry (missed punch)';

    await logDoc.save();

    const employee = await Employee.findById(targetEmployeeId);
    if (employee) {
      if (!hadCompletedShift) {
        employee.daysWorked = Number(employee.daysWorked || 0) + 1;
      }
      employee.hoursWorked = Math.max(
        0,
        Number((Number(employee.hoursWorked || 0) - prevReg + regularHours).toFixed(2))
      );
      employee.overtimeHours = Math.max(
        0,
        Number((Number(employee.overtimeHours || 0) - prevOt + otHours).toFixed(2))
      );
      employee.lwopHours = Math.max(
        0,
        Number((Number(employee.lwopHours || 0) - prevLwop + lwopHours).toFixed(2))
      );
      await employee.save();
    }

    const updatedUser = employee ? employee.toObject() : null;
    if (updatedUser) delete updatedUser.password;

    return res.status(201).json({
      message: `Manual attendance saved for ${date} (${regularHours}h reg, ${otHours}h OT, ${lwopHours}h LWOP).`,
      log: logDoc,
      user: updatedUser
    });
  } catch (err) {
    console.error('Manual attendance error:', err);
    return res
      .status(500)
      .json({ message: 'Server error while saving manual attendance.' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
