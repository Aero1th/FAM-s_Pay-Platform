import React, { useState, useEffect, useCallback } from 'react';
import './App.css';
import logoImage from './assets/logo.png';
import logoLight from './assets/logolight.png';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import ComplaintsTab from './pages/ComplaintsTab';
import PayAdjustmentsTab from './pages/PayAdjustmentsTab';

const DEFAULT_AVATAR =
  'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTXI5UEbkacjL3jxlp8sYB3Bd6qlfR7vSGAWGBMsOicuR3vz5WfaiUYxQBs&s=10';

const formatLogTime = (isoString) => {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
};

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMsg: error?.message || 'Unexpected render error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '32px', color: '#0f172a', background: '#fff', minHeight: '100vh' }}>
          <h2>UI Render Error</h2>
          <pre style={{ whiteSpace: 'pre-wrap', color: '#dc2626' }}>{this.state.errorMsg}</pre>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem('famspay_user');
              localStorage.removeItem('famspay_token');
              window.location.reload();
            }}
          >
            Reset Session & Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function FamspayApp() {
  const [currentUser, setCurrentUser] = useState(() => {
    const saved = localStorage.getItem('famspay_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [activeTab, setActiveTab] = useState('portal'); // 'portal' | 'complaints' | 'pay-adjustments' | 'admin'
  const [employees, setEmployees] = useState([]);
  const [theme, setTheme] = useState(() => localStorage.getItem('famspay_theme') || 'light');

  const [form, setForm] = useState({
    name: '',
    email: '',
    department: 'Software Engineering',
    monthlySalary: '',
    hoursWorked: '',
    status: 'Active'
  });

  const [isEditing, setIsEditing] = useState(false);
  const [currentId, setCurrentId] = useState(null);

  const [viewedEmployee, setViewedEmployee] = useState(null);
  const [viewedLogs, setViewedLogs] = useState([]);
  const [loadingProfileLogs, setLoadingProfileLogs] = useState(false);

  const [pendingAttendance, setPendingAttendance] = useState([]);
  const [approvalNotice, setApprovalNotice] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('famspay_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const fetchEmployees = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/employees');
      const data = await res.json();
      if (Array.isArray(data)) {
        setEmployees(data);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
    }
  };

  const fetchPendingAttendance = useCallback(async () => {
    const token = localStorage.getItem('famspay_token');
    if (!token || currentUser?.role !== 'admin') return;
    try {
      const res = await fetch('http://localhost:5000/api/attendance/pending', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setPendingAttendance(data);
      }
    } catch (err) {
      console.error('Error fetching pending attendance:', err);
    }
  }, [currentUser?.role]);

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (currentUser?.role === 'admin') {
      fetchPendingAttendance();
    } else {
      setPendingAttendance([]);
    }
  }, [currentUser?.role, fetchPendingAttendance]);

  const handleApprovalAction = async (logId, action) => {
    const token = localStorage.getItem('famspay_token');
    if (!token) return;
    try {
      const res = await fetch(`http://localhost:5000/api/attendance/${logId}/approval`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      if (res.ok) {
        setPendingAttendance((prev) => prev.filter((item) => item._id !== logId));
        setApprovalNotice(data.message || `Attendance ${action}d.`);
        setTimeout(() => setApprovalNotice(''), 3000);
        fetchEmployees();
      }
    } catch (err) {
      console.error('Error updating attendance approval:', err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('famspay_token');
    localStorage.removeItem('famspay_user');
    setViewedEmployee(null);
    setViewedLogs([]);
    setPendingAttendance([]);
    setIsEditing(false);
    setCurrentId(null);
    setCurrentUser(null);
    setActiveTab('portal');
  };

  const handleViewProfile = async (emp) => {
    setViewedEmployee(emp);
    setViewedLogs([]);
    setLoadingProfileLogs(true);
    try {
      const token = localStorage.getItem('famspay_token');
      const res = await fetch(
        `http://localhost:5000/api/attendance/me?employeeId=${emp._id}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.logs)) {
        setViewedLogs(data.logs.slice(0, 10));
      }
    } catch (err) {
      console.error('Error loading employee attendance logs:', err);
    } finally {
      setLoadingProfileLogs(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        monthlySalary: Number(form.monthlySalary || 0),
        hoursWorked: Number(form.hoursWorked || 0)
      };

      if (isEditing) {
        const res = await fetch(`http://localhost:5000/api/employees/${currentId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const updated = await res.json();
        setEmployees((prev) => prev.map((emp) => (emp._id === currentId ? updated : emp)));
        if (currentUser && currentUser._id === currentId) {
          setCurrentUser(updated);
          localStorage.setItem('famspay_user', JSON.stringify(updated));
        }
        setIsEditing(false);
        setCurrentId(null);
      } else {
        const res = await fetch('http://localhost:5000/api/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const saved = await res.json();
        setEmployees((prev) => [saved, ...prev]);
      }

      setForm({
        name: '',
        email: '',
        department: 'Software Engineering',
        monthlySalary: '',
        hoursWorked: '',
        status: 'Active'
      });
    } catch (err) {
      console.error('Error saving employee:', err);
    }
  };

  const handleEdit = (emp) => {
    setIsEditing(true);
    setCurrentId(emp._id);
    setForm({
      name: emp.name || '',
      email: emp.email || '',
      department: emp.department || 'Software Engineering',
      monthlySalary: emp.monthlySalary ?? '',
      hoursWorked: emp.hoursWorked ?? '',
      status: emp.status || 'Active'
    });
  };

  const handleDelete = async (id) => {
    if (window.confirm('Are you sure you want to remove this employee record?')) {
      try {
        await fetch(`http://localhost:5000/api/employees/${id}`, { method: 'DELETE' });
        setEmployees((prev) => prev.filter((emp) => emp._id !== id));
        if (viewedEmployee && viewedEmployee._id === id) {
          setViewedEmployee(null);
        }
      } catch (err) {
        console.error('Error deleting employee:', err);
      }
    }
  };

    const calculateEmployeePayroll = (emp) => {
    const monthlySalary = Number(emp.monthlySalary || 0);
    const allowances = Number(emp.allowances || 0);
    const hoursWorked = Number(emp.hoursWorked || 0);
    const overtimeHours = Number(emp.overtimeHours || 0);
    const lwopHours = Number(emp.lwopHours || 0);

    const hourlyRate =
      monthlySalary > 0 ? monthlySalary / 176 : Number(emp.hourlyRate || 0);
    const otPay = overtimeHours * hourlyRate * 1.25;
    const lwopDeduction = lwopHours * hourlyRate;
    const basePay = monthlySalary > 0 ? monthlySalary : hourlyRate * hoursWorked;
    const grossPay = Math.max(0, basePay + allowances + otPay - lwopDeduction);

    const hdmfEe = 200.0;
    const phicEe = 437.5;
    const sssEe = 875.0;
    const wtax = 835.58;
    const estimatedTax = hdmfEe + phicEe + sssEe + wtax; // ₱2,348.08 total deductions
    const netPay = Math.max(0, grossPay - estimatedTax);

    return {
      monthlySalary,
      hoursWorked,
      overtimeHours,
      lwopHours,
      otPay,
      lwopDeduction,
      grossPay,
      estimatedTax,
      netPay
    };
  };


  const payrollSummary = employees.reduce(
    (acc, emp) => {
      const calc = calculateEmployeePayroll(emp);
      acc.totalHeadcount += 1;
      if (emp.status === 'Active') acc.activeCount += 1;
      acc.totalRegularHours += calc.hoursWorked;
      acc.totalOtHours += calc.overtimeHours;
      acc.totalLwopHours += calc.lwopHours;
      acc.totalGross += calc.grossPay;
      acc.totalTax += calc.estimatedTax;
      acc.totalNet += calc.netPay;
      return acc;
    },
    {
      totalHeadcount: 0,
      activeCount: 0,
      totalRegularHours: 0,
      totalOtHours: 0,
      totalLwopHours: 0,
      totalGross: 0,
      totalTax: 0,
      totalNet: 0
    }
  );

  if (!currentUser) {
    return (
      <AuthPage
        onAuthSuccess={(user) => {
          setCurrentUser(user);
          fetchEmployees();
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-brand-container">
          <div className="custom-logo">
            <img
              src={theme === 'light' ? logoLight : logoImage}
              alt="FAM'sPay Logo"
              className="logo-img"
            />
            <div className="logo-divider" />
          </div>
          <div className="brand-text-group">
            <div className="brand-title">
              <span className="brand-fam">FAM’s</span>
              <span className="brand-pay">Pay</span>
            </div>
            <div className="brand-subtitle">
              {currentUser.role === 'admin' ? 'HR PAYROLL MANAGER' : 'EMPLOYEE PORTAL'}
            </div>
          </div>
        </div>

        <div className="nav-controls">
          <button
            type="button"
            className={`nav-btn ${activeTab === 'complaints' ? 'active' : ''}`}
            onClick={() => setActiveTab('complaints')}
          >
            Complaints & Reviews
          </button>

          <button
            type="button"
            className={`nav-btn ${activeTab === 'portal' ? 'active' : ''}`}
            onClick={() => setActiveTab('portal')}
          >
            My Earnings & Profile
          </button>

          {currentUser.role === 'admin' && (
            <>
              <button
                type="button"
                className={`nav-btn ${activeTab === 'pay-adjustments' ? 'active' : ''}`}
                onClick={() => setActiveTab('pay-adjustments')}
              >
                Payraise & Paycut
              </button>
              <button
                type="button"
                className={`nav-btn ${activeTab === 'admin' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('admin');
                  fetchEmployees();
                  fetchPendingAttendance();
                }}
              >
                HR Payroll Manager
              </button>
            </>
          )}

          <button
            type="button"
            className="nav-btn"
            onClick={toggleTheme}
          >
            {theme === 'light' ? '🌙 Dark Mode' : '☀️ Light Mode'}
          </button>

          <button type="button" className="btn-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      {activeTab === 'portal' ? (
        <Dashboard
          currentUser={currentUser}
          onUserUpdate={(updated) => {
            setCurrentUser(updated);
            fetchEmployees();
          }}
        />
      ) : activeTab === 'complaints' ? (
        <ComplaintsTab currentUser={currentUser} />
      ) : activeTab === 'pay-adjustments' && currentUser.role === 'admin' ? (
        <PayAdjustmentsTab
          currentUser={currentUser}
          employees={employees}
          onRefreshEmployees={fetchEmployees}
        />
      ) : currentUser.role === 'admin' ? (
        <>
          {/* Company-Wide Payroll Summary Panel */}
          <div className="earnings-row">
            <div className="stat-card">
              <span className="stat-label">Total Workforce</span>
              <div className="stat-value">{payrollSummary.totalHeadcount}</div>
              <span className="stat-sub">
                {payrollSummary.activeCount} Active •{' '}
                {payrollSummary.totalHeadcount - payrollSummary.activeCount} Inactive/Leave
              </span>
            </div>

            <div className="stat-card">
              <span className="stat-label">Logged Hours (Company)</span>
              <div className="stat-value">{payrollSummary.totalRegularHours.toFixed(1)} hrs</div>
              <span className="stat-sub">
                +{payrollSummary.totalOtHours.toFixed(1)}h OT • -
                {payrollSummary.totalLwopHours.toFixed(1)}h LWOP
              </span>
            </div>

            <div className="stat-card">
              <span className="stat-label">Total Gross Payroll</span>
              <div className="stat-value">
                ₱{payrollSummary.totalGross.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
              <span className="stat-sub">
                Est. 10% Tax: ₱
                {payrollSummary.totalTax.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </span>
            </div>

            <div className="stat-card highlight-card">
              <span className="stat-label">Total Net Payout</span>
              <div className="stat-value text-green">
                ₱{payrollSummary.totalNet.toLocaleString(undefined, { maximumFractionDigits: 2 })}
              </div>
              <span className="stat-sub">
                1st / 2nd Cutoff: ₱
                {(payrollSummary.totalNet / 2).toLocaleString(undefined, {
                  maximumFractionDigits: 2
                })}{' '}
                each
              </span>
            </div>
          </div>

          {/* Pending Employee Attendance Approvals */}
          <div className="card table-card">
            <h2>✅ Pending Time-In / Time-Out Approvals</h2>
            {approvalNotice && <div className="success-banner">{approvalNotice}</div>}
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Date</th>
                    <th>Time In / Out</th>
                    <th>Hours (Reg / OT / LWOP)</th>
                    <th>Remarks</th>
                    <th className="text-center">Approval</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingAttendance.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center empty-row">
                        No pending attendance entries waiting for approval.
                      </td>
                    </tr>
                  ) : (
                    pendingAttendance.map((item) => (
                      <tr key={item._id}>
                        <td>
                          <strong className="emp-name">
                            {item.employeeId?.name || 'Employee'}
                          </strong>
                          <span className="emp-email">
                            {item.employeeId?.department || 'General'}
                          </span>
                        </td>
                        <td>{item.date}</td>
                        <td>
                          {formatLogTime(item.timeIn)} – {formatLogTime(item.timeOut)}
                        </td>
                        <td>
                          {Number(item.regularHours || 0)}h reg • +{Number(item.otHours || 0)}h OT • -
                          {Number(item.lwopHours || 0)}h LWOP
                        </td>
                        <td>{item.remarks || '—'}</td>
                        <td className="text-center">
                          <div className="action-buttons">
                            <button
                              type="button"
                              onClick={() => handleApprovalAction(item._id, 'approve')}
                              className="btn-sm btn-view"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprovalAction(item._id, 'reject')}
                              className="btn-sm btn-delete"
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Only appears when clicking "Edit" on an employee row */}
          {isEditing && (
            <div className="card form-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2>✏️ Edit Employee Record</h2>
                <button
                  type="button"
                  className="nav-btn"
                  onClick={() => {
                    setIsEditing(false);
                    setCurrentId(null);
                  }}
                >
                  Cancel
                </button>
              </div>
              <form onSubmit={handleSubmit} className="form-grid">
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Department</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                  >
                    <option value="Software Engineering">Software Engineering</option>
                    <option value="IT Support">IT Support</option>
                    <option value="UI/UX Design">UI/UX Design</option>
                    <option value="Human Resources">Human Resources</option>
                    <option value="Finance">Finance</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Monthly Salary (₱)</label>
                  <input
                    type="number"
                    value={form.monthlySalary}
                    onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Hours Worked</label>
                  <input
                    type="number"
                    value={form.hoursWorked}
                    onChange={(e) => setForm({ ...form, hoursWorked: e.target.value })}
                    required
                  />
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn-warning">
                    Update Employee Record
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Auto-Calculated Employee Payroll Summary Table */}
          <div className="card table-card">
            <h2>📊 Employee Salary & Attendance Summary</h2>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Base Salary</th>
                    <th>Hours (OT / LWOP)</th>
                    <th>Gross Pay</th>
                    <th>Net Pay (After Tax)</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center empty-row">
                        No employees registered yet.
                      </td>
                    </tr>
                  ) : (
                    employees.map((emp) => {
                      const calc = calculateEmployeePayroll(emp);
                      return (
                        <tr key={emp._id}>
                          <td>
                            <strong className="emp-name">{emp.name}</strong>
                            <span className="emp-email">{emp.email}</span>
                          </td>
                          <td>{emp.department}</td>
                          <td>
                            <span
                              className={`badge ${
                                emp.status === 'Active'
                                  ? 'badge-active'
                                  : emp.status === 'On Leave'
                                  ? 'badge-leave'
                                  : 'badge-inactive'
                              }`}
                            >
                              {emp.status}
                            </span>
                          </td>
                          <td>₱{calc.monthlySalary.toLocaleString()}</td>
                          <td>
                            {calc.hoursWorked}h
                            <span className="emp-email" style={{ display: 'block' }}>
                              +{calc.overtimeHours}h OT • -{calc.lwopHours}h LWOP
                            </span>
                          </td>
                          <td>
                            ₱{calc.grossPay.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </td>
                          <td className="gross-pay">
                            ₱{calc.netPay.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </td>
                          <td className="text-center">
                            <div className="action-buttons">
                              <button
                                type="button"
                                onClick={() => handleViewProfile(emp)}
                                className="btn-sm btn-view"
                              >
                                View Profile
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEdit(emp)}
                                className="btn-sm btn-edit"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(emp._id)}
                                className="btn-sm btn-delete"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* View Employee Profile Modal */}
          {viewedEmployee && (() => {
            const calc = calculateEmployeePayroll(viewedEmployee);
            const avatarSrc =
              viewedEmployee.avatarUrl ||
              viewedEmployee.profile?.avatar ||
              DEFAULT_AVATAR;
            const bioText =
              viewedEmployee.bio ||
              viewedEmployee.profile?.bio ||
              'No bio provided yet.';
            const phoneText =
              viewedEmployee.contactNumber ||
              viewedEmployee.profile?.phone ||
              'Not provided';
            const skillsList = Array.isArray(viewedEmployee.skills)
              ? viewedEmployee.skills
              : (viewedEmployee.profile?.skills || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
            const vlLeft = Math.max(
              0,
              Number(viewedEmployee.vacationLeavesTotal ?? 10) -
                Number(viewedEmployee.vacationLeavesUsed ?? 0)
            );
            const slLeft = Math.max(
              0,
              Number(viewedEmployee.sickLeavesTotal ?? 10) -
                Number(viewedEmployee.sickLeavesUsed ?? 0)
            );

            return (
              <div
                className="modal-backdrop"
                onClick={() => setViewedEmployee(null)}
              >
                <div
                  className="card profile-modal"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-header">
                    <h2>👤 Employee Profile & Payroll Details</h2>
                    <button
                      type="button"
                      className="nav-btn"
                      onClick={() => setViewedEmployee(null)}
                    >
                      ✕ Close
                    </button>
                  </div>

                  <div className="profile-modal-grid">
                    <div className="profile-modal-identity">
                      <div className="avatar-circle">
                        <img
                          src={avatarSrc}
                          alt={viewedEmployee.name}
                          className="avatar-img"
                          onError={(e) => {
                            e.target.src = DEFAULT_AVATAR;
                          }}
                        />
                      </div>
                      <h3 className="profile-name">{viewedEmployee.name}</h3>
                      <span
                        className={`badge ${
                          viewedEmployee.status === 'Active'
                            ? 'badge-active'
                            : viewedEmployee.status === 'On Leave'
                            ? 'badge-leave'
                            : 'badge-inactive'
                        }`}
                      >
                        {viewedEmployee.status}
                      </span>
                      <p className="profile-dept">
                        {viewedEmployee.position || 'Employee'} •{' '}
                        {viewedEmployee.department}
                      </p>
                      <p className="profile-bio">{bioText}</p>

                      <div className="profile-meta">
                        {viewedEmployee.employeeCode && (
                          <div>
                            <strong>Employee ID:</strong>{' '}
                            {viewedEmployee.employeeCode}
                          </div>
                        )}
                        <div>
                          <strong>Email:</strong> {viewedEmployee.email}
                        </div>
                        <div>
                          <strong>Phone:</strong> {phoneText}
                        </div>
                        <div>
                          <strong>Role / Type:</strong>{' '}
                          {viewedEmployee.role === 'admin'
                            ? 'HR Admin'
                            : 'Employee'}{' '}
                          ({viewedEmployee.employmentType || 'Full-Time'})
                        </div>
                        <div>
                          <strong>Leave Credits:</strong> {vlLeft} VL •{' '}
                          {slLeft} SL remaining
                        </div>
                      </div>

                      {skillsList.length > 0 && (
                        <div className="skills-list">
                          {skillsList.map((skill, idx) => (
                            <span key={idx} className="skill-tag">
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="profile-modal-details">
                      <div className="payslip-list" style={{ marginBottom: '20px' }}>
                        <div className="payslip-row">
                          <span>Monthly Base Salary</span>
                          <strong>₱{calc.monthlySalary.toLocaleString()}</strong>
                        </div>
                        <div className="payslip-row">
                          <span>Days & Regular Hours</span>
                          <strong>
                            {Number(viewedEmployee.daysWorked || 0)} days ({calc.hoursWorked} hrs)
                          </strong>
                        </div>
                        <div className="payslip-row">
                          <span>Overtime Pay (+{calc.overtimeHours}h OT)</span>
                          <strong className="text-green">
                            +₱{calc.otPay.toFixed(2)}
                          </strong>
                        </div>
                        <div className="payslip-row">
                          <span>LWOP Deduction (-{calc.lwopHours}h)</span>
                          <strong>-₱{calc.lwopDeduction.toFixed(2)}</strong>
                        </div>
                        <div className="payslip-row">
                          <span>Gross Pay</span>
                          <strong>
                            ₱{calc.grossPay.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </strong>
                        </div>
                        <div className="payslip-row">
                          <span>Estimated Net Pay (After 10% Tax)</span>
                          <strong className="text-green">
                            ₱{calc.netPay.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </strong>
                        </div>
                      </div>

                      <h3 style={{ fontSize: '15px', marginBottom: '10px' }}>
                        🕒 Recent Attendance Logs
                      </h3>
                      {loadingProfileLogs ? (
                        <p className="empty-row">Loading attendance logs...</p>
                      ) : viewedLogs.length === 0 ? (
                        <p className="empty-row">No attendance logs recorded yet.</p>
                      ) : (
                        <div className="table-responsive">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Date</th>
                                <th>Reg</th>
                                <th>OT</th>
                                <th>LWOP</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {viewedLogs.map((log) => (
                                <tr key={log._id}>
                                  <td>{log.date}</td>
                                  <td>{Number(log.regularHours || 0)}h</td>
                                  <td>{Number(log.otHours || 0)}h</td>
                                  <td>{Number(log.lwopHours || 0)}h</td>
                                  <td>{log.status}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      ) : (
        <Dashboard
          currentUser={currentUser}
          onUserUpdate={(updated) => {
            setCurrentUser(updated);
            fetchEmployees();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FamspayApp />
    </ErrorBoundary>
  );
}
