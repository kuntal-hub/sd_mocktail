# Setup

How to run the project on a computer, run the tests, and put the site online.
Commands work in PowerShell (Windows) and in a macOS or Linux terminal.

## 1. What you need

| Tool | Version | How to get it |
|---|---|---|
| Node.js | 24 or newer | https://nodejs.org (choose the LTS installer). `.nvmrc` says `24`. |
| pnpm | 10.28.1 | After installing Node: `corepack enable` (pnpm then follows `packageManager` in `package.json`). |
| Git | any recent | https://git-scm.com |
| Docker Desktop | optional | Only to build the production container (section 7.3). |

No MongoDB installation is needed for development: section 3 offers a free Atlas cluster or a local database that the project starts for you.

## 2. Get the code and install

```bash
git clone <repository-url> sd-mocktail
cd sd-mocktail
pnpm install
```

The first time `pnpm db:local` or the tests need a database, the project downloads a MongoDB program and keeps it in a cache folder (`node_modules/.cache/mongodb-memory-server`, or `~/.cache/mongodb-binaries` in your user folder); later runs reuse it. On Windows the download is large (about 880 MB, unpacked to about 80 MB), so allow a few minutes on the first run.

## 3. Choose a database

The app needs a MongoDB **replica set**, because bookings, payments and accounting are saved in transactions. Both choices below are replica sets.

### Option A: local database (quickest, no account)

Open a second terminal and leave this running:

```bash
pnpm db:local
```

It prints a line such as `MONGODB_URI=mongodb://127.0.0.1:27017/?replicaSet=...`. Copy that line into `.env.local` (next section). Data stays in the git-ignored `.local-db/` folder between runs. If port 27017 is busy, set `LOCAL_DB_PORT` (for example `$env:LOCAL_DB_PORT=27018` in PowerShell) and use the new address it prints. Each port keeps its own data folder (for example `.local-db-27018/`).

### Option B: MongoDB Atlas free cluster (same as production)

1. Create an account at https://www.mongodb.com/cloud/atlas and create a free **M0** cluster. Choose the Mumbai region (closest to West Bengal).
2. **Database Access**: add a database user with a long random password.
3. **Network Access**: add your current IP address. For a hosted site, add the host's outgoing addresses, or `0.0.0.0/0` if the host has no fixed address (the password then protects the database).
4. **Connect → Drivers**: copy the connection string and put your password in it.

The free cluster holds 512 MB. The owner panel will warn at 80% (Phase 9).

## 4. Create `.env.local`

Copy the example file:

```bash
cp .env.example .env.local        # PowerShell: Copy-Item .env.example .env.local
```

For development only three values are needed:

```dotenv
MONGODB_URI=...                       # from section 3
BETTER_AUTH_SECRET=...                # 32+ random characters, see below
BETTER_AUTH_URL=http://localhost:3000
```

Make a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.

Everything else has a safe development default: emails (and sign-in codes) are printed in the terminal, uploaded files go to the git-ignored `.local-storage/` folder, and the AI planner is off. `.env.example` explains every variable; the full list is in section 6.

If something is missing or wrong, the app stops at start-up and lists every problem in plain words.

## 5. Run it

```bash
pnpm seed            # creates the business record and its settings; safe to run again
pnpm owner:create    # once: asks for the owner's name, email and password (12 characters or more)
pnpm dev             # http://localhost:3000
```

The owner signs in at http://localhost:3000/admin/sign-in. Nothing on the website links to that page. There can be only one owner. If the password is lost, `pnpm owner:reset` sets a new one, switches two-step sign-in off and signs the owner out everywhere.

After signing in, the **Setup guide** on the dashboard lists what is still missing.

`pnpm seed --demo` will add clearly labelled demo data once the catalogue exists (Phase 4). Demo data is refused when `APP_ENV=production`.

### Checks

| Command | What it does |
|---|---|
| `pnpm lint` | Code rules, including the layer rules in `eslint.config.mjs`. Zero warnings allowed. |
| `pnpm typecheck` | TypeScript in strict mode. |
| `pnpm test` | Unit tests and database tests. The database tests start their own throwaway MongoDB; nothing to set up. |
| `pnpm e2e` | Browser tests at 360, 768 and 1440 px in English and Bengali. Builds the app, starts its own database and server on port 3100. First time only: `pnpm exec playwright install chromium`. Set `E2E_SKIP_BUILD=1` to reuse the last build. |
| `pnpm build` | Production build. |
| `pnpm check:coverage` | Checks that `docs/COVERAGE.md` lists every feature of `requirements.md`. |

All of these must pass before a phase is called done.

## 6. Environment variables

| Variable | Needed | Meaning |
|---|---|---|
| `APP_ENV` | optional | `development`, `test` or `production`. Empty follows `NODE_ENV`. Production refuses console email, local storage and demo data. |
| `APP_URL` | production | Public address, no trailing slash. Used in emails, links, QR codes and share images. Also needed **when building** (`pnpm build`, Docker `--build-arg`), because prerendered pages contain absolute share-image links. |
| `MONGODB_URI` | always | Database connection string (section 3). |
| `MONGODB_DB` | optional | Database name, default `sd_mocktail`. |
| `BETTER_AUTH_SECRET` | always | 32+ random characters. Changing it signs everyone out. |
| `BETTER_AUTH_URL` | always | Address the browser uses for this app. |
| `EMAIL_PROVIDER` | production | `smtp` (default for production), `resend`, or `console` (development only). |
| `EMAIL_FROM` | production | Sender, e.g. `SD Mocktail <hello@your-domain>`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | with `smtp` | Gmail: `smtp.gmail.com`, `465`, the Gmail address, and an **app password** (steps in section 6.1). Gmail allows about 500 emails a day. |
| `RESEND_API_KEY` | with `resend` | From resend.com. Needs your own domain verified there. |
| `STORAGE_PROVIDER` | production | `cloudinary` in production; `local` in development only. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | with `cloudinary` | Cloudinary console → Settings → API Keys. Also turn on **"Allow delivery of PDF and ZIP files"** in Settings → Security, or vendor documents will not open. Steps in section 6.2. |
| `AI_PROVIDER` | optional | `none` (default) or `gemini`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | with `gemini` | From Google AI Studio. The model name is a setting so it can change without code changes. Try one idea in the design studio after setting it. How many ideas may be asked for is under Settings in the owner's panel. |
| `CRON_SECRET` | production | 32+ random characters. The daily job sends it to `POST /api/cron/daily`. |
| `DEFAULT_LOCALE` | optional | `en` (default) or `bn`: language for visitors whose browser gives no preference. |

### 6.1 Sending real emails with Gmail

Until this is done, nothing is sent: emails and sign-in codes are only printed in the terminal, and the owner panel marks them "Not sent, only logged".

1. In the Google Account that should send the emails, open **Security** and turn on **2-Step Verification**. Google offers app passwords only after that.
2. Open https://myaccount.google.com/apppasswords, type a name such as `SD Mocktail` and create the password. Google shows its 16 letters once.
3. Fill in these lines in `.env.local` (or in the host's settings):

   ```dotenv
   EMAIL_PROVIDER=smtp
   EMAIL_FROM="SD Mocktail <your-address@gmail.com>"
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=your-address@gmail.com
   SMTP_PASS=the-16-letters-without-spaces
   ```

4. Restart the app. To test it, register a customer with an address you can read. If the email does not arrive, **Notifications → Email log** in the owner panel shows the reason.

Use the app password, never the normal Gmail password, and never put it in a file that Git keeps. `.env.local` is ignored by Git.

### 6.2 Storing files with Cloudinary

1. Create a free account at https://cloudinary.com and open **Settings → API Keys**.
2. Fill in `STORAGE_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`.
3. In **Settings → Security**, turn on **Allow delivery of PDF and ZIP files**. Without it, vendor documents in PDF do not open.
4. Restart the app and test it: upload a logo in **Business Profile**, and open a PDF that a test vendor uploaded.

Files uploaded while `STORAGE_PROVIDER=local` stay on that computer. They are not moved to Cloudinary, so upload them again.

## 7. Putting the site online

### 7.1 Accounts the owner needs

| Account | Why | Cost |
|---|---|---|
| GitHub | Holds the code; hosts deploy from it. | Free |
| MongoDB Atlas | The database. | Free M0 cluster (512 MB) |
| A hosting service (7.2) | Runs the website. | See 7.2 |
| Cloudinary | Photos, videos and documents. | Free plan |
| Gmail (app password) or Resend | Sends emails and sign-in codes. | Free |
| A domain name | e.g. `sdmocktail.in`, from any registrar. | Yearly fee |
| Google AI Studio | Only if the AI planner is turned on. | Free tier |

### 7.2 Choosing a host

**Vercel's free Hobby plan is for personal, non-commercial use only.** A business website that takes bookings is commercial, so on Vercel it needs the paid **Pro** plan. Vercel's terms also let it change the Hobby plan at any time.

Alternatives checked on 2026-12-22. Prices change, so confirm them on the host's own page before signing up:

| Host | How it runs this app | Notes when checked |
|---|---|---|
| Vercel Pro | Native Next.js support; connect the GitHub repository. | Paid per member per month. Commercial use allowed. |
| Render | Docker (section 7.3) or Node web service. | Free services sleep after 15 minutes idle, so use a paid instance (from about $7 a month) for a business site. |
| Railway | Docker (section 7.3). | Hobby plan about $5 a month, which includes $5 of usage; more usage is charged on top. |
| Any VPS (e.g. a small cloud server) | Docker (section 7.3) behind a reverse proxy such as Caddy for HTTPS. | Cheapest for steady traffic; you look after updates yourself. |

Whichever host you choose, set every production variable from section 6, and set `APP_ENV=production`.

**Region.** Run the app in the same region as the database, or every page is slow. `vercel.json` asks for Mumbai (`bom1`), to match an Atlas cluster in Mumbai. If the cluster is somewhere else, change it there; on another host, choose the region nearest the database.

**If Vercel says "Checks Failed" but the build passed**, open Deployment Checks. A check from an add-on can fail only because its free quota is used up ("Check limit on Hobby plan exceeded"); the public address is then not connected. Test the build on its own address, then open its menu (⋯) and press Promote; Skip alone did not connect the address. On 2026-12-29 the add-on Checkly was taken away from this project (Integrations, Checkly, Manage Access) because of this.

**Daily job.** Once a day something must call `/api/cron/daily` with the header `Authorization: Bearer <CRON_SECRET>`. It marks quotations that ran out, sends event reminders, starts the events of the day, tries failed emails again and removes old private links. Calling it twice does no harm, and a missed day is caught up.
- Vercel: `vercel.json` already asks for it at 02:30 UTC (08:00 in India). Set `CRON_SECRET` in the project; Vercel sends it by itself.
- Your own server, in crontab: `0 8 * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/cron/daily`
- Any other host: its own scheduler, or a free service that calls an address once a day and can send a header.

The answer lists what was done. If a part failed, the status is 500, so the scheduler can warn you.

### 7.3 Docker

```bash
docker build --build-arg APP_URL=https://your-domain -t sd-mocktail .
docker run --env-file .env.production -p 3000:3000 sd-mocktail
```

The image uses Next.js standalone output, runs as a non-root user, and checks `/api/health` every 30 seconds. Raw photos in `assets/` and all `.env` files are left out of the image (`.dockerignore`). Docker Desktop must be running before `docker build`.

### 7.4 After the first deploy

1. Run the seed once against the production database: set `MONGODB_URI` and the other variables in your terminal, then `pnpm seed`.
2. Open `/api/health`: it should say `"status":"ok"`.
3. In the same terminal, run `pnpm owner:create` once. It shows the name of the database first, so you can check that it is the right one.
4. Sign in at `/admin/sign-in` and follow the Setup guide on the dashboard.

### 7.5 Backup and restore

- `pnpm backup` saves every record to one file in `backups/` (another place: `--out=file`). The file contains sign-in data such as password hashes: keep it private and never send it by email. Uploaded photos and documents are not in it.
- The owner can also download a backup at **Backup & Export**. That file has no sign-in secrets.
- `pnpm restore <file>` puts a backup into an empty database. A database that already holds records also needs `--replace`; the live or a remote database also needs `--confirm=<database name>`.
- After restoring a file from the owner's download, run `pnpm owner:reset` to set a password.

## 8. Windows and OneDrive notes

- The project currently lives inside a OneDrive folder. OneDrive tries to sync `node_modules` (over 600 MB) and `.next`, which slows installs and builds and can lock files. If installs fail with "EPERM" or builds are slow, move the project to a folder outside OneDrive (for example `C:\dev\sd-mocktail`), or pause OneDrive syncing while you work. The code itself should be backed up through GitHub, not OneDrive.
- Use PowerShell or Windows Terminal. All `pnpm` commands work there.
- Git converts line endings automatically; the project uses LF (`.editorconfig`).

## 9. Common problems

| Problem | Fix |
|---|---|
| The app stops with "Environment settings are not valid" | Read the list it prints and fix those lines in `.env.local`. |
| "Run `pnpm seed`" | The business record does not exist yet in this database. Run `pnpm seed`. |
| "Transaction numbers are only allowed on a replica set" | The database is a single server, not a replica set. Use `pnpm db:local` or Atlas. |
| `/api/health` says `degraded` | The app cannot reach the database: check `MONGODB_URI` and Atlas Network Access. |
| `pnpm e2e` says port 3100 is in use | Another test server is still running. Close it, or set `E2E_PORT`. |
