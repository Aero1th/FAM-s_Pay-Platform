import React, { useState, useEffect, useCallback } from 'react';

const DEFAULT_AVATAR =
  'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTXI5UEbkacjL3jxlp8sYB3Bd6qlfR7vSGAWGBMsOicuR3vz5WfaiUYxQBs&s=10';

const formatClockTime = (dateObj) =>
  dateObj.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

const formatLogTimestamp = (isoString) => {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

export default function Dashboard({ currentUser, onUserUpdate }) {
  const [now, setNow] = useState(() => new Date());
  const [todayLog, setTodayLog] = useState(null);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [clockForm, setClockForm] = useState({
    dayType: 'Regular Day',
    project: 'Internal Operations',
    remarks: ''
  });
  const [clockLoading, setClockLoading] = useState(false);
  const [clockFeedback, setClockFeedback] = useState({ type: '', text: '' });

  const [profileForm, setProfileForm] = useState({
    name: currentUser.name || '',
    department: currentUser.department || 'Software Engineering',
    avatar: currentUser.avatarUrl || currentUser.profile?.avatar || DEFAULT_AVATAR,
    bio: currentUser.bio || currentUser.profile?.bio || '',
    phone: currentUser.contactNumber || currentUser.profile?.phone || '',
    skills: Array.isArray(currentUser.skills)
      ? currentUser.skills.join(', ')
      : currentUser.profile?.skills || ''
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setProfileForm({
      name: currentUser.name || '',
      department: currentUser.department || 'Software Engineering',
      avatar: currentUser.avatarUrl || currentUser.profile?.avatar || DEFAULT_AVATAR,
      bio: currentUser.bio || currentUser.profile?.bio || '',
      phone: currentUser.contactNumber || currentUser.profile?.phone || '',
      skills: Array.isArray(currentUser.skills)
        ? currentUser.skills.join(', ')
        : currentUser.profile?.skills || ''
    });
  }, [currentUser]);

  const getLocalTodayStr = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const [manualForm, setManualForm] = useState({
    date: getLocalTodayStr(),
    timeIn: '09:00',
    timeOut: '18:00',
    dayType: 'Regular Day',
    project: 'Internal Operations',
    remarks: ''
  });
  const [manualLoading, setManualLoading] = useState(false);
  const [manualFeedback, setManualFeedback] = useState({ type: '', text: '' });

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('famspay_token');
    if (!token) {
      setManualFeedback({ type: 'error', text: 'Missing session token. Please log in again.' });
      return;
    }

    setManualLoading(true);
    setManualFeedback({ type: '', text: '' });
    try {
      const res = await fetch('http://localhost:5000/api/attendance/manual', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(manualForm)
      });
      const data = await res.json();

      if (!res.ok) {
        setManualFeedback({
          type: 'error',
          text: data.message || 'Failed to save manual attendance.'
        });
        return;
      }

      if (data.user && data.user._id === currentUser._id) {
        localStorage.setItem('famspay_user', JSON.stringify(data.user));
        onUserUpdate(data.user);
      }
      setManualForm((prev) => ({ ...prev, remarks: '' }));
      setManualFeedback({ type: 'success', text: data.message });
      fetchAttendance();
    } catch (err) {
      console.error('Manual attendance error:', err);
      setManualFeedback({ type: 'error', text: 'Cannot reach attendance server.' });
    } finally {
      setManualLoading(false);
    }
  };

  const fetchAttendance = useCallback(async () => {
    const token = localStorage.getItem('famspay_token');
    if (!token) return;
    try {
      const res = await fetch('http://localhost:5000/api/attendance/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setTodayLog(data.todayLog || null);
        setAttendanceLogs(Array.isArray(data.logs) ? data.logs : []);
      }
    } catch (err) {
      console.error('Failed to load attendance:', err);
    }
  }, []);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance, currentUser?._id]);

  const handleTimeAction = async (endpoint) => {
    const token = localStorage.getItem('famspay_token');
    if (!token) {
      setClockFeedback({ type: 'error', text: 'Missing session token. Please log in again.' });
      return;
    }

    setClockLoading(true);
    setClockFeedback({ type: '', text: '' });
    try {
      const res = await fetch(`http://localhost:5000${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(clockForm)
      });
      const data = await res.json();

      if (!res.ok) {
        setClockFeedback({ type: 'error', text: data.message || 'Attendance action failed.' });
        return;
      }

      if (data.log) {
        setTodayLog(data.log);
      }
      if (data.user) {
        localStorage.setItem('famspay_user', JSON.stringify(data.user));
        onUserUpdate(data.user);
      }
      setClockForm((prev) => ({ ...prev, remarks: '' }));
      setClockFeedback({ type: 'success', text: data.message || 'Attendance updated.' });
      fetchAttendance();
    } catch (err) {
      console.error('Time clock error:', err);
      setClockFeedback({ type: 'error', text: 'Cannot reach attendance server.' });
    } finally {
      setClockLoading(false);
    }
  };

  const monthlySalary = Number(currentUser.monthlySalary || 0);
  const allowances = Number(currentUser.allowances || 0);
  const hoursWorked = Number(currentUser.hoursWorked || 0);
  const overtimeHours = Number(currentUser.overtimeHours || 0);
  const lwopHours = Number(currentUser.lwopHours || 0);

  const dailyRate = monthlySalary > 0 ? monthlySalary / 22 : 0;
  const hourlyRate =
    monthlySalary > 0 ? monthlySalary / 176 : Number(currentUser.hourlyRate || 0);

  const otPay = overtimeHours * hourlyRate * 1.25;
  const lwopDeduction = lwopHours * hourlyRate;
  const basePay = monthlySalary > 0 ? monthlySalary : hourlyRate * hoursWorked;
  const grossPay = Math.max(0, basePay + allowances + otPay - lwopDeduction);

  // Statutory Deductions & Withholding Tax
  const hdmfEe = 200.0;
  const phicEe = 437.5;
  const sssEe = 875.0;
  const wtax = 835.58;
  const totalStatutoryDeductions = hdmfEe + phicEe + sssEe + wtax; // ₱2,348.08

  const netPay = Math.max(0, grossPay - totalStatutoryDeductions);

  const firstCutoffPay = netPay * 0.5;
  const secondCutoffPay = netPay - firstCutoffPay;

  const vlRemaining = Math.max(
    0,
    Number(currentUser.vacationLeavesTotal ?? 10) - Number(currentUser.vacationLeavesUsed ?? 0)
  );
  const slRemaining = Math.max(
    0,
    Number(currentUser.sickLeavesTotal ?? 10) - Number(currentUser.sickLeavesUsed ?? 0)
  );

  const hasTimedIn = Boolean(todayLog?.timeIn);
  const hasTimedOut = Boolean(todayLog?.timeOut);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      const cleanedAvatar = profileForm.avatar.trim() || DEFAULT_AVATAR;
      const skillsArray = profileForm.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: profileForm.name.trim(),
        department: profileForm.department,
        contactNumber: profileForm.phone.trim(),
        bio: profileForm.bio.trim(),
        skills: skillsArray,
        avatarUrl: cleanedAvatar,
        profile: {
          avatar: cleanedAvatar,
          bio: profileForm.bio.trim(),
          phone: profileForm.phone.trim(),
          skills: profileForm.skills
        }
      };

      const res = await fetch(`http://localhost:5000/api/employees/${currentUser._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const updatedUser = await res.json();
      if (!res.ok) {
        console.error('Failed to update profile:', updatedUser);
        return;
      }

      localStorage.setItem('famspay_user', JSON.stringify(updatedUser));
      onUserUpdate(updatedUser);
      setSavedMsg('Profile updated successfully!');
      setTimeout(() => setSavedMsg(''), 3000);
    } catch (err) {
      console.error('Failed to update profile:', err);
    }
  };

  const displaySkills = Array.isArray(currentUser.skills)
    ? currentUser.skills
    : (profileForm.skills || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  return (
    <div className="portal-grid">
      <div className="earnings-row">
        <div className="stat-card">
          <span className="stat-label">Monthly Salary</span>
          <div className="stat-value">₱{monthlySalary.toLocaleString()}</div>
          <span className="stat-sub">
            ₱{dailyRate.toFixed(2)}/day • ₱{hourlyRate.toFixed(2)}/hr
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Hours & OT / LWOP</span>
          <div className="stat-value">{hoursWorked} hrs</div>
          <span className="stat-sub">
            +{overtimeHours}h OT • -{lwopHours}h LWOP
          </span>
        </div>

        <div className="stat-card">
          <span className="stat-label">Gross Earnings</span>
          <div className="stat-value">
            ₱{grossPay.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </div>
          <span className="stat-sub">
            +₱{otPay.toFixed(2)} OT • -₱{lwopDeduction.toFixed(2)} LWOP
          </span>
        </div>

        <div className="stat-card highlight-card">
          <span className="stat-label">Estimated Net Pay</span>
          <div className="stat-value text-green">
            ₱{netPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="stat-sub">
            Less ₱{totalStatutoryDeductions.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Deductions
          </span>
        </div>
      </div>

      <div className="clock-payslip-layout">
        <div className="card form-card">
          <h2>⏱️ Live Attendance Clock</h2>
          <div style={{ marginBottom: '18px' }}>
            <div style={{ fontSize: '30px', fontWeight: 800, color: '#10b981', letterSpacing: '0.5px' }}>
              {formatClockTime(now)}
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
              {now.toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}{' '}
              • Status:{' '}
              <strong>
                {hasTimedOut
                  ? `Timed Out (${todayLog.status})`
                  : hasTimedIn
                  ? `Clocked In (${todayLog.status})`
                  : 'Not Clocked In'}
              </strong>
            </div>
          </div>

          {clockFeedback.text && (
            <div
              className={clockFeedback.type === 'success' ? 'success-banner' : 'error-banner'}
            >
              {clockFeedback.text}
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label>Day Type</label>
              <select
                value={clockForm.dayType}
                onChange={(e) => setClockForm({ ...clockForm, dayType: e.target.value })}
                disabled={hasTimedIn}
              >
                <option value="Regular Day">Regular Day</option>
                <option value="Special Holiday">Special Holiday</option>
                <option value="Regular Holiday">Regular Holiday</option>
                <option value="Rest Day">Rest Day</option>
              </select>
            </div>

            <div className="form-group">
              <label>Project / Assignment</label>
              <input
                type="text"
                value={clockForm.project}
                onChange={(e) => setClockForm({ ...clockForm, project: e.target.value })}
                disabled={hasTimedIn}
              />
            </div>

            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>Shift Remarks (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Sprint deliverables or overtime note"
                value={clockForm.remarks}
                onChange={(e) => setClockForm({ ...clockForm, remarks: e.target.value })}
              />
            </div>

            <div className="clock-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={clockLoading || hasTimedIn}
                onClick={() => handleTimeAction('/api/attendance/time-in')}
              >
                {hasTimedIn
                  ? `In @ ${formatLogTimestamp(todayLog.timeIn)}`
                  : 'Time In Now'}
              </button>
              <button
                type="button"
                className="btn btn-warning"
                disabled={clockLoading || !hasTimedIn || hasTimedOut}
                onClick={() => handleTimeAction('/api/attendance/time-out')}
              >
                {hasTimedOut
                  ? `Out @ ${formatLogTimestamp(todayLog.timeOut)}`
                  : 'Time Out & Compute OT/LWOP'}
              </button>
            </div>
          </div>
        </div>

        <div className="card table-card">
          <h2>🧾 Bi-Monthly Cutoff & Salary Transparency</h2>
          <div className="payslip-list">
            <div className="payslip-row">
              <span>1st Cutoff (1st–15th Est.)</span>
              <strong>
                ₱{firstCutoffPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="payslip-row">
              <span>2nd Cutoff (16th–End Est.)</span>
              <strong>
                ₱{secondCutoffPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="payslip-row">
              <span>Overtime Pay (1.25x)</span>
              <strong className="text-green">+₱{otPay.toFixed(2)} ({overtimeHours} hrs)</strong>
            </div>
            <div className="payslip-row">
              <span>LWOP Deduction</span>
              <strong>-₱{lwopDeduction.toFixed(2)} ({lwopHours} hrs)</strong>
            </div>

            {/* Itemized Government Deductions & Withholding Tax */}
            <div className="payslip-row" style={{ marginTop: '4px', paddingTop: '8px', borderTop: '1px dashed var(--border-subtle)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>Deductions</strong>
              <span></span>
            </div>
            <div className="payslip-row" style={{ paddingLeft: '12px' }}>
              <span>HDMFEE (Pag-IBIG)</span>
              <span>-₱{hdmfEe.toFixed(2)}</span>
            </div>
            <div className="payslip-row" style={{ paddingLeft: '12px' }}>
              <span>PHICEE (PhilHealth)</span>
              <span>-₱{phicEe.toFixed(2)}</span>
            </div>
            <div className="payslip-row" style={{ paddingLeft: '12px' }}>
              <span>SSSEE (SSS)</span>
              <span>-₱{sssEe.toFixed(2)}</span>
            </div>
            <div className="payslip-row" style={{ paddingLeft: '12px' }}>
              <span>WTAX (Withholding Tax)</span>
              <span>-₱{wtax.toFixed(2)}</span>
            </div>
            <div className="payslip-row">
              <strong>Total Deductions</strong>
              <strong style={{ color: '#ef4444' }}>
                -₱{totalStatutoryDeductions.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </div>

            <div className="payslip-row">
              <span>Leave Credits Remaining</span>
              <strong>{vlRemaining} VL days • {slRemaining} SL days</strong>
            </div>
            <div className="payslip-row">
              <span>Days Worked Recorded</span>
              <strong>{Number(currentUser.daysWorked || 0)} days</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="card table-card" style={{ marginBottom: '25px' }}>
        <div className="card form-card" style={{ marginBottom: '25px' }}>
          <h2>📝 Manual Attendance / Missed Punch Entry</h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '-10px', marginBottom: '16px' }}>
            Forgot to time in or time out on a specific day? Select the date and enter your actual shift times below (also fixes incomplete shifts on that date).
          </p>

          {manualFeedback.text && (
            <div
              className={manualFeedback.type === 'success' ? 'success-banner' : 'error-banner'}
            >
              {manualFeedback.text}
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="form-grid">
            <div className="form-group">
              <label>Attendance Date</label>
              <input
                type="date"
                max={getLocalTodayStr()}
                value={manualForm.date}
                onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Day Type</label>
              <select
                value={manualForm.dayType}
                onChange={(e) => setManualForm({ ...manualForm, dayType: e.target.value })}
              >
                <option value="Regular Day">Regular Day</option>
                <option value="Special Holiday">Special Holiday</option>
                <option value="Regular Holiday">Regular Holiday</option>
                <option value="Rest Day">Rest Day</option>
              </select>
            </div>

            <div className="form-group">
              <label>Time In</label>
              <input
                type="time"
                value={manualForm.timeIn}
                onChange={(e) => setManualForm({ ...manualForm, timeIn: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Time Out</label>
              <input
                type="time"
                value={manualForm.timeOut}
                onChange={(e) => setManualForm({ ...manualForm, timeOut: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Project / Assignment</label>
              <input
                type="text"
                value={manualForm.project}
                onChange={(e) => setManualForm({ ...manualForm, project: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Reason / Remarks</label>
              <input
                type="text"
                placeholder="e.g. Forgot to clock out after deployment"
                value={manualForm.remarks}
                onChange={(e) => setManualForm({ ...manualForm, remarks: e.target.value })}
                required
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={manualLoading}>
                {manualLoading ? 'Saving Attendance...' : 'Save Manual Time Log'}
              </button>
            </div>
          </form>
        </div>

        <h2>🕒 Recent Attendance Logs</h2>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day Type</th>
                <th>Project</th>
                <th>Time In</th>
                <th>Time Out</th>
                <th>Regular</th>
                <th>OT</th>
                <th>LWOP</th>
                <th>Status</th>
                <th>Approval</th>
              </tr>
            </thead>

            <tbody>
              {attendanceLogs.length === 0 ? (
                <tr>
                  <td colSpan="10" className="text-center empty-row">
                    No attendance logs recorded yet. Clock in above to start tracking.
                  </td>
                </tr>
              ) : (
                attendanceLogs.map((item) => (
                  <tr key={item._id}>
                    <td><strong>{item.date}</strong></td>
                    <td>{item.dayType}</td>
                    <td>{item.project}</td>
                    <td>{formatLogTimestamp(item.timeIn)}</td>
                    <td>{formatLogTimestamp(item.timeOut)}</td>
                    <td>{Number(item.regularHours || 0)}h</td>
                    <td>{Number(item.otHours || 0)}h</td>
                    <td>{Number(item.lwopHours || 0)}h</td>
                    <td>
                      <span
                        className={`badge ${
                          item.status === 'Present'
                            ? 'badge-active'
                            : item.status === 'Late' || item.status === 'Half-Day'
                            ? 'badge-leave'
                            : 'badge-inactive'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          item.approvalStatus === 'Pending' ? 'badge-leave' : 'badge-active'
                        }`}
                      >
                        {item.approvalStatus || 'Filed and Approved'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="profile-layout">
        <div className="card profile-preview-card">
          <div className="avatar-circle">
            <img
              src={profileForm.avatar || DEFAULT_AVATAR}
              alt="Avatar"
              className="avatar-img"
              onError={(e) => {
                e.target.src = DEFAULT_AVATAR;
              }}
            />
          </div>
          <h3 className="profile-name">{profileForm.name}</h3>
          <span className="badge badge-active">{currentUser.status || 'Active'}</span>
          <p className="profile-dept">{profileForm.department}</p>
          <p className="profile-bio">{profileForm.bio || 'No bio set yet.'}</p>

          <div className="profile-meta">
            {currentUser.employeeCode && (
              <div>
                <strong>Employee ID:</strong> {currentUser.employeeCode}
              </div>
            )}
            <div>
              <strong>Email:</strong> {currentUser.email}
            </div>
            {profileForm.phone && (
              <div>
                <strong>Phone:</strong> {profileForm.phone}
              </div>
            )}
          </div>

          {displaySkills.length > 0 && (
            <div className="skills-list">
              {displaySkills.map((skill, idx) => (
                <span key={idx} className="skill-tag">
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="card form-card">
          <h2>🎨 Customize Your Profile</h2>
          {savedMsg && <div className="success-banner">{savedMsg}</div>}

          <form onSubmit={handleProfileSave} className="form-grid">
            <div className="form-group">
              <label>Display Name</label>
              <input
                type="text"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <input
                type="text"
                placeholder="e.g. +63 912 345 6789"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>Profile Avatar Image URL</label>
              <input
                type="url"
                placeholder="https://example.com/my-photo.jpg"
                value={profileForm.avatar}
                onChange={(e) => setProfileForm({ ...profileForm, avatar: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>Skills (comma-separated)</label>
              <input
                type="text"
                placeholder="e.g. React, Node.js, UI Design, Python"
                value={profileForm.skills}
                onChange={(e) => setProfileForm({ ...profileForm, skills: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ gridColumn: 'span 2' }}>
              <label>About / Bio</label>
              <textarea
                rows="3"
                placeholder="Write a short bio about your role..."
                value={profileForm.bio}
                onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                className="custom-textarea"
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary">
                Save Profile Changes
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
