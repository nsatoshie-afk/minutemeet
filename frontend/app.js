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

  // ---------- recorded replay available? ----------
  const replayReady = fetch('replay.json', { method: 'HEAD', cache: 'no-cache' }).then((r) => r.ok).catch(() => false);
  function showReplayLinks() {
    replayReady.then((ok) => ok && document.querySelectorAll('.replay-link').forEach((el) => (el.hidden = false)));
  }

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
    if (parts[0] === 'replay') return showReplay();
    return showFind();
  }
  window.addEventListener('hashchange', route);

  function offlineCard(err) {
    return `
      <div class="card empty">
        <h2>The live demo is off right now</h2>
        <p>MinuteMeet runs on our own two Fiber testnet nodes, so live calls only work while our PC and nodes are on.
        You can watch a replay of a real session from those nodes, or the demo video, which shows the full flow live.</p>
        <p class="row" style="justify-content:center"><a class="btn replay-link" hidden href="#/replay">Watch a replay of a real testnet session</a><a class="btn ghost" href="#/setup">Check node status</a></p>
        <p class="small muted">Details: ${esc(err.message)}</p>
      </div>`;
  }

  function offline(err) {
    view.innerHTML = offlineCard(err);
    showReplayLinks();
  }

  // ---------- 1. find an expert ----------
  async function showFind() {
    view.innerHTML = `
      <section class="hero">
        <div>
          <span class="badge real">Runs on Fiber testnet</span>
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
          <p class="small replay-link" hidden style="margin:.6rem 0 0"><a href="#/replay">Watch a replay of a real testnet session</a></p>
        </div>
      </section>
      <div class="row" style="justify-content:space-between;margin-bottom:.8rem">
        <h2 style="margin:0">Available now</h2>
        <span class="badge">Sample profiles</span>
      </div>
      <div class="grid" id="tutors"><div class="card empty">Loading…</div></div>`;
    showReplayLinks();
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
      // Keep the product explanation visible and put the offline note where the tutor list goes.
      $('#tutors').outerHTML = offlineCard(e);
      showReplayLinks();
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


  // ---------- replay of a real recorded session ----------
  // Plays back replay.json, which was exported from a real session on our own two Fiber testnet nodes
  // (backend/scripts/export-replay.js). Nothing is paid while it plays. Payment times and hashes are recorded;
  // the pause and end times are worked out from the session's rules (cap reached, then 15 s grace).
  async function showReplay() {
    view.innerHTML = `<div class="card empty">Loading replay…</div>`;
    let r;
    try {
      const res = await fetch('replay.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`replay.json not found (${res.status})`);
      r = await res.json();
    } catch (e) {
      view.innerHTML = `<div class="card empty"><h2>No replay recorded yet</h2><p class="small mono">${esc(e.message)}</p></div>`;
      return;
    }
    const s = r.session;
    const paidList = s.payments.filter((p) => p.status === 'paid');
    const t0 = s.createdAt;
    const graceStart = s.pauseReason ? s.startedAt + s.minutesPaid * r.minuteMs : null;
    const pausedAt = graceStart ? graceStart + r.graceMs : null;
    let endAt = s.endedAt || (pausedAt ? pausedAt + 4000 : (paidList.length ? paidList[paidList.length - 1].settledAt + 4000 : t0));
    if (graceStart && s.endedAt && s.endedAt < graceStart) endAt = s.endedAt;
    const total = endAt - t0;
    const date = new Date(r.recordedAt);

    view.innerHTML = `
      <div class="banner warn" style="margin-bottom:.9rem">
        <strong>Replay.</strong> This is a recording of a real session between our two Fiber nodes on CKB testnet,
        recorded ${esc(date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}. Nothing is being paid right now.
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:.8rem">
        <h1 style="margin:0">Session with ${esc(s.tutor.name)}</h1>
        <div class="row small" id="speeds">
          <span class="muted">Speed</span>
          <button class="btn ghost" data-speed="1">1x</button>
          <button class="btn ghost" data-speed="4">4x</button>
          <button class="btn ghost" data-speed="10">10x</button>
          <button class="btn ghost" data-speed="restart">Restart</button>
          <button class="btn ghost" data-speed="end">Skip to receipt</button>
        </div>
      </div>
      <div class="call">
        <div>
          <div class="video" id="video"><div class="overlay"><div>
            <div class="avatar" style="margin:0 auto .6rem;width:64px;height:64px;font-size:1.6rem">${esc(s.tutor.avatar)}</div>
            <h2>Video is not part of the replay</h2>
            <p>In the live app this area is the Jitsi video call.<br>The payments on the right are the real ones from this session.</p>
          </div></div></div>
          <p class="small muted" id="speednote"></p>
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
            <div class="label" style="margin-bottom:.35rem">Payments on Fiber (recorded)</div>
            <ul class="feed" id="feed"></ul>
          </div>
        </aside>
      </div>
      <div id="replay-receipt"></div>`;

    const rate = Number(s.ratePerMinuteCkb);
    const fmtCkb = (n) => String(Math.round(n * 1e8) / 1e8);
    let speed = 4;
    let vt = 0; // replay time in ms since t0
    let last = performance.now();
    let done = false;
    const seen = new Set();

    function setSpeed(x) {
      speed = x;
      document.querySelectorAll('#speeds [data-speed]').forEach((b) => b.classList.toggle('active', b.dataset.speed === String(x)));
      $('#speednote').textContent = speed === 1 ? 'Playing at real speed.' : `Playing at ${speed}x speed. Each paid minute in the recording was ${Math.round(r.minuteMs / 1000)} seconds long.`;
    }

    function render() {
      const now = t0 + vt;
      const paidNow = paidList.filter((p) => p.settledAt <= now);
      const minutesPaid = paidNow.length;
      let status = 'starting';
      if (s.startedAt && now >= s.startedAt) status = 'live';
      if (graceStart && now >= graceStart) status = 'grace';
      if (pausedAt && now >= pausedAt) status = 'paused';
      if (s.endedAt && now >= s.endedAt) status = 'ended';

      const callEnd = Math.min(now, s.endedAt || Infinity, pausedAt || Infinity);
      $('#elapsed').textContent = s.startedAt && now >= s.startedAt ? fmtTime(callEnd - s.startedAt) : '00:00';
      $('#paid').innerHTML = `${esc(fmtCkb(minutesPaid * rate))} <small>CKB</small>`;
      $('#capinfo').textContent = `${minutesPaid} of ${s.capMinutes} min · ${fmtCkb(s.capMinutes * rate)} CKB`;
      $('#capbar').style.width = `${Math.min(100, (minutesPaid / s.capMinutes) * 100)}%`;

      const reasons = { cap_reached: 'Spending cap reached.', payment_failed: 'The last payment did not go through.', student_stopped: 'The student stopped paying.' };
      const banner = $('#banner');
      if (status === 'starting') banner.innerHTML = `<div class="banner warn">Paying minute 1…</div>`;
      else if (status === 'live') banner.innerHTML = `<div class="banner ok">Live. Minute ${minutesPaid} is paid.</div>`;
      else if (status === 'grace') banner.innerHTML = `<div class="banner warn">${esc(reasons[s.pauseReason] || 'Payment stopped.')} Pausing in ${Math.max(0, Math.ceil((pausedAt - now) / 1000))}s.</div>`;
      else if (status === 'paused') banner.innerHTML = `<div class="banner bad">Call paused. ${esc(reasons[s.pauseReason] || '')} The tutor was paid for every minute.</div>`;
      else banner.innerHTML = `<div class="banner">Call ended.</div>`;

      const next = $('#next');
      if (status === 'live') {
        const paidUntil = s.startedAt + minutesPaid * r.minuteMs;
        const pending = s.payments.find((p) => p.startedAt <= now && !(p.settledAt && p.settledAt <= now) && p.status === 'paid');
        next.innerHTML = pending
          ? `<span class="pill pending">paying</span> Paying the next minute now…`
          : minutesPaid < s.capMinutes
          ? `Next payment of ${esc(s.ratePerMinuteCkb)} CKB in <strong>${fmtTime(paidUntil - now)}</strong>`
          : `Paid time left: <strong>${fmtTime(paidUntil - now)}</strong>`;
      } else next.textContent = '';

      $('#feed').innerHTML = s.payments
        .filter((p) => p.startedAt <= now)
        .slice()
        .reverse()
        .map((p) => {
          const settled = p.settledAt && p.settledAt <= now;
          const st = settled ? 'paid' : p.status === 'failed' ? 'failed' : 'pending';
          const key = `${p.minute}-${st}`;
          const fresh = !seen.has(key) && st === 'paid';
          seen.add(key);
          return `<li class="${fresh ? 'fresh' : ''}">
            <span class="pill ${st === 'paid' ? '' : st}">${st === 'paid' ? 'PAID' : st.toUpperCase()}</span>
            <span><strong>Minute ${p.minute}</strong> · ${esc(p.amountCkb)} CKB${settled && p.latencyMs ? ` · ${(p.latencyMs / 1000).toFixed(1)}s` : ''}<div class="hash mono" title="${esc(p.paymentHash || '')}">${esc(settled && p.paymentHash ? short(p.paymentHash) : '')}</div></span>
            <span class="small muted">${settled ? clock(p.settledAt) : ''}</span>
          </li>`;
        })
        .join('');

      if (vt >= total && !done) finish();
    }

    function finish() {
      done = true;
      const n = r.nodes;
      const tx = n && n.channel && n.channel.fundingTx;
      $('#replay-receipt').innerHTML = `
        <div class="card" style="margin-top:1.2rem">
          <div class="row" style="justify-content:space-between">
            <h2 style="margin:0 0 .6rem">What actually happened</h2>
            <span class="badge real">Real Fiber testnet payments</span>
          </div>
          <div class="dash-top">
            <div><div class="label">Minutes paid</div><div class="stat">${s.minutesPaid}</div></div>
            <div><div class="label">Total paid</div><div class="stat">${esc(s.totalPaidCkb)} <small>CKB</small></div></div>
            <div><div class="label">Rate</div><div class="stat">${esc(s.ratePerMinuteCkb)} <small>CKB / min</small></div></div>
          </div>
          <table>
            <thead><tr><th>Minute</th><th>Amount</th><th>Payment hash</th><th>Time to settle</th></tr></thead>
            <tbody>${paidList
              .map((p) => `<tr><td>${p.minute}</td><td>${esc(p.amountCkb)} CKB</td><td class="mono">${esc(p.paymentHash)}</td><td>${p.latencyMs ? (p.latencyMs / 1000).toFixed(1) + 's' : ''}${p.tutorInvoiceStatus ? `<div class="small muted">tutor invoice: ${esc(p.tutorInvoiceStatus)}</div>` : ''}</td></tr>`)
              .join('')}</tbody>
          </table>
          ${n ? `<table style="margin-top:1rem">
            <tr><th>Fiber node software</th><td>fnn ${esc(n.fiberVersion)}</td></tr>
            <tr><th>Student node public key</th><td class="mono">${esc(n.studentNodePubkey)}</td></tr>
            <tr><th>Tutor node public key</th><td class="mono">${esc(n.tutorNodePubkey)}</td></tr>
            ${tx ? `<tr><th>Channel funding transaction</th><td class="mono"><a href="https://testnet.explorer.nervos.org/transaction/${esc(tx)}" target="_blank" rel="noopener">${esc(tx)}</a></td></tr>` : ''}
          </table>` : ''}
          <p class="small muted">Each minute was a separate off-chain Fiber payment from the student node to the tutor node, confirmed as Paid on the tutor's side.
          Off-chain payments don't show up on the CKB explorer one by one; the channel they ran through ${tx ? 'was opened by the funding transaction above, which does' : 'was opened on-chain'}.
          Payment times and hashes are recorded; the pause time is worked out from the app's rules (cap reached, then a ${Math.round(r.graceMs / 1000)} second grace period).</p>
          <div class="row no-print"><a class="btn" href="#/">Back to MinuteMeet</a><button class="btn ghost" data-again>Play again</button></div>
        </div>`;
      $('#replay-receipt [data-again]').addEventListener('click', restart);
    }

    function restart() {
      vt = 0;
      done = false;
      seen.clear();
      $('#replay-receipt').innerHTML = '';
      render();
    }

    $('#speeds').addEventListener('click', (ev) => {
      const v = ev.target.dataset && ev.target.dataset.speed;
      if (!v) return;
      if (v === 'restart') return restart();
      if (v === 'end') {
        vt = total;
        render();
        $('#replay-receipt').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      setSpeed(Number(v));
    });

    setSpeed(4);
    render();
    const tick = setInterval(() => {
      const t = performance.now();
      if (!done) vt = Math.min(total, vt + (t - last) * speed);
      last = t;
      render();
    }, 200);
    stopCurrent = () => clearInterval(tick);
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
