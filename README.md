# MinuteMeet

**Live video help where the student pays by the minute and the tutor gets paid every minute, over Fiber Network.**

Built for the *Show Me the Use Case* Fiber Network product hackathon (Nervos / CKB), December 2026.

A student in Lagos needs 12 minutes of help with a calculus question the night before an exam. Today she either books (and prepays) a full hour, or a tutor helps on trust and then chases a bank transfer for a week. MinuteMeet removes both problems: the student pays a few CKB at the start of every minute, the tutor sees each payment land in seconds, and when the money stops, the call stops.

- Hosted interface: https://nsatoshie-afk.github.io/minutemeet/ (live calls only work while our two testnet nodes are running; otherwise it plays a labeled replay of a real session, see "Hosted demo" below)
- Demo video: https://youtu.be/eSTVmc7l4pk

## Proof it runs on Fiber testnet

Everything below came from our own two `fnn` v0.10.1 nodes on CKB testnet on 15 December 2026.

| What | Value |
|---|---|
| Channel funding transaction (on-chain) | [`0xf30a04dd…caffd07c`](https://testnet.explorer.nervos.org/transaction/0xf30a04dd0b9ce185e222d8db77c0e49022da471359d656dc94b9489bcaffd07c) |
| Student node public key | `02e85ae6f76920aa0ddf0a54fb5d55a1fd374f992889978f0acade67bff7314848` |
| Tutor node public key | `02d622c25fd5c57530a9e3c6d779980e168afc3367f738aa5691d8bdc7d968d0c0` |
| Recorded session | 2 minutes with the sample tutor "Grace", 4 CKB per minute, 8 CKB in total, call paused at the 2-minute cap |
| Minute 1 payment hash | `0x45a46ac3d6eb551e03eb590d36c140c87a75bafc0a562dbe0f29dc4801a7f8f1` (settled in 0.57 s) |
| Minute 2 payment hash | `0x615cce2b923111031553a220a6058da395232f7ccfacae5f86574851b1307390` (settled in 0.59 s) |
| Channel balance after all our test calls | student 375 CKB, tutor 25 CKB |

The per-minute payments are off-chain, so they don't appear one by one on the explorer. Only the channel's funding transaction does.

| A live call at the spending cap | The replay of the recorded session on the hosted page |
|---|---|
| ![Live call meter showing two paid minutes](docs/img/live-call-meter.png) | ![Replay receipt with payment hashes and node keys](docs/img/replay-receipt.png) |

The left screenshot is from a different live call that same evening, so its payment hashes differ from the table.

## What's real and what's mocked

| Part | Status |
|---|---|
| Per-minute payments | **Real.** Each minute is a separate Fiber payment on CKB testnet, from the student node to the tutor node, over a real payment channel. |
| Payment confirmation | **Real.** The backend waits for `Success` on the student node and `Paid` on the tutor's invoice before counting a minute. |
| Channel balances on screen | **Real.** Read from the nodes with `list_channels`. |
| Pause when money stops | **Real.** Driven by real payment results, the spending cap, or the student switching auto-pay off. |
| Video call | Real Jitsi Meet room (meet.jit.si embed). Jitsi says embeds of the free meet.jit.si server are for demos and may cut calls after about 5 minutes. A production version would use Jitsi as a Service or a self-hosted Jitsi. |
| Tutor profiles | **Sample data.** Five made-up profiles. Every session pays the same demo tutor node. |
| Student wallet | **Demo.** The student "wallet" is a Fiber node that we run for them. No outside wallet connection yet. |
| Accounts and logins | **None yet.** One session runs at a time on the demo. |

## How it uses Fiber

```
 Browser (GitHub Pages)                   Our PC (WSL Ubuntu)
 ┌──────────────────────┐   HTTPS   ┌────────────────────────────────────────────┐
 │ MinuteMeet front end │ ────────▶ │ (tunnel, optional) ─▶ MinuteMeet backend   │
 │ (plain HTML/JS)      │           │                     (Node.js, no packages) │
 └──────────────────────┘           │                       │ JSON-RPC (localhost)│
                                    │          ┌────────────┴───────────┐        │
                                    │   Student fnn node          Tutor fnn node │
                                    │   RPC :8227  P2P :8228      RPC :8237 :8238│
                                    │          └──── Fiber channel ─────┘        │
                                    └──────────────────────│─────────────────────┘
                                                           ▼
                                                CKB testnet (funding tx)
```

1. **One channel, many payments.** The student node opens one channel to the tutor node (one on-chain transaction). After that, every minute is an off-chain Fiber payment that settles in about a second, with no on-chain fee per minute. Per-minute billing only makes sense because of this.
2. **Every minute, before it starts:**
   - the tutor node creates an invoice for one minute (`new_invoice`, currency `Fibt`, amount in shannons);
   - the student node pays it (`send_payment` with the invoice);
   - the backend polls `get_payment` on the student node until `Success` or `Failed`;
   - it checks `get_invoice` on the tutor node and records the minute once the invoice is `Paid`.
3. **When money stops**, because a payment fails, the spending cap is reached, or the student switches auto-pay off, the call gets a 15-second grace period and then pauses. "Resume" pays the next minute right away.
4. **Node RPC never leaves the PC.** The browser only talks to our backend. The nodes' RPC ports listen on `127.0.0.1`. No keys or secrets are in the front end or in this repo.

Code map:

- `backend/src/sessions.js`: the per-minute payment loop, grace period and pause logic
- `backend/src/fiber.js`: a small JSON-RPC client for `fnn` (v0.10.1)
- `backend/src/app.js`: the HTTP API the front end uses
- `backend/src/address.js`: turns a node's lock script into its CKB testnet address (for funding from the faucet)
- `backend/scripts/nodes.js`: `status`, `connect`, `open`, `pay` helpers for setting up the nodes
- `frontend/`: the five screens (find a tutor, start session, live call, receipt, tutor dashboard), plus a node status page at `#/setup`
- `node-setup/`: scripts that create, start and stop the two testnet nodes
- `backend/dev/mock-fnn.js`: a **stand-in** pair of nodes used only by the automated tests

## Run it yourself

You need Linux, macOS or Windows with WSL (Ubuntu), Node.js 18 or later, `curl` and `openssl`.

1. **Download Fiber node v0.10.1**
   ```bash
   mkdir -p ~/minutemeet-nodes && cd ~/minutemeet-nodes
   curl -L -o fnn.tar.gz https://github.com/nervosnetwork/fiber/releases/download/v0.10.1/fnn_v0.10.1-x86_64-linux-portable.tar.gz
   tar -xzf fnn.tar.gz && ./fnn --version
   ```
2. **Get this repo and make two nodes** (student and tutor, each with its own new key). These scripts do the same steps we ran by hand on our PC; the scripts themselves haven't been run end to end.
   ```bash
   cd ~ && git clone https://github.com/nsatoshie-afk/minutemeet.git
   cd ~/minutemeet && bash node-setup/setup-nodes.sh
   ```
3. **Start both nodes** (you pick a password that locks the keys on disk)
   ```bash
   bash node-setup/start-nodes.sh
   ```
4. **See their CKB addresses**
   ```bash
   cd ~/minutemeet/backend && node scripts/nodes.js status
   ```
5. **Fund both addresses** at https://faucet.nervos.org (student: at least 700 CKB, tutor: at least 250 CKB). Run `status` again until both show the CKB on-chain.
6. **Connect, open a channel, and send one test payment**
   ```bash
   node scripts/nodes.js connect
   node scripts/nodes.js open 500
   node scripts/nodes.js pay 1
   ```
7. **Start MinuteMeet** and open http://127.0.0.1:8787
   ```bash
   cp .env.example .env && node src/server.js
   ```
8. Open the **Tutor dashboard** in a second window to watch payments land.

Stop the nodes with `bash node-setup/stop-nodes.sh`.

## Hosted demo

The front end is a static site on GitHub Pages: https://nsatoshie-afk.github.io/minutemeet/

The Fiber nodes and backend run on our own PC, because the hackathon has no shared public node. So the live demo only works while that PC is on. When it's off, the hosted page offers a **replay of a real session** instead. The replay is clearly labeled and nothing is paid while it plays. It uses the recorded payment times and hashes in `frontend/replay.json`, and the pause time is worked out from the app's rules. To record a new one after a call, run `cd ~/minutemeet/backend && node scripts/export-replay.js`.

To open the hosted page against the live backend, you can expose it with a free Cloudflare quick tunnel and add `?api=<tunnel address>` to the page address. We didn't use a tunnel during the hackathon; the demo video shows the live flow.

```bash
cloudflared tunnel --url http://127.0.0.1:8787
```

## Tests

```bash
cd backend && node --test test/*.test.js
```

The tests run the payment loop and the HTTP API against **stand-in nodes** (`backend/dev/mock-fnn.js`). They check the app's logic, such as one payment per minute, cap, grace, pause, resume and receipts. They don't prove anything about real Fiber nodes. That's what the demo video and the testnet payment hashes are for.

## Roadmap

- **Stablecoin pricing.** Price minutes in a stablecoin (testnet nodes already whitelist RUSD) so tutors aren't exposed to CKB price swings.
- **Refundable first-minute deposit** with Fiber hold invoices, so no-shows cost the no-show and not the other person.
- **Outside wallet connection**, so students pay from their own Fiber wallet instead of a node we run.
- **Mobile app** for students who only have a phone, which is most of our first users.
- **Ratings and tutor profiles**, with earnings history and payouts.

## License

MIT
