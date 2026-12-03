import React, { useState, useEffect } from 'react';
import './App.css';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import ComplaintsTab from './pages/ComplaintsTab';
import PayAdjustmentsTab from './pages/PayAdjustmentsTab';
import logoLight from '../assets/logolight.png';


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

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('famspay_token');
    localStorage.removeItem('famspay_user');
    setCurrentUser(null);
    setActiveTab('portal');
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
      } catch (err) {
        console.error('Error deleting employee:', err);
      }
    }
  };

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
                onClick={() => setActiveTab('admin')}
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
          <div className="card form-card">
            <h2>{isEditing ? '✏️ Edit Employee Record' : '➕ Add New Employee'}</h2>
            <form onSubmit={handleSubmit} className="form-grid">
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. John Doe"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. john@company.com"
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
                  placeholder="e.g. 35000"
                  value={form.monthlySalary}
                  onChange={(e) => setForm({ ...form, monthlySalary: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>Hours Worked</label>
                <input
                  type="number"
                  placeholder="e.g. 160"
                  value={form.hoursWorked}
                  onChange={(e) => setForm({ ...form, hoursWorked: e.target.value })}
                  required
                />
              </div>
              <div className="form-actions">
                <button type="submit" className={`btn ${isEditing ? 'btn-warning' : 'btn-primary'}`}>
                  {isEditing ? 'Update Employee Record' : 'Save Employee Record'}
                </button>
              </div>
            </form>
          </div>

          <div className="card table-card">
            <h2>📋 Employee Directory & Payroll Records</h2>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Monthly Salary</th>
                    <th>Hours</th>
                    <th>Est. Gross</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => {
                    const salary = Number(emp.monthlySalary || 0);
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
                        <td>₱{salary.toLocaleString()}</td>
                        <td>{emp.hoursWorked || 0} hrs</td>
                        <td className="gross-pay">₱{salary.toLocaleString()}</td>
                        <td className="text-center">
                          <button type="button" onClick={() => handleEdit(emp)} className="btn-sm btn-edit">
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(emp._id)}
                            className="btn-sm btn-delete"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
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
