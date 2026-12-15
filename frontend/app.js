// MinuteMeet front end. Plain JavaScript, no build step.
// It only talks to the MinuteMeet backend. The backend talks to the Fiber nodes.
(() => {
  'use strict';

  // ---------- backend address ----------
  const params = new URLSearchParams(location.search);
  if (params.get('api')) localStorage.setItem('mm_api', params.get('api').replace(/\/$/, ''));
  let API = localStorage.getItem('mm_api') || (window.MINUTEMEET_API || '').replace(/\/$/, '');

  const $ = (sel, root = document) => root.querySelector(sel);
  const view = $('#view');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const short = (h) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : '');
  const fmtTime = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  async function api(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  $('#api-label').textContent = API || 'same origin';
  $('#api-change').addEventListener('click', () => {
    const next = prompt('MinuteMeet backend address (leave empty for same origin):', API);
    if (next === null) return;
    API = next.trim().replace(/\/$/, '');
    if (API) localStorage.setItem('mm_api', API);
    else localStorage.removeItem('mm_api');
    location.reload();
  });

  // ---------- connection indicator ----------
  let lastHealth = null;
  async function checkHealth() {
    const el = $('#conn');
    try {
      const h = await api('/api/health');
      lastHealth = h;
      const ready = h.student.ok && h.tutor.ok && h.channel && h.channel.state === 'ChannelReady';
      el.className = 'conn ' + (ready ? 'ok' : 'warn');
      $('.label', el).textContent = ready ? 'Fiber testnet: connected' : !h.student.ok || !h.tutor.ok ? 'Fiber node offline' : `Channel: ${h.channel ? h.channel.state : 'none'}`;
    } catch {
      lastHealth = null;
      el.className = 'conn bad';
      $('.label', el).textContent = 'Demo backend offline';
    }
    return lastHealth;
  }
  checkHealth();
  setInterval(checkHealth, 10000);

  // ---------- router ----------
  let stopCurrent = () => {};
  function route() {
    stopCurrent();
    stopCurrent = () => {};
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', (parts[0] === 'tutor') === (a.dataset.nav === 'tutor')));
    window.scrollTo(0, 0);
    if (parts[0] === 'start') return showStart(parts[1]);
    if (parts[0] === 'call') return showCall(parts[1]);
    if (parts[0] === 'receipt') return showReceipt(parts[1]);
    if (parts[0] === 'tutor') return showTutor();
    if (parts[0] === 'setup') return showSetup();
    return showFind();
  }
  window.addEventListener('hashchange', route);

  function offline(err) {
    view.innerHTML = `
      <div class="card empty">
        <h2>The live demo backend isn't reachable right now</h2>
        <p>MinuteMeet runs on our own two Fiber testnet nodes, so the live demo is only up while they are running.
        The demo video shows the full flow with real payments.</p>
        <p class="small mono">${esc(err.message)}</p>
        <p><a href="#/setup">Check node status</a></p>
      </div>`;
  }

  // ---------- 1. find an expert ----------
  async function showFind() {
    view.innerHTML = `
      <section class="hero">
        <div>
          <span class="badge real">Live on Fiber testnet</span>
          <h1>Get unstuck in 10 minutes. Pay only for the minutes you use.</h1>
          <p>Short video sessions with tutors and freelancers. You pay a little every minute, and your tutor gets it instantly. No invoice chasing, no paying for an hour you didn't need.</p>
        </div>
        <div class="how">
          <strong>How it works</strong>
          <ol>
            <li>Pick someone and set a spending cap.</li>
            <li>Each minute is paid up front over a Fiber payment channel.</li>
            <li>When money stops, the call pauses 15 seconds later.</li>
          </ol>
        </div>
      </section>
      <div class="row" style="justify-content:space-between;margin-bottom:.8rem">
        <h2 style="margin:0">Available now</h2>
        <span class="badge">Sample profiles</span>
      </div>
      <div class="grid" id="tutors"><div class="card empty">Loading…</div></div>`;
    try {
      const { tutors } = await api('/api/tutors');
      $('#tutors').innerHTML = tutors
        .map(
          (t) => `
        <article class="card tutor">
          <div class="who">
            <div class="avatar">${esc(t.avatar)}</div>
            <div><strong>${esc(t.name)}</strong><div class="muted small">${esc(t.subject)} · ${esc(t.city)}</div></div>
          </div>
          <p>${esc(t.blurb)}</p>
          <div class="row" style="justify-content:space-between">
            <div class="rate">${esc(t.ratePerMinuteCkb)} CKB <small>/ minute</small></div>
            <a class="btn" href="#/start/${encodeURIComponent(t.id)}">Start session</a>
          </div>
        </article>`
        )
        .join('');
    } catch (e) {
      offline(e);
    }
  }

  // ---------- 2. start session ----------
  async function showStart(tutorId) {
    view.innerHTML = `<div class="card empty">Loading…</div>`;
    let tutors, health, sessions;
    try {
      [{ tutors }, health, sessions] = await Promise.all([api('/api/tutors'), api('/api/health'), api('/api/sessions')]);
    } catch (e) {
      return offline(e);
    }
    const t = tutors.find((x) => x.id === tutorId);
    if (!t) return (view.innerHTML = `<div class="card empty">Tutor not found. <a href="#/">Back</a></div>`);
    const active = sessions.find((s) => s.status !== 'ended');
    const balance = health.channel && health.channel.studentBalanceCkb ? Number(health.channel.studentBalanceCkb) : 0;
    const rate = Number(t.ratePerMinuteCkb);
    const maxMinutes = Math.max(1, Math.min(30, Math.floor(balance / rate) || 1));
    const ready = health.channel && health.channel.state === 'ChannelReady';

    view.innerHTML = `
      <a href="#/" class="small">← All tutors</a>
      <h1 style="margin-top:.6rem">Session with ${esc(t.name)}</h1>
      <div class="start">
        <div class="card">
          <div class="who row"><div class="avatar">${esc(t.avatar)}</div><div><strong>${esc(t.name)}</strong><div class="muted small">${esc(t.subject)}</div></div></div>
          <p class="muted">${esc(t.blurb)}</p>
          <div class="label">Price</div>
          <div class="stat">${esc(t.ratePerMinuteCkb)} CKB <small>per minute, paid at the start of each minute</small></div>
        </div>
        <div class="card">
          <div class="label">Your balance <span class="badge">demo wallet</span></div>
          <div class="stat">${ready ? esc(health.channel.studentBalanceCkb) : '—'} <small>CKB in your Fiber channel</small></div>
          <p class="small muted">This is the real balance of the student node's payment channel to the tutor on CKB testnet.</p>
          <div class="label" style="margin-top:1rem">Spending cap</div>
          <input id="cap" type="range" min="1" max="${maxMinutes}" value="${Math.min(10, maxMinutes)}" />
          <div class="capline"><span id="capmin"></span><span id="capckb"></span></div>
          <p class="small muted">MinuteMeet never pays more than this. When you hit the cap the call pauses, and you can raise it to keep going.</p>
          <div id="start-msg"></div>
          <button class="btn big" id="join" style="width:100%;margin-top:.6rem" ${ready && !active ? '' : 'disabled'}>Join and pay first minute</button>
          ${active ? `<p class="banner warn small" style="margin-top:.8rem">A demo session is already running. <a href="#/call/${esc(active.id)}">Open it</a></p>` : ''}
          ${!ready ? `<p class="banner bad small" style="margin-top:.8rem">The payment channel isn't ready, so sessions can't start right now.</p>` : ''}
        </div>
      </div>`;
    const cap = $('#cap');
    const sync = () => {
      $('#capmin').textContent = `${cap.value} minute${cap.value === '1' ? '' : 's'}`;
      $('#capckb').textContent = `max ${(cap.value * rate).toFixed(2).replace(/\.?0+$/, '')} CKB`;
    };
    cap.addEventListener('input', sync);
    sync();
    $('#join').addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      ev.target.textContent = 'Paying minute 1 over Fiber…';
      try {
        const s = await api('/api/sessions', { method: 'POST', body: { tutorId: t.id, capMinutes: Number(cap.value) } });
        if (s.status === 'ended') {
          $('#start-msg').innerHTML = `<p class="banner bad">The first payment didn't go through, so the call didn't start. ${esc(s.lastError || '')}</p>`;
          ev.target.disabled = false;
          ev.target.textContent = 'Try again';
          return;
        }
        location.hash = `#/call/${s.id}`;
      } catch (e) {
        $('#start-msg').innerHTML = `<p class="banner bad">${esc(e.message)}</p>`;
        ev.target.disabled = false;
        ev.target.textContent = 'Join and pay first minute';
      }
    });
  }

  // ---------- 3. live call ----------
  function jitsiUrl(room, name) {
    return `https://meet.jit.si/${encodeURIComponent(room)}#config.prejoinPageEnabled=false&userInfo.displayName=%22${encodeURIComponent(name)}%22`;
  }

  async function showCall(id) {
    view.innerHTML = `<div class="card empty">Loading call…</div>`;
    let s;
    try {
      s = await api(`/api/sessions/${id}`);
    } catch (e) {
      return offline(e);
    }
    if (s.status === 'ended') return (location.hash = `#/receipt/${id}`);

    view.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:.8rem">
        <h1 style="margin:0">Live with ${esc(s.tutor.name)}</h1>
        <span class="muted small">${esc(s.tutor.subject)}</span>
      </div>
      <div class="call">
        <div>
          <div class="video" id="video"></div>
          <p class="small muted">Video by Jitsi Meet. Share the tutor dashboard link with your tutor so they can join the same room.</p>
        </div>
        <aside class="card meter">
          <div id="banner"></div>
          <div class="big-numbers">
            <div><div class="label">Time</div><div class="stat" id="elapsed">00:00</div></div>
            <div><div class="label">Paid</div><div class="stat" id="paid">0 <small>CKB</small></div></div>
          </div>
          <div>
            <div class="row" style="justify-content:space-between"><span class="label">Spending cap</span><span class="small" id="capinfo"></span></div>
            <div class="bar"><span id="capbar" style="width:0"></span></div>
          </div>
          <div class="small" id="next"></div>
          <div>
            <div class="label" style="margin-bottom:.35rem">Payments on Fiber</div>
            <ul class="feed" id="feed"></ul>
          </div>
          <div class="row no-print" id="actions"></div>
        </aside>
      </div>`;

    const video = $('#video');
    let videoState = null;
    function setVideo(on, overlayHtml) {
      const key = on ? 'on' : overlayHtml;
      if (videoState === key) return;
      videoState = key;
      if (on) {
        video.innerHTML = `<iframe allow="camera; microphone; fullscreen; display-capture; autoplay" src="${jitsiUrl(s.room, 'Student')}" title="Video call"></iframe>`;
      } else {
        video.innerHTML = `<div class="overlay"><div>${overlayHtml}</div></div>`;
      }
    }

    const seen = new Set();
    let skew = 0;
    function render() {
      skew = s.serverTime - Date.now();
      const now = Date.now() + skew;
      if (s.startedAt && (s.status === 'live' || s.status === 'grace')) $('#elapsed').textContent = fmtTime(now - s.startedAt);
      $('#paid').innerHTML = `${esc(s.totalPaidCkb)} <small>CKB</small>`;
      $('#capinfo').textContent = `${s.minutesPaid} of ${s.capMinutes} min · ${s.capCkb} CKB`;
      $('#capbar').style.width = `${Math.min(100, (s.minutesPaid / s.capMinutes) * 100)}%`;

      const reasons = {
        cap_reached: 'You reached your spending cap.',
        payment_failed: 'The last payment did not go through.',
        student_stopped: 'You stopped paying.',
      };
      const banner = $('#banner');
      if (s.status === 'live') {
        banner.innerHTML = s.autopay
          ? `<div class="banner ok">Live. Minute ${s.minutesPaid} is paid.</div>`
          : `<div class="banner warn">Auto-pay is off. The call pauses when this minute runs out.</div>`;
        setVideo(true);
      } else if (s.status === 'grace') {
        const left = Math.max(0, Math.ceil((s.graceEndsAt - now) / 1000));
        banner.innerHTML = `<div class="banner warn">${esc(reasons[s.pauseReason] || 'Payment stopped.')} Pausing in ${left}s.</div>`;
        setVideo(true);
      } else if (s.status === 'paused') {
        banner.innerHTML = `<div class="banner bad">Call paused. ${esc(reasons[s.pauseReason] || '')}</div>`;
        setVideo(false, `<h2>Call paused</h2><p>${esc(reasons[s.pauseReason] || 'Payment stopped.')}<br>Your tutor was paid for every minute so far.</p>`);
      } else if (s.status === 'starting') {
        banner.innerHTML = `<div class="banner warn">Paying minute 1…</div>`;
      }

      const next = $('#next');
      if (s.status === 'live' && s.paidUntil) {
        const left = s.paidUntil - now;
        next.innerHTML = s.paying
          ? `<span class="pill pending">paying</span> Paying the next minute now…`
          : s.autopay && s.minutesPaid < s.capMinutes
          ? `Next payment of ${esc(s.ratePerMinuteCkb)} CKB in <strong>${fmtTime(left)}</strong>`
          : `Paid time left: <strong>${fmtTime(left)}</strong>`;
      } else next.textContent = '';

      const feed = $('#feed');
      feed.innerHTML = s.payments
        .slice()
        .reverse()
        .map((p) => {
          const fresh = !seen.has(`${p.minute}-${p.status}`);
          return `<li class="${fresh && p.status === 'paid' ? 'fresh' : ''}">
            <span class="pill ${p.status === 'paid' ? '' : p.status}">${p.status === 'paid' ? 'PAID' : p.status.toUpperCase()}</span>
            <span><strong>Minute ${p.minute}</strong> · ${esc(p.amountCkb)} CKB${p.latencyMs ? ` · ${(p.latencyMs / 1000).toFixed(1)}s` : ''}<div class="hash mono" title="${esc(p.paymentHash || '')}">${esc(p.paymentHash ? short(p.paymentHash) : p.error || '')}</div></span>
            <span class="small muted">${p.settledAt ? clock(p.settledAt) : ''}</span>
          </li>`;
        })
        .join('');
      s.payments.forEach((p) => seen.add(`${p.minute}-${p.status}`));

      const actions = $('#actions');
      const want = `${s.status}-${s.autopay}`;
      if (actions.dataset.state !== want) {
        actions.dataset.state = want;
        if (s.status === 'live' && s.autopay) {
          actions.innerHTML = `<button class="btn amber" data-act="stop">Stop paying</button><button class="btn ghost" data-act="end">End call</button>`;
        } else if (s.status === 'live') {
          actions.innerHTML = `<button class="btn" data-act="resume">Turn auto-pay back on</button><button class="btn ghost" data-act="end">End call</button>`;
        } else if (s.status === 'grace' || s.status === 'paused') {
          const needCap = s.minutesPaid >= s.capMinutes;
          actions.innerHTML = `<button class="btn" data-act="resume">${needCap ? 'Add 5 minutes and resume' : 'Pay and resume'}</button><button class="btn ghost" data-act="end">End call</button>`;
        } else actions.innerHTML = '';
      }
    }

    $('#actions').addEventListener('click', async (ev) => {
      const act = ev.target.dataset && ev.target.dataset.act;
      if (!act) return;
      ev.target.disabled = true;
      try {
        if (act === 'stop') s = await api(`/api/sessions/${id}/stop-paying`, { method: 'POST' });
        if (act === 'end') {
          s = await api(`/api/sessions/${id}/end`, { method: 'POST' });
          location.hash = `#/receipt/${id}`;
          return;
        }
        if (act === 'resume') {
          if (s.status === 'live') {
            // auto-pay was off but the minute hasn't run out: switching it back on needs no payment yet
            s = await api(`/api/sessions/${id}/resume-autopay`, { method: 'POST' });
          } else {
            const body = s.minutesPaid >= s.capMinutes ? { capMinutes: Math.min(60, s.capMinutes + 5) } : {};
            $('#actions').innerHTML = `<span class="pill pending">paying</span> <span class="small">Paying over Fiber…</span>`;
            $('#actions').dataset.state = '';
            s = await api(`/api/sessions/${id}/resume`, { method: 'POST', body });
          }
        }
        $('#actions').dataset.state = '';
        render();
      } catch (e) {
        alert(e.message);
        $('#actions').dataset.state = '';
        render();
      }
    });

    render();
    const poll = setInterval(async () => {
      try {
        s = await api(`/api/sessions/${id}`);
        if (s.status === 'ended') {
          location.hash = `#/receipt/${id}`;
          return;
        }
        render();
      } catch {}
    }, 1000);
    const tick = setInterval(() => {
      if (s.startedAt && (s.status === 'live' || s.status === 'grace')) $('#elapsed').textContent = fmtTime(Date.now() + skew - s.startedAt);
    }, 250);
    stopCurrent = () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }

  // ---------- 4. receipt ----------
  async function showReceipt(id) {
    view.innerHTML = `<div class="card empty">Loading receipt…</div>`;
    let s;
    try {
      s = await api(`/api/sessions/${id}`);
    } catch (e) {
      return offline(e);
    }
    const paid = s.payments.filter((p) => p.status === 'paid');
    const duration = s.startedAt && s.endedAt ? fmtTime(s.endedAt - s.startedAt) : '—';
    view.innerHTML = `
      <div class="card" style="max-width:860px;margin:0 auto">
        <div class="row" style="justify-content:space-between">
          <h1 style="margin:0">Receipt</h1>
          <span class="badge real">Settled on Fiber testnet</span>
        </div>
        <p class="muted">Session with <strong>${esc(s.tutor.name)}</strong> · ${esc(s.tutor.subject)} · ${s.startedAt ? new Date(s.startedAt).toLocaleString() : ''}</p>
        <div class="dash-top">
          <div><div class="label">Minutes paid</div><div class="stat">${s.minutesPaid}</div></div>
          <div><div class="label">Total paid</div><div class="stat">${esc(s.totalPaidCkb)} <small>CKB</small></div></div>
          <div><div class="label">Call length</div><div class="stat">${duration}</div></div>
        </div>
        <table>
          <thead><tr><th>Minute</th><th>Amount</th><th>Payment hash</th><th>Settled</th></tr></thead>
          <tbody>
            ${paid
              .map(
                (p) => `<tr><td>${p.minute}</td><td>${esc(p.amountCkb)} CKB</td><td class="mono">${esc(p.paymentHash)}</td><td>${clock(p.settledAt)}${p.latencyMs ? `<div class="small muted">${(p.latencyMs / 1000).toFixed(1)}s</div>` : ''}</td></tr>`
              )
              .join('') || `<tr><td colspan="4" class="muted">No minutes were paid.</td></tr>`}
          </tbody>
        </table>
        <p class="small muted">Each line is a separate Fiber payment from the student node to the tutor node, confirmed as Paid on the tutor's side. ${
          s.payments.length > paid.length ? `${s.payments.length - paid.length} attempt(s) failed and were not charged.` : ''
        }</p>
        <div class="row no-print">
          <a class="btn" href="#/">Find another tutor</a>
          <button class="btn ghost" onclick="window.print()">Print or save as PDF</button>
        </div>
      </div>`;
  }

  // ---------- 5. tutor dashboard ----------
  async function showTutor() {
    view.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:.8rem">
        <h1 style="margin:0">Tutor dashboard</h1>
        <span class="badge">Demo tutor node</span>
      </div>
      <div id="dash"><div class="card empty">Loading…</div></div>`;
    const seen = new Set();
    let first = true;
    async function load() {
      let d;
      try {
        d = await api('/api/tutor/dashboard');
      } catch (e) {
        return offline(e);
      }
      const a = d.active;
      $('#dash').innerHTML = `
        <div class="dash-top">
          <div class="card"><div class="label">Earned</div><div class="stat">${esc(d.totalEarnedCkb)} <small>CKB</small></div></div>
          <div class="card"><div class="label">Minutes sold</div><div class="stat">${d.minutesSold}</div></div>
          <div class="card"><div class="label">Your side of the channel</div><div class="stat">${d.channelBalanceCkb === null ? '—' : esc(d.channelBalanceCkb)} <small>CKB</small></div></div>
        </div>
        <div class="card" style="margin-bottom:1rem">
          ${
            a
              ? `<div class="row" style="justify-content:space-between">
                  <div><div class="label">Now</div><strong>${a.status === 'live' ? 'In a paid session' : a.status === 'grace' ? 'Student payment stopped, pausing soon' : 'Session paused, no payment'}</strong>
                  <div class="muted small">${a.minutesPaid} minute(s) paid so far · ${esc(a.totalPaidCkb)} CKB · cap ${a.capMinutes} min</div></div>
                  <a class="btn" target="_blank" rel="noopener" href="${jitsiUrl(a.room, 'Tutor')}">Join the call</a>
                </div>`
              : `<div class="muted">No session right now. Payments appear here the second they land.</div>`
          }
        </div>
        <div class="card">
          <div class="label" style="margin-bottom:.4rem">Payments received</div>
          <ul class="feed" style="max-height:none">
            ${
              d.payments
                .map((p) => {
                  const k = p.paymentHash;
                  const fresh = !first && !seen.has(k);
                  return `<li class="${fresh ? 'fresh' : ''}"><span class="pill">+${esc(p.amountCkb)} CKB</span><span>Minute ${p.minute} · session ${esc(p.sessionId)}<div class="hash mono" title="${esc(p.paymentHash)}">${esc(short(p.paymentHash))}</div></span><span class="small muted">${clock(p.settledAt)}</span></li>`;
                })
                .join('') || `<li class="muted" style="display:block">Nothing yet.</li>`
            }
          </ul>
        </div>`;
      d.payments.forEach((p) => seen.add(p.paymentHash));
      first = false;
    }
    await load();
    const iv = setInterval(load, 2000);
    stopCurrent = () => clearInterval(iv);
  }

  // ---------- node status (for setup and judges) ----------
  async function showSetup() {
    view.innerHTML = `<div class="setup"><h1>Node status</h1><div id="st" class="card">Loading…</div></div>`;
    try {
      const [h, n] = await Promise.all([api('/api/health'), api('/api/nodes')]);
      $('#st').innerHTML = `
        <table>
          <tr><th>Student node</th><td>${h.student.ok ? `online · v${esc(h.student.version)} · ${h.student.peers} peer(s)` : `<span class="badge red">offline</span> ${esc(h.student.error)}`}</td></tr>
          <tr><th>Tutor node</th><td>${h.tutor.ok ? `online · v${esc(h.tutor.version)} · ${h.tutor.peers} peer(s)` : `<span class="badge red">offline</span> ${esc(h.tutor.error)}`}</td></tr>
          <tr><th>Channel</th><td>${h.channel ? esc(h.channel.state) + (h.channel.studentBalanceCkb ? ` · student ${esc(h.channel.studentBalanceCkb)} CKB / tutor ${esc(h.channel.tutorSideCkb)} CKB` : '') : '—'}</td></tr>
          <tr><th>Student CKB address</th><td class="mono">${esc(n.student.ckbAddress || n.student.error)}</td></tr>
          <tr><th>Tutor CKB address</th><td class="mono">${esc(n.tutor.ckbAddress || n.tutor.error)}</td></tr>
        </table>`;
    } catch (e) {
      $('#st').innerHTML = `<p class="banner bad">${esc(e.message)}</p>`;
    }
  }

  route();
})();
