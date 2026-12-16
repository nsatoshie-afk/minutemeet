# CKBoost "Share your project details": draft answers

This is a draft to edit, not to paste as is. CKBoost says unedited AI text scores badly, so rewrite each answer in your own words.

- **[YOU: ...]** marks something only you can fill in: your own story, your skills, people you spoke to. Fill it in or delete the sentence. Don't make anything up.
- Numbers marked **estimate** are worked out from the assumptions listed next to them, not from research. Change any assumption you think is wrong.

---

## 1. Team update

N/A, I'm building MinuteMeet alone.

[YOU: one or two lines on what you bring, for example what you study and what you've built before. If someone helped you test it or gave feedback, name them and what they did.]

[YOU: the rules say a team is needed for post-hackathon support, and there's a Best Team prize. If a friend could join (they don't need to code: someone to recruit tutors, or a tutor themselves), name them and what they'd do. If not, keep N/A.]

## 2. Team name

MinuteMeet

## 3. Project overview

MinuteMeet is pay-per-minute video help. A student picks a tutor, sets a spending cap and joins a video call. Every minute, the student pays the tutor for that minute over a Fiber payment channel, and the tutor sees it arrive in under a second. When the money stops, the call pauses.

It's for students who need short, focused help (exam prep, one stuck assignment) and for tutors and freelancers who want to be paid while they work, not days later.

Users can browse tutors, start a capped session, watch each paid minute land on screen, stop or resume paying, and get a receipt with the payment hash of every minute. Tutors get a dashboard of what they've earned, minute by minute.

## 4. Problem or pain point

Most paid help is sold in hours, but most problems take ten or fifteen minutes. So students either overpay for an hour they don't need or don't get help at all.

On the tutor side, informal tutoring is usually paid by bank transfer after the session, and late or missing payments are common. A no-show costs the tutor the whole slot. For freelancers with clients abroad, cross-border payouts are slow and expensive.

Today people handle this with WhatsApp, trust, and chasing transfers.

[YOU: your own experience. Have you paid for help or tutored someone and had to chase money? One real example makes this answer far stronger than anything general.]

## 5. Value proposition

Students pay only for the minutes they actually use, with a cap so they can't overspend. Tutors are paid every minute as they teach, so there's nothing to chase and no unpaid sessions.

## 6. Target audience

**First users:** students in Nigeria preparing for JAMB, WAEC and university exams, and students stuck on a coding assignment. JAMB alone registered 2,243,816 candidates for the 2026 UTME (Nairametrics, 2 March 2026). They need help that is short, urgent and often late at night.

**The other side:** freelance tutors and experts in Nigeria and other emerging markets who already teach online and want to be paid as they work.

**Not for:** schools or companies buying long fixed courses, or anyone who needs a contract and an invoice for each session. MinuteMeet is for quick, live help between two people.

## 7. Market research and size

**Research so far:** I haven't run formal user interviews yet. [YOU: if you ask tutors or students before submitting, write who you asked (for example "4 students in my class, 2 tutors from a WhatsApp group"), what you asked, and what they said. If you don't, keep this sentence honest as it is.]

What I based the idea on: [YOU: what you've seen yourself, for example how tutoring works in your hostel or study groups and how people pay for it.]

**Market size (Nigeria exam prep only, all figures are estimates):**
- **TAM: about $6.7M a year in tutoring spend.** That's 2,243,816 JAMB candidates (Nairametrics, 2 Mar 2026) × 60 minutes of paid help per student per year (assumption) × $0.05 per minute (assumption). WAEC, university students and freelancers would add to this, but I haven't sized them.
- **SAM: about $2.0M.** I assume 30% of those students can be reached through WhatsApp and Telegram study groups and own a smartphone with data. This is an assumption, not a measured number.
- **SOM: about $20k of tutoring paid through MinuteMeet in year one.** That's 1% of SAM. With a 5% fee, that's about $1,000 in revenue, which is honest for a first year. The business case grows with coding help and freelancer calls across borders.

[YOU: if you know real local prices for tutoring, replace the $0.05 per minute assumption with them and redo the maths.]

## 8. Competition and differentiation

**What people use today:** informal tutoring on WhatsApp paid by bank transfer; tutoring marketplaces that sell prepaid lessons by the hour or half hour; and a few sites that already charge per-minute calls by card. [YOU: check one or two of these yourself and name them, with what they charge.]

**What's different:** MinuteMeet streams the payment during the call, a minute at a time, so neither side has to trust the other for more than one minute. It needs no card, no bank account at a payment provider and no minimum payout, and it works the same across borders.

**Why now:** Fiber makes payments of a few cents fast and nearly free, which is what per-minute billing needs. On-chain transfers or card payments for every minute wouldn't work.

**What makes it hard to copy:** the payment part can be copied. What can't be copied quickly is a group of trusted tutors and the students who follow them, so that's where I'd focus first.

## 9. Product-market fit

**Assumptions:** students already pay for help informally, so they don't need to be taught to pay. They need a smaller unit (a minute instead of an hour) and a cap. Tutors already teach online, and being paid every minute removes their biggest pain.

**How I'd know it's sticking, beyond incentives:**
- Students coming back for a second and third session without a free-minutes offer.
- Tutors sharing their MinuteMeet link in their own groups instead of asking for a transfer.
- Average session length staying short (around 10 to 20 minutes), which would show people use it the way it's meant to be used.

These are things to measure, not results I have yet.

## 10. Validation and traction

All of this is technical validation on testnet. I have no real users yet.
- I ran my own two Fiber nodes (fnn v0.10.1) on CKB testnet, a student node and a tutor node, funded with testnet CKB from the faucet.
- I opened a payment channel between them with 500 testnet CKB.
- My first test payment of 1 CKB completed in about 0.5 seconds, and the tutor's invoice showed as Paid.
- I ran full calls in the app. In the recorded one, the cap was 2 minutes at 4 CKB per minute. Both minutes were paid over Fiber (0.57 and 0.59 seconds), the call paused at the cap, and the receipt lists both payment hashes. The hosted page has a replay of that session, and the demo video shows a call live.
- After all my test calls, the channel showed 375 CKB on the student side and 25 CKB on the tutor side, so 25 CKB moved to the tutor node one payment at a time.
- The channel's funding transaction can be checked on the CKB testnet explorer (link in the README).

[YOU: if you let a friend try it, or show it to tutors before submitting, add who and what they said.]

## 11. User experience, onboarding and go-to-market

**Onboarding today:** open the page, pick a tutor, set a spending cap, press Start. Minute 1 is paid before the call opens, and the screen shows each minute's payment and the time until the next one. There's no account to create in this demo, because the student's wallet is a node I run.

**Making it easy:** one price per minute, a hard cap shown on screen, and a 15-second warning before the call pauses, so nothing feels like a surprise.

**Reaching users:**
1. Start with about 20 tutors who already teach JAMB, WAEC or first-year courses, and give each one a MinuteMeet link to share with their students.
2. Post a "10 free minutes before your exam" offer in WhatsApp and Telegram study groups during exam season.
3. Then reach freelancers on X who already sell "quick calls".
4. Tutors who bring in other tutors earn a small share of their minutes.

## 12. Revenue model and sustainability

A small fee on every paid minute, for example 5%, taken inside the same payment flow, so there's no separate billing.

**Costs:** running Fiber nodes and a server, and video. The free video service I use for the demo isn't meant for production, so a real launch needs a paid or self-hosted video service. That is the biggest running cost.

**Assumptions I haven't tested:** what tutors will accept as a fee, how much a free-minutes offer costs per student who stays, and how the fee covers video costs at small volume. No token incentives are needed.

## 13. Fiber use and system design

Fiber is what makes per-minute billing possible. Paying a few CKB sixty times an hour on-chain would be slow and expensive. With one channel open, every minute is an off-chain payment that settles in under a second with no on-chain fee.

**Main flow:**
1. The student picks a tutor and a cap. The backend asks the tutor node for an invoice for one minute (`new_invoice`).
2. The student node pays it (`send_payment`). The backend checks `get_payment` until it says Success, then checks `get_invoice` on the tutor node until it says Paid.
3. Only then does the call open. Each later minute is paid the same way when the previous minute runs out, so the tutor is always paid before teaching that minute.
4. If a payment fails, the cap is reached or the student stops paying, the call gets 15 seconds' grace and then pauses. Resuming pays the next minute at once, and unpaid invoices are cancelled.

**Parts:** a web front end (GitHub Pages), a small Node.js backend, and two Fiber nodes that the backend talks to on localhost. The browser never talks to a node directly.

## 14. Technical implementation and roadmap

**Stack:** Fiber node fnn v0.10.1 on CKB testnet (JSON-RPC: `connect_peer`, `open_channel`, `list_channels`, `new_invoice`, `send_payment`, `get_payment`, `get_invoice`, `cancel_invoice`, `node_info`); a Node.js backend with no npm packages; a plain HTML and JavaScript front end on GitHub Pages; Jitsi Meet for video. Code: https://github.com/nsatoshie-afk/minutemeet

**Works now:** real per-minute Fiber payments between two real testnet nodes, the cap, grace and pause, resume, receipts with payment hashes, and the tutor dashboard.

**Mocked or incomplete:** tutor profiles are sample data, and every session pays the same tutor node. The student wallet is a node I run, not the student's own. There are no accounts. Video uses the free meet.jit.si server, which may cut embedded calls after about 5 minutes. The live demo only runs while my PC and nodes are on, so the hosted page falls back to a labeled replay of a real session.

**Next:**
- Price minutes in a stablecoin so tutors don't carry CKB price risk.
- Use a hold invoice for the first minute, so a no-show doesn't cost the person who showed up.
- Let students pay from their own Fiber wallet.
- Add tutor sign-up, a mobile app, and a production video service.

## 15. Security, regulation and key risks

**Security now:** node RPC only listens on localhost, and no keys are in the front end or the repo. The backend only accepts browser calls from my own site, limits request rates, caps sessions at 60 minutes and limits request size.

**Key risks:**
- **Holding funds:** in the demo I run the student's node, which would mean holding users' money in production. Letting students use their own wallet removes that.
- **Price risk:** CKB's price can move during a session, which is why stablecoin pricing is on the roadmap.
- **Getting money in:** most students I'm targeting don't hold CKB or have a Fiber wallet. How they top up, for example from a bank transfer, is the biggest open question for real users, and I haven't solved it yet.
- **Regulation:** taking a fee on payments between people may count as a payment service, and tutors earning money may have tax duties. Rules differ by country. [YOU: name the countries you'd launch in first, for example Nigeria.] I'd need advice from a lawyer who knows payments and crypto rules there before launching with real money.
- **Safety:** live video between strangers, some of them possibly under 18, needs reporting, tutor checks and clear rules before any public launch.
- **Video provider:** the free video service isn't for production use.

---

# Before you paste: claim check (don't paste this part)

How sure we are of each claim in the answers above.

| Claim | Status | Where it comes from |
|---|---|---|
| Two own nodes, fnn v0.10.1, CKB testnet, faucet-funded | VERIFIED | Your terminal output on Dec 15 |
| 500 CKB channel opened | VERIFIED | `open_channel` result and `list_channels` on Dec 15 |
| 1 CKB test payment in about 0.5 s, tutor invoice Paid | VERIFIED | Your terminal output on Dec 15 |
| 2-minute call: 2 payments of 4 CKB in 0.57 s and 0.59 s, paused at cap | VERIFIED | Your session export and screenshot |
| Channel at 375 / 25 CKB after test calls | VERIFIED | Your session export (read from the nodes) |
| Funding transaction shows on the testnet explorer | NEEDS VALIDATION | Open the link in the README once and check it loads |
| Demo video plays for others and shows the payments landing | NEEDS VALIDATION | Open it in a private window |
| 2,243,816 JAMB candidates for 2026 | VERIFIED (source) | Nairametrics, 2 March 2026 |
| 60 minutes of paid help per student per year; $0.05 per minute | ASSUMED | Our guess. Replace with real local prices if you know them |
| 30% reachable online (SAM), 1% share in year one (SOM) | ASSUMED | Our guess |
| Informal tutoring is paid by transfer, late payments are common | ASSUMED until you add your own experience | Fill the [YOU] in answer 4 |
| Students rarely need a full hour | NEEDS VALIDATION | Ask 3 to 5 students |
| Tutors would accept a 5% fee | NEEDS VALIDATION | Ask 2 tutors |
| Other sites already charge per-minute calls by card | NEEDS VALIDATION | Check one or two yourself and name them, or delete the line |
| Students will come back without free minutes | ASSUMED | Measure after launch |
| Taking a fee on payments may need a licence | NEEDS VALIDATION | Legal advice before real money |

Which answers the judges' criteria lean on most:
- **Market viability:** answers 7, 9 and 10. Real quotes from people you asked would help these the most.
- **Relevance to Fiber:** answers 13 and 14.
- **Functional completeness and technical soundness:** answers 10 and 14.
- **Documentation quality:** the README, which now has a proof section with the funding transaction, node keys and payment hashes.
