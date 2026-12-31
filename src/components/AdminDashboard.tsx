import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  Users,
  PoundSterling,
  AlertCircle,
} from 'lucide-react';
import {
  AdminDashboardData,
  deleteBooking,
  fetchAdminData,
  StoredRegistration,
  updateBookingStatus,
} from '../api';

interface AdminDashboardProps {
  onBack: () => void;
}

const SESSION_KEY = 'bgs_mezban_admin_pwd';

function exportToExcelCsv(rows: StoredRegistration[]) {
  const headers = [
    'Timestamp',
    'Booking ID',
    'Full Name',
    'Town',
    'Facebook ID',
    'Phone / WhatsApp',
    'BGS Member',
    'Guests (5+ yrs)',
    'Children (Under 5)',
    'Total Seats',
    'Total Fee (£)',
    'Payment Status',
    'Payment Reference',
    'Sender Bank',
    'Sender Account Name',
    'Notes',
  ];

  const escape = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        new Date(r.createdAt).toLocaleString('en-GB'),
        r.bookingId,
        r.fullName,
        r.town,
        r.facebookId,
        r.phone,
        r.isBgsMember,
        r.guestsAge5Plus,
        r.guestsUnder5,
        r.totalSeats,
        r.totalFeeGbp,
        r.paymentStatus,
        r.paymentReference,
        r.payerBankName || '',
        r.payerAccountName || '',
        r.notes,
      ]
        .map(escape)
        .join(',')
    ),
  ];

  // UTF-8 BOM ensures Bangla names render cleanly in Microsoft Excel
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `baganider-mezban-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onBack }) => {
  const [password, setPassword] = useState(() => sessionStorage.getItem(SESSION_KEY) || '');
  const [passwordInput, setPasswordInput] = useState('');
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'All' | 'Paid' | 'Pending'>('All');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (pwd: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminData(pwd);
      setData(res);
      setPassword(pwd);
      sessionStorage.setItem(SESSION_KEY, pwd);
    } catch (err) {
      sessionStorage.removeItem(SESSION_KEY);
      setPassword('');
      setData(null);
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (password) {
      load(password);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    load(passwordInput.trim());
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setPassword('');
    setPasswordInput('');
    setData(null);
  };

  const handleTogglePayment = async (row: StoredRegistration) => {
    if (!password) return;
    const nextStatus = row.paymentStatus === 'Paid' ? 'Pending' : 'Paid';
    setBusyId(row.bookingId);
    try {
      await updateBookingStatus(password, row.bookingId, nextStatus);
      await load(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (row: StoredRegistration) => {
    if (!password) return;
    if (!window.confirm(`Delete booking ${row.bookingId} (${row.fullName})?`)) return;
    setBusyId(row.bookingId);
    try {
      await deleteBooking(password, row.bookingId);
      await load(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete booking.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.registrations.filter((r) => {
      if (filterStatus !== 'All' && r.paymentStatus !== filterStatus) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.town.toLowerCase().includes(q) ||
        r.facebookId.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.bookingId.toLowerCase().includes(q) ||
        r.paymentReference.toLowerCase().includes(q) ||
        (r.payerBankName || '').toLowerCase().includes(q) ||
        (r.payerAccountName || '').toLowerCase().includes(q)
      );
    });
  }, [data, search, filterStatus]);

  if (!data) {
    return (
      <section className="admin-login-card">
        <button type="button" className="admin-back-link" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Registration Page
        </button>

        <div className="admin-lock-badge">
          <Lock size={28} />
        </div>
        <h1>Organizer Admin Panel</h1>
        <p className="admin-login-sub">
          বাগানীদের মেজবান ২০২৭ — সব রেজিস্ট্রেশন ও পেমেন্ট তালিকা দেখতে অ্যাডমিন পাসওয়ার্ড দিন।
        </p>

        {error && (
          <div className="error-alert" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="admin-login-form">
          <input
            type="password"
            placeholder="Enter Admin Password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn-submit" disabled={loading}>
            {loading ? 'Checking...' : 'Unlock Dashboard'}
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="admin-shell">
      <div className="admin-topbar">
        <div>
          <button type="button" className="admin-back-link" onClick={onBack}>
            <ArrowLeft size={15} /> Back to Registration Page
          </button>
          <h1>বাগানীদের মেজবান ২০২৭ — Admin Dashboard</h1>
        </div>

        <div className="admin-top-actions">
          <button
            type="button"
            className="btn-outline"
            onClick={() => load(password)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => exportToExcelCsv(filtered)}
            disabled={filtered.length === 0}
          >
            <Download size={15} /> Download Excel (.csv)
          </button>
          <button type="button" className="btn-outline" onClick={handleLogout}>
            <LogOut size={15} /> Logout
          </button>
        </div>
      </div>

      {error && (
        <div className="error-alert" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Summary KPIs */}
      <div className="admin-kpi-grid">
        <div className="admin-kpi">
          <span>
            <Users size={15} /> Seats (5+ Paying)
          </span>
          <strong>
            {data.seatsBooked} / {data.totalSeats}
          </strong>
          <small>
            {data.registrationsCount} bookings · +{data.childrenUnder5Total ?? 0} kids (&lt;5)
          </small>
        </div>
        <div className="admin-kpi">
          <span>Seats Remaining</span>
          <strong className="text-green">{data.seatsRemaining}</strong>
          <small>200 paid seats = £1,000 goal</small>
        </div>
        <div className="admin-kpi">
          <span>
            <PoundSterling size={15} /> Paid Total
          </span>
          <strong className="text-green">£{data.totalFeePaid}</strong>
          <small>{data.paidCount} paid bookings</small>
        </div>
        <div className="admin-kpi">
          <span>Pending Total</span>
          <strong className="text-amber">£{data.totalFeePending}</strong>
          <small>{data.pendingCount} pending bookings</small>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="admin-toolbar">
        <div className="admin-search">
          <Search size={16} />
          <input
            type="text"
            placeholder="Search by name, town, FB ID, phone, booking ID, or payment ref..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-filters">
          {(['All', 'Paid', 'Pending'] as const).map((status) => (
            <button
              key={status}
              type="button"
              className={filterStatus === status ? 'active' : ''}
              onClick={() => setFilterStatus(status)}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Registrations Table */}
      <div className="admin-table-wrap">
        {filtered.length === 0 ? (
          <div className="admin-empty">এখনো কোনো রেজিস্ট্রেশন পাওয়া যায়নি।</div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>Booking</th>
                <th>Guest Details</th>
                <th>Facebook &amp; BGS</th>
                <th>Seats</th>
                <th>Fee</th>
                <th>Payment &amp; Ref</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.bookingId}>
                  <td>
                    <strong className="mono">{r.bookingId}</strong>
                    <div className="cell-sub">
                      {new Date(r.createdAt).toLocaleDateString('en-GB')}{' '}
                      {new Date(r.createdAt).toLocaleTimeString('en-GB', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </td>
                  <td>
                    <strong>{r.fullName}</strong>
                    <div className="cell-sub">{r.town}</div>
                    {r.phone && <div className="cell-sub mono">{r.phone}</div>}
                    {r.notes && <div className="cell-note">Note: {r.notes}</div>}
                  </td>
                  <td>
                    <div>{r.facebookId}</div>
                    <span className={`mini-tag ${r.isBgsMember === 'Yes' ? 'tag-ok' : 'tag-muted'}`}>
                      BGS: {r.isBgsMember}
                    </span>
                  </td>
                  <td>
                    <strong>{r.totalSeats} total</strong>
                    <div className="cell-sub">
                      5+: {r.guestsAge5Plus} · &lt;5: {r.guestsUnder5}
                    </div>
                  </td>
                  <td>
                    <strong>£{r.totalFeeGbp}</strong>
                  </td>
                  <td>
                    <span
                      className={`pay-badge ${
                        r.paymentStatus === 'Paid' ? 'badge-paid' : 'badge-pending'
                      }`}
                    >
                      {r.paymentStatus === 'Paid' ? <CheckCircle2 size={13} /> : <Clock size={13} />}
                      {r.paymentStatus}
                    </span>
                    {r.paymentReference && (
                      <div className="cell-sub mono">Ref: {r.paymentReference}</div>
                    )}
                    {r.payerBankName && (
                      <div className="cell-sub">Bank: {r.payerBankName}</div>
                    )}
                    {r.payerAccountName && (
                      <div className="cell-sub">Acc: {r.payerAccountName}</div>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="tiny-btn"
                        disabled={busyId === r.bookingId}
                        onClick={() => handleTogglePayment(r)}
                      >
                        {r.paymentStatus === 'Paid' ? 'Mark Pending' : 'Mark Paid'}
                      </button>
                      <button
                        type="button"
                        className="tiny-btn tiny-danger"
                        disabled={busyId === r.bookingId}
                        onClick={() => handleDelete(r)}
                        aria-label={`Delete ${r.bookingId}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
