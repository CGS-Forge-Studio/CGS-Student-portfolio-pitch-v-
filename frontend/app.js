const API_BASE = (window.CGS_API_URL || 'https://cgs-attendance-prototype.onrender.com/api').replace(/\/+$/, '');
const STORAGE_KEY = 'cgs_portfolio_auth';

let auth = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
let portfolio = null;
let loadingPortfolio = false;
let apiError = '';
let page = auth?.accessToken ? 'overview' : 'signin';
let month = new Date(2026, 10, 1);
let filter = 'All days';
let achievementFilter = 'All';
let showAchForm = false;
let showVaultForm = false;
let actionFeedback = '';

const app = document.querySelector('#app');

const STATUS_LABEL = { pre: 'Present', ab: 'Absent', od: 'OD' };

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (auth?.accessToken) {
    headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Request failed (${res.status})`);
  }
  return data;
}

async function loginWithCredentials(email, password) {
  const data = await apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim(), password }),
  });
  auth = data;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
  page = 'overview';
  await loadPortfolio();
}

async function loadPortfolio() {
  const roll = auth?.user?.rollNumber || '11c01';
  loadingPortfolio = true;
  apiError = '';
  render();
  try {
    portfolio = await apiFetch(`/portfolio/${encodeURIComponent(roll)}`);
  } catch (err) {
    apiError = err.message || 'Could not load portfolio from Central Memory.';
  } finally {
    loadingPortfolio = false;
    render();
  }
}

function getAttendanceList() {
  return (portfolio?.recentAttendance || []).map((r) => ({
    date: r.date,
    status: STATUS_LABEL[r.status] || r.status,
  }));
}

function getAverageScore() {
  const recs = portfolio?.academicRecords || [];
  if (!recs.length) return 0;
  const sum = recs.reduce((acc, r) => acc + (r.marks / (r.maxMarks || 100)) * 100, 0);
  return Number((sum / recs.length).toFixed(1));
}

function getHighestSubject() {
  const recs = portfolio?.academicRecords || [];
  if (!recs.length) return { subject: '—', pct: 0 };
  const top = recs.slice().sort((a, b) => (b.marks / (b.maxMarks || 100)) - (a.marks / (a.maxMarks || 100)))[0];
  return { subject: top.subject, pct: Math.round((top.marks / (top.maxMarks || 100)) * 100) };
}

function shell(content) {
  const student = portfolio?.student || { name: auth?.user?.name || '11c01', rollNumber: auth?.user?.rollNumber || '11c01', className: '11-C' };
  const initials = (student.rollNumber || student.name || '11').slice(-2).toUpperCase();
  const crumb =
    page === 'overview' ? 'Overview' :
    page === 'academics' ? 'Academic record' :
    page === 'vault' ? 'Digital vault' :
    page[0].toUpperCase() + page.slice(1);

  app.innerHTML = `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand"><span class="mark"><img src="/logo.svg" alt=""></span><span><b>CGS HUB</b><small>Student portfolio</small></span></div>
      <div class="nav-label">MY SPACE</div>
      <nav>${[
        ['overview', '⌂', 'Overview'],
        ['attendance', '◷', 'Attendance'],
        ['academics', '▤', 'Academic record'],
        ['achievements', '✧', 'Achievements'],
        ['vault', '▧', 'Digital vault'],
      ].map(([id, ico, label]) => `<button class="nav ${page === id ? 'active' : ''}" data-page="${id}"><span>${ico}</span>${label}</button>`).join('')}</nav>
      <div class="side-note"><span class="note-icon">✦</span><b>Central Memory</b><small>Live sync with CGS Attendance &amp; CGS Admin Hub.</small></div>
    </aside>
    <main class="main">
      <header class="topbar">
        <div class="crumb">My portfolio <span>/</span> <b>${crumb}</b></div>
        <div class="account">
          <button class="refresh-btn" id="refresh-btn" title="Refresh from Central Memory">↻ Sync</button>
          <button class="avatar" id="account">${esc(initials)}</button>
          <span><b>${esc(student.name)} (${esc(student.rollNumber)})</b><small>Class ${esc(student.className)}</small></span>
          <button class="dots" id="menu" aria-label="Account options">•••</button>
          <div class="popover hidden" id="popover">
            <strong>${esc(student.name)}</strong>
            <small>Email: ${esc(auth?.user?.email || `${student.rollNumber}@cgs.edu`)}</small>
            <small>Roll: ${esc(student.rollNumber)} · Class ${esc(student.className)}</small>
            <button id="logout">Sign out</button>
          </div>
        </div>
      </header>
      <section class="content">
        ${apiError ? `<div class="banner-err">${esc(apiError)}</div>` : ''}
        ${actionFeedback ? `<div class="banner-ok">${esc(actionFeedback)}</div>` : ''}
        ${loadingPortfolio && !portfolio ? '<div class="panel"><p>Loading live student data from CGS Central Memory...</p></div>' : content}
      </section>
    </main>
  </div>`;
  bindShell();
}

function bindShell() {
  document.querySelectorAll('[data-page]').forEach((b) => {
    b.onclick = () => {
      page = b.dataset.page;
      actionFeedback = '';
      render();
    };
  });
  document.querySelector('#refresh-btn').onclick = () => loadPortfolio();
  document.querySelector('#account').onclick = () => {
    const s = portfolio?.student;
    alert(`Student: ${s?.name || auth?.user?.name}\nRoll: ${s?.rollNumber || auth?.user?.rollNumber}\nClass: ${s?.className || '11-C'}`);
  };
  document.querySelector('#menu').onclick = () => document.querySelector('#popover').classList.toggle('hidden');
  document.querySelector('#logout').onclick = () => {
    auth = null;
    portfolio = null;
    localStorage.removeItem(STORAGE_KEY);
    page = 'signin';
    render();
  };
}

function title(eyebrow, heading, sub) {
  return `<div class="page-title"><div><span class="eyebrow">${eyebrow}</span><h1>${heading}</h1><p>${sub}</p></div></div>`;
}

function overview() {
  const att = portfolio?.attendanceSummary || { percentage: 0, totalDays: 0, present: 0, absent: 0, onDuty: 0 };
  const avgScore = getAverageScore();
  const achCount = (portfolio?.achievements || []).length;
  const vaultCount = (portfolio?.vaultItems || []).length;
  const recsCount = (portfolio?.academicRecords || []).length;

  return `${title('CGS CENTRAL MEMORY', 'A semester in progress', 'Live academic, attendance, and portfolio record synced across CGS Hub.')}
  <section class="hero">
    <div>
      <span class="eyebrow">KEEP GROWING</span>
      <h2>Your effort is adding up.</h2>
      <p>You’ve shown up for <b>${att.percentage}%</b> of your recorded school days (${att.present} present, ${att.onDuty} OD, ${att.absent} absent).</p>
      <button class="primary" data-jump="attendance">View attendance <span>↗</span></button>
    </div>
    <div class="hero-art"><div class="orb">✦</div><div class="orbit"></div></div>
  </section>
  <div class="section-head"><div><h2>Your snapshot</h2><p>Synced live from Supabase PostgreSQL.</p></div></div>
  <div class="metrics">
    <article><i>◷</i><small>Attendance</small><b>${att.percentage}%</b><span>${att.totalDays} recorded days</span></article>
    <article><i>↗</i><small>Average score</small><b>${avgScore}%</b><span>Across ${recsCount} subjects</span></article>
    <article><i>✧</i><small>Achievements</small><b>${achCount}</b><span>Verified milestones</span></article>
    <article><i>▧</i><small>Digital vault</small><b>${vaultCount}</b><span>Google &amp; Canva links</span></article>
  </div>
  <div class="lower">
    <section class="panel">
      <div class="panel-head"><div><h3>Attendance rhythm</h3><p>Live records from CGS Attendance</p></div><button class="link" data-jump="attendance">Full record ↗</button></div>
      ${calendar()}
      <div class="legend"><span><i class="present"></i>Present</span><span><i class="od"></i>OD</span><span><i class="absent"></i>Absent</span></div>
    </section>
    <section class="panel notices">
      <h3>Central Memory</h3>
      <p>Connected apps &amp; status.</p>
      <div><span>✦</span><b>Connected to NestJS API</b><small>Attendance updates from teachers appear here automatically.</small></div>
    </section>
  </div>`;
}

function calendar() {
  const attendance = getAttendanceList();
  const y = month.getFullYear(), m = month.getMonth();
  const offset = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const map = Object.fromEntries(attendance.map((x) => [x.date, x.status.toLowerCase()]));
  return `<div class="calendar">
    <div class="cal-head"><button data-month="-1">‹</button><b>${month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</b><button data-month="1">›</button></div>
    <div class="week">${'SMTWTFS'.split('').map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="days">${'<i></i>'.repeat(offset)}${Array.from({ length: days }, (_, i) => {
      const d = String(i + 1).padStart(2, '0');
      const key = `${y}-${String(m + 1).padStart(2, '0')}-${d}`;
      const st = map[key] || '';
      return `<button class="${st}" data-date="${key}">${i + 1}</button>`;
    }).join('')}</div>
  </div>`;
}

function attendancePage() {
  const att = portfolio?.attendanceSummary || { percentage: 0, totalDays: 0, present: 0, absent: 0, onDuty: 0 };
  const attendance = getAttendanceList();
  const rows = attendance.filter((x) => filter === 'All days' || x.status === filter);
  return `${title('YOUR RECORD', 'Attendance', 'Synced live from the CGS Attendance teacher portal.')}
  <div class="att-summary">
    <div><span>ATTENDANCE</span><b>${att.percentage}%</b></div>
    <div>
      <h2>You’re building a good habit.</h2>
      <p>Present and On-Duty (OD) days both count toward your attendance percentage.</p>
      <div class="counts"><span>Present days <b>${att.present}</b></span><span>OD days <b>${att.onDuty}</b></span><span>Absent days <b>${att.absent}</b></span></div>
    </div>
  </div>
  <div class="lower attendance-lower">
    <section class="panel"><div class="panel-head"><div><h3>Attendance calendar</h3><p>Live daily status</p></div></div>${calendar()}<div class="legend"><span><i class="present"></i>Present</span><span><i class="od"></i>OD</span><span><i class="absent"></i>Absent</span></div></section>
    <section class="panel">
      <div class="panel-head"><div><h3>Daily attendance log</h3><p>Most recent first</p></div><select id="filter">${['All days', 'Present', 'Absent', 'OD'].map((x) => `<option ${filter === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="table"><div class="thead"><b>DATE</b><b>STATUS</b></div>${rows.length ? rows.map((x) => `<div class="tr"><span>${new Date(`${x.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</span><span class="badge ${x.status.toLowerCase()}">${x.status}</span></div>`).join('') : '<div class="tr"><span>No matching records</span><span>—</span></div>'}</div>
    </section>
  </div>`;
}

function academicsPage() {
  const recs = portfolio?.academicRecords || [];
  const avg = getAverageScore();
  const top = getHighestSubject();
  const subjects = [...new Set(recs.map((x) => x.subject))];
  return `${title('YOUR LEARNING', 'Academic record', 'Live term marks and grades from CGS Central Memory.')}
  <div class="metrics">
    <article><i>↗</i><small>Average score</small><b>${avg}%</b><span>Across ${recs.length} subjects</span></article>
    <article><i>★</i><small>Highest subject</small><b>${top.pct}%</b><span>${esc(top.subject)}</span></article>
    <article><i>▤</i><small>Subjects</small><b>${subjects.length}</b><span>Term 1 - 2026</span></article>
    <article><i>✦</i><small>Standing</small><b>${avg >= 90 ? 'A+' : avg >= 80 ? 'A' : 'B+'}</b><span>Overall grade</span></article>
  </div>
  <section class="panel table-panel">
    <div class="panel-head"><div><h3>Assessment record</h3><p>Term results</p></div><select id="subject"><option>All subjects</option>${subjects.map((x) => `<option>${esc(x)}</option>`).join('')}</select></div>
    <div class="table" id="assessment-table"></div>
  </section>`;
}

function assessmentRows() {
  const recs = portfolio?.academicRecords || [];
  const s = document.querySelector('#subject')?.value || 'All subjects';
  document.querySelector('#assessment-table').innerHTML = `
    <div class="thead four"><b>SUBJECT</b><b>TERM &amp; REMARKS</b><b>MAX MARKS</b><b>SCORE</b></div>
    ${recs.filter((x) => s === 'All subjects' || x.subject === s).map((x) => `
      <div class="tr four">
        <b>${esc(x.subject)}</b>
        <span>${esc(x.term)}${x.remarks ? ` · ${esc(x.remarks)}` : ''}</span>
        <span>${x.maxMarks}</span>
        <b>${x.marks}% <em>${esc(x.grade || '')}</em></b>
      </div>`).join('')}`;
}

function achievementsPage() {
  const list = portfolio?.achievements || [];
  const cats = ['All', ...new Set(list.map((a) => a.category))];
  const filtered = list.filter((a) => achievementFilter === 'All' || a.category === achievementFilter);

  return `${title('MILESTONES', 'Achievements made', 'Verified awards and competition milestones.')}
  <div class="toolbar-row">
    <div class="filters">${cats.map((c) => `<button class="${achievementFilter === c ? 'selected' : ''}" data-ach-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <button class="primary" id="toggle-ach-form">${showAchForm ? 'Close form' : '＋ Add achievement'}</button>
  </div>
  ${showAchForm ? `
  <form class="panel inline-form" id="ach-form">
    <h3>Add new achievement</h3>
    <div class="form-grid">
      <label>Title<input name="title" required placeholder="e.g., Inter-School Science Expo"></label>
      <label>Category<select name="category"><option>Academic</option><option>Competition</option><option>Club</option><option>Sports</option></select></label>
      <label>Awarded date<input name="awardedDate" type="date" required value="2026-11-28"></label>
      <label>Certificate URL (optional)<input name="certificateUrl" type="url" placeholder="https://www.canva.com/design/..."></label>
    </div>
    <label>Description<input name="description" placeholder="Short summary of the milestone"></label>
    <div class="form-actions"><button type="submit" class="primary">Save to Central Memory</button></div>
  </form>` : ''}
  <div class="achievement-grid">
    ${filtered.map((a, i) => `
      <article class="panel achievement">
        <span class="trophy">${['✧', '♧', '⚙', '✦', '★'][i % 5]}</span>
        <span class="badge">${esc(a.category)}</span>
        <h3>${esc(a.title)}</h3>
        <p>${esc(a.description || 'Verified student milestone')}</p>
        <b>${esc(a.verifiedBy || 'CGS Faculty')}</b>
        <small>${esc(a.awardedDate)}</small>
        <div class="card-actions">
          ${a.certificateUrl ? `<a class="ext-link" href="${esc(a.certificateUrl)}" target="_blank" rel="noopener noreferrer">View certificate ↗</a>` : '<span></span>'}
          <button type="button" class="del-btn" data-del-ach="${a.id}">Delete</button>
        </div>
      </article>`).join('')}
  </div>`;
}

function vaultPage() {
  const items = portfolio?.vaultItems || [];
  return `${title('YOUR SPACE', 'Digital vault', 'Google Workspace documents and Canva Education designs.')}
  <section class="vault-summary panel">
    <div>
      <span>CONNECTED VAULT ITEMS</span>
      <b>${items.length} <small>linked assets</small></b>
      <div class="meter"><i style="width:${Math.min(100, items.length * 15)}%"></i></div>
      <small>Stored in CGS Central Memory · Audited for Admin Hub</small>
    </div>
    <button class="primary" id="toggle-vault-form">${showVaultForm ? 'Close form' : '＋ Add vault link'}</button>
  </section>
  ${showVaultForm ? `
  <form class="panel inline-form" id="vault-form">
    <h3>Add Google Workspace or Canva link</h3>
    <div class="form-grid">
      <label>Title<input name="title" required placeholder="e.g., Physics Lab Presentation"></label>
      <label>Provider<select name="provider"><option value="GOOGLE_WORKSPACE">Google Workspace</option><option value="CANVA">Canva</option></select></label>
      <label>Item type<select name="itemType"><option value="DOCUMENT">Document</option><option value="DESIGN">Design</option><option value="CERTIFICATE">Certificate</option></select></label>
      <label>URL<input name="url" type="url" required placeholder="https://docs.google.com/... or https://www.canva.com/..."></label>
    </div>
    <div class="form-actions"><button type="submit" class="primary">Save link to Central Memory</button></div>
  </form>` : ''}
  <div class="file-grid">
    ${items.map((f, i) => `
      <article class="panel file">
        <div class="file-icon ${['lav', 'cor', 'min', 'sto'][i % 4]}">${esc(f.itemType)}</div>
        <b>${esc(f.title)}</b>
        <span>${esc(f.provider.replace('_', ' '))}</span>
        <div class="card-actions">
          <a class="ext-link" href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Open link ↗</a>
          <button type="button" class="del-btn" data-del-vault="${f.id}">Delete</button>
        </div>
      </article>`).join('')}
  </div>`;
}

function signin() {
  app.innerHTML = `
  <main class="signin">
    <section>
      <div class="brand"><span class="mark"><img src="/logo.svg" alt=""></span><span><b>CGS HUB</b><small>Student portfolio</small></span></div>
      <div class="sign-story">
        <span class="eyebrow">YOUR NEXT CHAPTER STARTS HERE</span>
        <h1>Every step forward belongs in your story.</h1>
        <p>Connected to CGS Central Memory — live attendance, academic records, achievements, and your digital vault in one place.</p>
      </div>
    </section>
    <form class="sign-card" id="signform">
      <span class="eyebrow">STUDENT PORTFOLIO</span>
      <h2>Welcome to your space.</h2>
      <p>Sign in with your CGS student email or use the demo account (11c01@cgs.edu).</p>
      <label>Email<input name="email" type="email" required value="11c01@cgs.edu" placeholder="11c01@cgs.edu"></label>
      <label>Password<input name="password" required type="password" value="Student@CGS2026" placeholder="Enter your password"></label>
      <button class="primary" type="submit">Sign in</button>
      <div class="or">OR CONTINUE WITH</div>
      <div class="demo"><span class="avatar">01</span><span><b>Student 11c01</b><small>Class 11-C · Central Memory</small></span><i>LIVE DB</i></div>
      <button type="button" class="primary" id="demo">Continue with demo account　→</button>
      <small class="hint">Connected to ${esc(API_BASE)}</small>
      <p id="sign-message"></p>
    </form>
  </main>`;

  const msgEl = document.querySelector('#sign-message');
  document.querySelector('#demo').onclick = async () => {
    msgEl.textContent = 'Signing in to Central Memory...';
    try {
      await loginWithCredentials('11c01@cgs.edu', 'Student@CGS2026');
    } catch (err) {
      msgEl.textContent = err.message;
    }
  };
  document.querySelector('#signform').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    msgEl.textContent = 'Signing in...';
    try {
      await loginWithCredentials(fd.get('email'), fd.get('password'));
    } catch (err) {
      msgEl.textContent = err.message;
    }
  };
}

function render() {
  if (page === 'signin') return signin();
  shell(
    page === 'overview' ? overview() :
    page === 'attendance' ? attendancePage() :
    page === 'academics' ? academicsPage() :
    page === 'achievements' ? achievementsPage() :
    vaultPage()
  );

  document.querySelectorAll('[data-jump]').forEach((b) => {
    b.onclick = () => {
      page = b.dataset.jump;
      render();
    };
  });
  document.querySelectorAll('[data-month]').forEach((b) => {
    b.onclick = () => {
      month = new Date(month.getFullYear(), month.getMonth() + Number(b.dataset.month), 1);
      render();
    };
  });
  document.querySelectorAll('[data-date]').forEach((b) => {
    b.onclick = () => {
      page = 'attendance';
      render();
    };
  });

  const f = document.querySelector('#filter');
  if (f) f.onchange = () => { filter = f.value; render(); };

  const subject = document.querySelector('#subject');
  if (subject) { assessmentRows(); subject.onchange = assessmentRows; }

  document.querySelectorAll('[data-ach-cat]').forEach((b) => {
    b.onclick = () => {
      achievementFilter = b.dataset.achCat;
      render();
    };
  });

  const toggleAch = document.querySelector('#toggle-ach-form');
  if (toggleAch) toggleAch.onclick = () => { showAchForm = !showAchForm; render(); };

  const achForm = document.querySelector('#ach-form');
  if (achForm) {
    achForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(achForm);
      const roll = portfolio?.student?.rollNumber || auth?.user?.rollNumber || '11c01';
      try {
        await apiFetch(`/portfolio/${encodeURIComponent(roll)}/achievements`, {
          method: 'POST',
          body: JSON.stringify({
            title: fd.get('title'),
            category: fd.get('category'),
            awardedDate: fd.get('awardedDate'),
            certificateUrl: fd.get('certificateUrl') || undefined,
            description: fd.get('description') || undefined,
          }),
        });
        showAchForm = false;
        actionFeedback = 'Achievement saved to Central Memory & logged to Audit Trail.';
        await loadPortfolio();
      } catch (err) {
        apiError = err.message;
        render();
      }
    };
  }

  const toggleVault = document.querySelector('#toggle-vault-form');
  if (toggleVault) toggleVault.onclick = () => { showVaultForm = !showVaultForm; render(); };

  const vaultForm = document.querySelector('#vault-form');
  if (vaultForm) {
    vaultForm.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(vaultForm);
      const roll = portfolio?.student?.rollNumber || auth?.user?.rollNumber || '11c01';
      try {
        await apiFetch(`/portfolio/${encodeURIComponent(roll)}/vault`, {
          method: 'POST',
          body: JSON.stringify({
            title: fd.get('title'),
            provider: fd.get('provider'),
            itemType: fd.get('itemType'),
            url: fd.get('url'),
          }),
        });
        showVaultForm = false;
        actionFeedback = 'Vault link saved to Central Memory & logged to Audit Trail.';
        await loadPortfolio();
      } catch (err) {
        apiError = err.message;
        render();
      }
    };
  }

  document.querySelectorAll('[data-del-ach]').forEach((btn) => {
    btn.onclick = async () => {
      const roll = portfolio?.student?.rollNumber || auth?.user?.rollNumber || '11c01';
      try {
        await apiFetch(`/portfolio/${encodeURIComponent(roll)}/achievements/${btn.dataset.delAch}`, { method: 'DELETE' });
        actionFeedback = 'Achievement deleted from Central Memory.';
        await loadPortfolio();
      } catch (err) {
        apiError = err.message;
        render();
      }
    };
  });

  document.querySelectorAll('[data-del-vault]').forEach((btn) => {
    btn.onclick = async () => {
      const roll = portfolio?.student?.rollNumber || auth?.user?.rollNumber || '11c01';
      try {
        await apiFetch(`/portfolio/${encodeURIComponent(roll)}/vault/${btn.dataset.delVault}`, { method: 'DELETE' });
        actionFeedback = 'Vault link deleted from Central Memory.';
        await loadPortfolio();
      } catch (err) {
        apiError = err.message;
        render();
      }
    };
  });
}

if (auth?.accessToken) {
  loadPortfolio();
} else {
  render();
}
