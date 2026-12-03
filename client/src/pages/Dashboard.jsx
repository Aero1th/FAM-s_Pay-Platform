      {/* Live Time Clock & Bi-Monthly Payslip Breakdown */}
      <div className="clock-payslip-layout">
        {/* Live Clock & Time-In / Time-Out */}
        <div className="card form-card">
          <h2>⏱️ Live Attendance Clock</h2>
          <div style={{ marginBottom: '18px' }}>
            <div style={{ fontSize: '30px', fontWeight: 800, color: '#34d399', letterSpacing: '0.5px' }}>
              {formatClockTime(now)}
            </div>
            <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '4px' }}>
              {now.toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              })}{' '}
              • Status:{' '}
              <strong style={{ color: '#f8fafc' }}>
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

        {/* Bi-Monthly Payslip Transparency & Leave Credits */}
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
