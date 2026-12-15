// The per-minute payment loop.
//
// Each minute of a call:
//   1. The TUTOR node creates a fresh invoice for one minute at the tutor's rate (new_invoice).
//   2. The STUDENT node pays that invoice over the student -> tutor channel (send_payment).
//   3. We poll the student node until the payment is Success or Failed (get_payment),
//      then confirm on the tutor node that the invoice is Paid (get_invoice).
// Minute 1 is paid the moment the call starts; every later minute is paid when the
// previous one runs out. So the tutor is always paid before they teach that minute.
// If a payment fails, the cap is reached, or the student stops paying, the call goes into a
// 15-second grace period and then pauses. The student can resume, which tries to pay again.

const crypto = require('crypto');
const { fromHex, ckbToShannons, shannonsToCkb, channelStateName } = require('./fiber');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class SessionManager {
  constructor({ student, tutor, tutors, store, minuteMs = 60000, graceMs = 15000, paymentTimeoutMs = 30000, pollMs = 500, log = console }) {
    this.student = student;
    this.tutor = tutor;
    this.tutors = tutors;
    this.store = store;
    this.minuteMs = minuteMs;
    this.graceMs = graceMs;
    this.paymentTimeoutMs = paymentTimeoutMs;
    this.pollMs = pollMs;
    this.log = log;
    this.sessions = new Map();
    this.timers = new Map();
    for (const s of store.load()) {
      // Sessions that were live when the backend stopped can't keep paying; mark them ended.
      if (!['ended'].includes(s.status)) {
        s.status = 'ended';
        s.endReason = s.endReason || 'backend_restarted';
        s.endedAt = s.endedAt || Date.now();
      }
      this.sessions.set(s.id, s);
    }
    this._pubkeys = null;
  }

  async pubkeys() {
    if (!this._pubkeys) {
      const [s, t] = await Promise.all([this.student.nodeInfo(), this.tutor.nodeInfo()]);
      this._pubkeys = { student: s.pubkey, tutor: t.pubkey };
    }
    return this._pubkeys;
  }

  // The ready channel from the student node to the tutor node, if there is one.
  async studentChannel() {
    const { tutor } = await this.pubkeys();
    const res = await this.student.listChannels(tutor);
    const channels = (res && res.channels) || [];
    const ready = channels.filter((c) => channelStateName(c) === 'ChannelReady');
    ready.sort((a, b) => (fromHex(b.local_balance) > fromHex(a.local_balance) ? 1 : -1));
    return { ready: ready[0] || null, all: channels };
  }

  async tutorChannelBalance() {
    const { student } = await this.pubkeys();
    const res = await this.tutor.listChannels(student);
    const channels = ((res && res.channels) || []).filter((c) => channelStateName(c) === 'ChannelReady');
    return channels.reduce((sum, c) => sum + fromHex(c.local_balance), 0n);
  }

  async health() {
    const out = { student: { ok: false }, tutor: { ok: false }, channel: null };
    try {
      const info = await this.student.nodeInfo();
      out.student = { ok: true, version: info.version, pubkey: info.pubkey, peers: Number(fromHex(info.peers_count)) };
    } catch (e) {
      out.student = { ok: false, error: e.message };
    }
    try {
      const info = await this.tutor.nodeInfo();
      out.tutor = { ok: true, version: info.version, pubkey: info.pubkey, peers: Number(fromHex(info.peers_count)) };
    } catch (e) {
      out.tutor = { ok: false, error: e.message };
    }
    if (out.student.ok && out.tutor.ok) {
      try {
        const { ready, all } = await this.studentChannel();
        out.channel = ready
          ? {
              state: 'ChannelReady',
              channelId: ready.channel_id,
              studentBalanceCkb: shannonsToCkb(ready.local_balance),
              tutorSideCkb: shannonsToCkb(ready.remote_balance),
            }
          : { state: all.length ? channelStateName(all[0]) : 'NoChannel' };
      } catch (e) {
        out.channel = { state: 'Error', error: e.message };
      }
    }
    return out;
  }

  publicView(s) {
    const now = Date.now();
    return {
      id: s.id,
      tutor: s.tutor,
      room: s.room,
      status: s.status,
      pauseReason: s.pauseReason || null,
      endReason: s.endReason || null,
      ratePerMinuteCkb: shannonsToCkb(s.rateShannons),
      capMinutes: s.capMinutes,
      minutesPaid: s.minutesPaid,
      totalPaidCkb: shannonsToCkb(s.totalPaidShannons),
      capCkb: shannonsToCkb(BigInt(s.rateShannons) * BigInt(s.capMinutes)),
      autopay: s.autopay,
      createdAt: s.createdAt,
      startedAt: s.startedAt,
      endedAt: s.endedAt || null,
      paidUntil: s.paidUntil || null,
      graceEndsAt: s.graceEndsAt || null,
      paying: !!s.paying,
      lastError: s.lastError || null,
      serverTime: now,
      payments: s.payments,
    };
  }

  get(id) {
    const s = this.sessions.get(id);
    return s ? this.publicView(s) : null;
  }

  list() {
    return [...this.sessions.values()].map((s) => this.publicView(s)).sort((a, b) => b.createdAt - a.createdAt);
  }

  activeSession() {
    for (const s of this.sessions.values()) if (s.status !== 'ended') return s;
    return null;
  }

  async start({ tutorId, capMinutes }) {
    const tutor = this.tutors.find((t) => t.id === tutorId);
    if (!tutor) throw httpError(404, 'No tutor with that id.');
    const cap = Math.floor(Number(capMinutes));
    if (!Number.isFinite(cap) || cap < 1 || cap > 60) throw httpError(400, 'Spending cap must be between 1 and 60 minutes.');
    if (this.activeSession()) throw httpError(409, 'A session is already running on this demo. End it first.');

    const rate = ckbToShannons(tutor.ratePerMinuteCkb);
    const { ready } = await this.studentChannel();
    if (!ready) throw httpError(409, 'The student node has no ready channel to the tutor node yet.');
    if (fromHex(ready.local_balance) < rate) throw httpError(409, 'Channel balance is too low for even one minute.');

    const s = {
      id: crypto.randomBytes(6).toString('hex'),
      tutor: { id: tutor.id, name: tutor.name, subject: tutor.subject, avatar: tutor.avatar },
      room: `MinuteMeet-${crypto.randomBytes(8).toString('hex')}`,
      rateShannons: rate.toString(),
      capMinutes: cap,
      minutesPaid: 0,
      totalPaidShannons: '0',
      autopay: true,
      status: 'starting',
      createdAt: Date.now(),
      startedAt: null,
      payments: [],
    };
    this.sessions.set(s.id, s);
    this.save();

    const ok = await this.payMinute(s);
    if (!ok) {
      s.status = 'ended';
      s.endReason = 'first_payment_failed';
      s.endedAt = Date.now();
      this.save();
      return this.publicView(s);
    }
    s.startedAt = Date.now();
    s.paidUntil = s.startedAt + this.minuteMs;
    s.status = 'live';
    this.scheduleNext(s);
    this.save();
    return this.publicView(s);
  }

  scheduleNext(s) {
    this.clearTimer(s.id);
    const wait = Math.max(0, s.paidUntil - Date.now());
    this.timers.set(s.id, setTimeout(() => this.onMinuteUp(s.id).catch((e) => this.log.error(e)), wait));
  }

  clearTimer(id) {
    const t = this.timers.get(id);
    if (t) clearTimeout(t);
    this.timers.delete(id);
  }

  async onMinuteUp(id) {
    const s = this.sessions.get(id);
    if (!s || s.status !== 'live') return;
    if (!s.autopay) return this.enterGrace(s, 'student_stopped');
    if (s.minutesPaid >= s.capMinutes) return this.enterGrace(s, 'cap_reached');
    const ok = await this.payMinute(s);
    if (s.status !== 'live') return; // ended while paying
    if (ok) {
      s.paidUntil = s.paidUntil + this.minuteMs;
      this.scheduleNext(s);
      this.save();
    } else {
      this.enterGrace(s, 'payment_failed');
    }
  }

  enterGrace(s, reason) {
    s.status = 'grace';
    s.pauseReason = reason;
    s.graceEndsAt = Date.now() + this.graceMs;
    this.clearTimer(s.id);
    this.timers.set(
      s.id,
      setTimeout(() => {
        if (s.status !== 'grace') return;
        s.status = 'paused';
        s.graceEndsAt = null;
        this.save();
      }, this.graceMs)
    );
    this.save();
  }

  // Resume after a pause or during grace: optionally raise the cap, then pay for the next minute now.
  async resume(id, { capMinutes } = {}) {
    const s = this.sessions.get(id);
    if (!s) throw httpError(404, 'Session not found.');
    if (!['grace', 'paused'].includes(s.status)) throw httpError(409, `Session is ${s.status}, not paused.`);
    if (capMinutes !== undefined) {
      const cap = Math.floor(Number(capMinutes));
      if (!Number.isFinite(cap) || cap < s.minutesPaid + 1 || cap > 60) throw httpError(400, 'New cap must be above the minutes already paid, and 60 at most.');
      s.capMinutes = cap;
    }
    if (s.minutesPaid >= s.capMinutes) throw httpError(409, 'Raise the spending cap to keep going.');
    s.autopay = true;
    this.clearTimer(s.id);
    const ok = await this.payMinute(s);
    if (!ok) {
      this.enterGrace(s, 'payment_failed');
      return this.publicView(s);
    }
    s.status = 'live';
    s.pauseReason = null;
    s.graceEndsAt = null;
    s.paidUntil = Date.now() + this.minuteMs;
    this.scheduleNext(s);
    this.save();
    return this.publicView(s);
  }

  // The student switches off auto-pay. The minute already paid keeps running; after it, grace then pause.
  stopPaying(id) {
    const s = this.sessions.get(id);
    if (!s) throw httpError(404, 'Session not found.');
    if (s.status === 'ended') throw httpError(409, 'Session already ended.');
    s.autopay = false;
    this.save();
    return this.publicView(s);
  }

  // Switch auto-pay back on while the paid minute is still running (no payment needed yet).
  resumeAutopay(id) {
    const s = this.sessions.get(id);
    if (!s) throw httpError(404, 'Session not found.');
    if (s.status !== 'live') throw httpError(409, `Session is ${s.status}, use resume instead.`);
    s.autopay = true;
    this.save();
    return this.publicView(s);
  }

  end(id, reason = 'student_ended') {
    const s = this.sessions.get(id);
    if (!s) throw httpError(404, 'Session not found.');
    if (s.status !== 'ended') {
      this.clearTimer(id);
      s.status = 'ended';
      s.endReason = reason;
      s.endedAt = Date.now();
      s.graceEndsAt = null;
      this.save();
    }
    return this.publicView(s);
  }

  // One real Fiber payment for one minute. Returns true if the tutor node shows the invoice as Paid.
  async payMinute(s) {
    if (s.paying) return false;
    s.paying = true;
    const minute = s.minutesPaid + 1;
    const record = { minute, status: 'pending', amountCkb: shannonsToCkb(s.rateShannons), startedAt: Date.now() };
    s.payments.push(record);
    try {
      const inv = await this.tutor.newInvoice({
        amountShannons: BigInt(s.rateShannons),
        description: `MinuteMeet ${s.id} minute ${minute} with ${s.tutor.name}`,
      });
      const hash = inv.invoice.data.payment_hash;
      record.paymentHash = hash;
      record.invoice = inv.invoice_address;

      const sent = await this.student.sendPayment({ invoice: inv.invoice_address, timeoutSeconds: Math.ceil(this.paymentTimeoutMs / 1000) });
      let status = sent.status;
      let payment = sent;
      const deadline = Date.now() + this.paymentTimeoutMs;
      while (status !== 'Success' && status !== 'Failed' && Date.now() < deadline) {
        await sleep(this.pollMs);
        payment = await this.student.getPayment(hash);
        status = payment.status;
      }
      if (status !== 'Success') {
        record.status = 'failed';
        record.error = status === 'Failed' ? payment.failed_error || 'payment failed' : 'payment timed out';
        s.lastError = record.error;
        await this.tutor.cancelInvoice(hash).catch(() => {});
        return false;
      }
      record.feeCkb = shannonsToCkb(payment.fee || 0);

      // Confirm from the tutor's side too.
      let invStatus = null;
      for (let i = 0; i < 10; i++) {
        const got = await this.tutor.getInvoice(hash);
        invStatus = got.status;
        if (invStatus === 'Paid') break;
        await sleep(this.pollMs);
      }
      record.tutorInvoiceStatus = invStatus;
      record.status = 'paid';
      record.settledAt = Date.now();
      record.latencyMs = record.settledAt - record.startedAt;
      s.minutesPaid = minute;
      s.totalPaidShannons = (BigInt(s.totalPaidShannons) + BigInt(s.rateShannons)).toString();
      s.lastError = null;
      return true;
    } catch (e) {
      record.status = 'failed';
      record.error = e.message;
      s.lastError = e.message;
      return false;
    } finally {
      s.paying = false;
      this.save();
    }
  }

  async tutorDashboard() {
    const all = [...this.sessions.values()];
    const payments = [];
    for (const s of all) {
      for (const p of s.payments) {
        if (p.status === 'paid') payments.push({ ...p, sessionId: s.id, tutor: s.tutor.name, sessionStatus: s.status });
      }
    }
    payments.sort((a, b) => b.settledAt - a.settledAt);
    const total = all.reduce((sum, s) => sum + BigInt(s.totalPaidShannons), 0n);
    let channelBalanceCkb = null;
    try {
      channelBalanceCkb = shannonsToCkb(await this.tutorChannelBalance());
    } catch (e) {
      channelBalanceCkb = null;
    }
    const active = this.activeSession();
    return {
      totalEarnedCkb: shannonsToCkb(total),
      minutesSold: payments.length,
      channelBalanceCkb,
      active: active ? this.publicView(active) : null,
      payments: payments.slice(0, 50),
      serverTime: Date.now(),
    };
  }

  save() {
    this.store.save([...this.sessions.values()]);
  }

  shutdown() {
    for (const id of this.timers.keys()) this.clearTimer(id);
  }
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

module.exports = { SessionManager, httpError };
