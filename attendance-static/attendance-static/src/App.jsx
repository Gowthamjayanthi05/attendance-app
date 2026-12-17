import { useEffect, useState, useCallback } from 'react';
import { api, fmtTime } from './api.js';

/* ---------- Login / Register ---------- */
function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const d = await api('/auth/' + mode, { method: 'POST', body: f });
      onAuth(d);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };

  return (
    <main className="auth">
      <div className="brand">
        <svg width="44" height="44" viewBox="0 0 96 96"><rect width="96" height="96" rx="22" fill="#f2b632"/><path d="M26 50l15 15 29-32" fill="none" stroke="#14382b" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round"/></svg>
        <h1>Attendance</h1>
        <p>Check in, check out and report your task for the day.</p>
      </div>
      <form onSubmit={submit} className="sheet">
        <h2>{mode === 'login' ? 'Log in' : 'Create student account'}</h2>
        {mode === 'register' && (
          <label>Full name<input value={f.name} onChange={set('name')} required autoComplete="name" /></label>
        )}
        <label>Email<input type="email" value={f.email} onChange={set('email')} required autoComplete="email" /></label>
        <label>Password<input type="password" value={f.password} onChange={set('password')} required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setErr(''); }}>
          {mode === 'login' ? 'New student? Create an account' : 'Have an account? Log in'}
        </button>
      </form>
    </main>
  );
}

/* ---------- My day: check-in, check-out, task (students and admin) ---------- */
function MyDay({ token }) {
  const [rec, setRec] = useState(null);
  const [task, setTask] = useState('');
  const [history, setHistory] = useState([]);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [t, h] = await Promise.all([
      api('/attendance/today', { token }),
      api('/attendance/history', { token })
    ]);
    setRec(t.record); setTask(t.record?.task || ''); setHistory(h.history);
  }, [token]);

  useEffect(() => { load().catch((e) => setMsg({ type: 'error', text: e.message })); }, [load]);

  const act = async (path, body, ok) => {
    setBusy(true); setMsg({ type: '', text: '' });
    try {
      await api(path, { method: 'POST', token, body });
      await load();
      setMsg({ type: 'ok', text: ok });
    } catch (e) { setMsg({ type: 'error', text: e.message }); }
    setBusy(false);
  };

  const status = !rec?.checkIn ? 'Not checked in' : rec.checkOut ? 'Day complete' : 'Checked in';

  return (
    <section>
      <div className={'status ' + (rec?.checkOut ? 'done' : rec?.checkIn ? 'live' : '')}>
        <span className="dot" />
        <strong>{status}</strong>
        <small>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
      </div>

      <div className="times">
        <div><span>Check-in</span><b>{fmtTime(rec?.checkIn)}</b></div>
        <div><span>Check-out</span><b>{fmtTime(rec?.checkOut)}</b></div>
      </div>

      <div className="actions">
        <button className="btn primary" disabled={busy || !!rec?.checkIn} onClick={() => act('/attendance/checkin', null, 'Checked in.')}>Check in</button>
        <button className="btn amber" disabled={busy || !rec?.checkIn || !!rec?.checkOut} onClick={() => act('/attendance/checkout', null, 'Checked out.')}>Check out</button>
      </div>

      <div className="sheet">
        <h2>Task completed</h2>
        <textarea rows={3} value={task} onChange={(e) => setTask(e.target.value)} placeholder="What did you finish today?" disabled={!rec?.checkIn} />
        <button className="btn dark" disabled={busy || !rec?.checkIn || !task.trim()} onClick={() => act('/attendance/task', { task }, 'Task saved.')}>
          {rec?.task ? 'Update task' : 'Save task'}
        </button>
        {!rec?.checkIn && <p className="hint">Check in to add your task.</p>}
      </div>

      {msg.text && <p className={msg.type === 'error' ? 'error' : 'okmsg'} role="status">{msg.text}</p>}

      <h3 className="sub">Recent days</h3>
      <ul className="list">
        {history.length === 0 && <li className="empty">No attendance yet. Check in to start.</li>}
        {history.map((h) => (
          <li key={h._id}>
            <div><b>{h.date}</b><span>{fmtTime(h.checkIn)} to {fmtTime(h.checkOut)}</span></div>
            <p>{h.task || 'No task added'}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Admin dashboard ---------- */
function Dashboard({ token }) {
  const [data, setData] = useState(null);
  const [date, setDate] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    setErr('');
    api('/admin/summary' + (date ? '?date=' + date : ''), { token })
      .then((d) => { setData(d); if (!date) setDate(d.date); })
      .catch((e) => setErr(e.message));
  }, [token, date]);

  useEffect(load, [load]);

  if (err) return <p className="error">{err}</p>;
  if (!data) return <p className="hint">Loading…</p>;
  const t = data.totals;

  return (
    <section>
      <div className="datebar">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
        <button className="btn ghost" onClick={load}>Refresh</button>
      </div>

      <div className="stats">
        <div><b>{t.checkedIn}<i>/{t.students}</i></b><span>Checked in</span></div>
        <div><b>{t.checkedOut}</b><span>Checked out</span></div>
        <div><b>{t.tasksUpdated}</b><span>Tasks updated</span></div>
      </div>

      <h3 className="sub">Students</h3>
      <ul className="list">
        {data.rows.length === 0 && <li className="empty">No students have registered yet.</li>}
        {data.rows.map((r) => (
          <li key={r.id}>
            <div>
              <b>{r.name}</b>
              <span className={'pill ' + (r.checkOut ? 'done' : r.checkIn ? 'live' : '')}>
                {r.checkOut ? 'Out ' + fmtTime(r.checkOut) : r.checkIn ? 'In ' + fmtTime(r.checkIn) : 'Absent'}
              </span>
            </div>
            <p>{r.task || 'No task update'}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Shell ---------- */
export default function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('session')); } catch { return null; }
  });
  const [tab, setTab] = useState('dashboard');

  const onAuth = (d) => { localStorage.setItem('session', JSON.stringify(d)); setSession(d); setTab(d.user.role === 'admin' ? 'dashboard' : 'me'); };
  const logout = () => { localStorage.removeItem('session'); setSession(null); };

  if (!session) return <Auth onAuth={onAuth} />;
  const { user, token } = session;
  const isAdmin = user.role === 'admin';
  const view = isAdmin ? tab : 'me';

  return (
    <div className="app">
      <header>
        <div>
          <small>{isAdmin ? 'Admin' : 'Student'}</small>
          <h1>{user.name}</h1>
        </div>
        <button className="btn ghost light" onClick={logout}>Log out</button>
      </header>
      <main>{view === 'dashboard' ? <Dashboard token={token} /> : <MyDay token={token} />}</main>
      {isAdmin && (
        <nav>
          <button className={tab === 'dashboard' ? 'on' : ''} onClick={() => setTab('dashboard')}>Dashboard</button>
          <button className={tab === 'me' ? 'on' : ''} onClick={() => setTab('me')}>My attendance</button>
        </nav>
      )}
    </div>
  );
}
