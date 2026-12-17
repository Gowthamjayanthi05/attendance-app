// Static version: all data lives on the phone (localStorage). No server needed.
const KEY = 'attendance-db-v1';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const at = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };

function seed() {
  const t = today();
  const users = [
    { id: 'a1', name: 'Admin', email: 'admin@example.com', password: 'admin123', role: 'admin' },
    { id: 's1', name: 'Arun Kumar', email: 'arun@example.com', password: 'student123', role: 'student' },
    { id: 's2', name: 'Priya S', email: 'priya@example.com', password: 'student123', role: 'student' },
    { id: 's3', name: 'Karthik R', email: 'karthik@example.com', password: 'student123', role: 'student' }
  ];
  const records = [
    { _id: 'r1', user: 's1', date: t, checkIn: at(9, 5), checkOut: at(15, 0), task: 'Finished login page design', taskAt: at(14, 40) },
    { _id: 'r2', user: 's2', date: t, checkIn: at(9, 20), task: 'Working on API integration', taskAt: at(11, 0) }
  ];
  return { users, records };
}

const load = () => {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignore */ }
  if (!d) { d = seed(); save(d); }
  return d;
};
const save = (d) => localStorage.setItem(KEY, JSON.stringify(d));
const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const uid = () => Math.random().toString(36).slice(2, 10);

export async function api(path, { method = 'GET', body, token } = {}) {
  await new Promise((r) => setTimeout(r, 120));
  const fail = (m) => { throw new Error(m); };
  const db = load();
  const [route, query] = path.split('?');
  const me = token ? db.users.find((u) => 'tok-' + u.id === token) : null;
  const rec = (uidv, date = today()) => db.records.find((r) => r.user === uidv && r.date === date);

  if (route === '/auth/register') {
    const { name, email, password } = body || {};
    if (!name || !email || !password || password.length < 6) fail('Enter name, email and a password of 6+ characters.');
    if (db.users.some((u) => u.email === email.toLowerCase().trim())) fail('This email is already registered.');
    const user = { id: uid(), name: name.trim(), email: email.toLowerCase().trim(), password, role: 'student' };
    db.users.push(user); save(db);
    return { token: 'tok-' + user.id, user: pub(user) };
  }
  if (route === '/auth/login') {
    const user = db.users.find((u) => u.email === (body?.email || '').toLowerCase().trim() && u.password === body?.password);
    if (!user) fail('Email or password is wrong.');
    return { token: 'tok-' + user.id, user: pub(user) };
  }

  if (!me) fail('Please log in again.');

  if (route === '/attendance/today') return { date: today(), record: rec(me.id) || null };
  if (route === '/attendance/history') {
    return { history: db.records.filter((r) => r.user === me.id).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 14) };
  }
  if (route === '/attendance/checkin') {
    let r = rec(me.id);
    if (r?.checkIn) fail('You already checked in today.');
    if (!r) { r = { _id: uid(), user: me.id, date: today() }; db.records.push(r); }
    r.checkIn = new Date().toISOString(); save(db);
    return { record: r };
  }
  if (route === '/attendance/checkout') {
    const r = rec(me.id);
    if (!r?.checkIn) fail('Check in first.');
    if (r.checkOut) fail('You already checked out today.');
    r.checkOut = new Date().toISOString(); save(db);
    return { record: r };
  }
  if (route === '/attendance/task') {
    const task = (body?.task || '').trim();
    if (!task) fail('Write what you completed.');
    const r = rec(me.id);
    if (!r?.checkIn) fail('Check in before updating your task.');
    r.task = task; r.taskAt = new Date().toISOString(); save(db);
    return { record: r };
  }
  if (route === '/admin/summary') {
    if (me.role !== 'admin') fail('Admins only.');
    const date = new URLSearchParams(query || '').get('date') || today();
    const rows = db.users.filter((u) => u.role === 'student').sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
      const r = rec(s.id, date);
      return { id: s.id, name: s.name, email: s.email, checkIn: r?.checkIn || null, checkOut: r?.checkOut || null, task: r?.task || null, taskAt: r?.taskAt || null };
    });
    return {
      date,
      totals: {
        students: rows.length,
        checkedIn: rows.filter((r) => r.checkIn).length,
        checkedOut: rows.filter((r) => r.checkOut).length,
        tasksUpdated: rows.filter((r) => r.task).length
      },
      rows
    };
  }
  fail('Not found.');
}

export const fmtTime = (t) =>
  t ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—';
