# 🚀 Full Deployment Plan — DATABI (Frontend + Backend + Database)

> **Who is this for?** Anyone — even someone with **no coding experience** or a
> small AI model. Every step says exactly **where to click** and **what to type**.
> If a step is unclear, do **only** what is written and stop; do not improvise.
>
> **What this plan does:** Takes the whole DATABI system off your laptop
> (`localhost`) and puts it on the internet, **safely**, with **two separate
> environments** (a "practice/test" one and a "real" one), using **GitHub**,
> **Railway**, and **MongoDB Atlas**, for the **lowest possible cost**.
>
> > ℹ️ The file is named `FrontendPlan.md` for historical reasons, but it now
> > covers the **entire stack**: the Next.js **frontend**, the **backend**, and the
> > **MongoDB database**.

---

## 1. The goal in plain words

Right now the app only runs on your computer. We want:

1. A **public website** (e.g. `https://app.databi.com`) that real users can open.
2. A **backend** (the program that holds the real logic) running on the internet
   (e.g. `https://api.databi.com`).
3. A **database** (MongoDB) where all the data is stored, safely managed for us.
4. A **separate test copy** of all three, so we try changes **before** real users
   see them. Real code should **never** go straight to production.
5. Everything connected to **GitHub** so deployments happen automatically and
   safely when code is approved.
6. Strong **security** (encrypted traffic, secrets hidden, reviews required).
7. The **cheapest** setup that still does all of the above.

---

## 2. Words you need to know (mini dictionary)

| Word                     | Plain meaning                                                                    |
| ------------------------ | -------------------------------------------------------------------------------- |
| **Frontend**             | The part users see in the browser (the Next.js app).                             |
| **Backend**              | The program that holds the real data logic and talks to the database.            |
| **Database**             | Where all the data lives. Here it is **MongoDB**.                                |
| **Deploy**               | Put a program on the internet so others can use it.                              |
| **Railway**              | The hosting platform that runs the frontend and backend on the internet.         |
| **MongoDB Atlas**        | A managed service that runs the MongoDB database for us (backups, security).     |
| **Service**              | One running program inside a Railway project (frontend or backend).              |
| **Cluster**              | One running database server group inside Atlas.                                  |
| **Connection string**    | A secret address+password the backend uses to reach the database.                |
| **Environment**          | A copy of the system for a purpose: **production** (real) or **staging** (test). |
| **Repository (repo)**    | A folder of code stored on GitHub. We have two: frontend and backend.            |
| **Branch**               | A parallel version of the code. `main` = real; `develop` = test.                 |
| **Pull Request (PR)**    | A request to merge changes from one branch into another, with review.            |
| **Environment variable** | A secret/config value (like a URL or password) kept **outside** the code.        |
| **CORS**                 | A browser rule that says which website is allowed to call the backend.           |
| **TLS / HTTPS**          | Encryption that makes the little padlock 🔒 appear in the browser.               |

---

## 3. Options we explored (and why we chose Railway + Atlas)

| Option                      | Cost (small app)             | One platform for FE+BE+DB                        | GitHub auto-deploy | Dev/Prod split  | Security built-in                                              | Verdict             |
| --------------------------- | ---------------------------- | ------------------------------------------------ | ------------------ | --------------- | -------------------------------------------------------------- | ------------------- |
| **Railway + MongoDB Atlas** | **~$5/mo** + free DB tier    | ✅ FE **and** BE on Railway; DB on managed Atlas | ✅ Automatic       | ✅ Environments | ✅ HTTPS, SOC 2 Type II, private networking, encrypted secrets | ✅ **Chosen**       |
| Vercel + Atlas              | Free/$20 mo + DB             | ⚠️ FE+BE on Vercel; DB elsewhere                 | ✅ Automatic       | ✅ Built-in     | ✅ SOC 2, ISO 27001                                            | Backup (Section 16) |
| Render + Atlas              | ~$7/mo per service           | 🙂 FE+BE+DB                                      | ✅ Automatic       | ✅ Yes          | ✅ Strong                                                      | Backup              |
| Own server (VPS)            | €4–6/mo **but** lots of work | ✅ but fully manual                              | ❌ Manual          | ⚠️ Manual       | ❌ You secure it yourself                                      | Avoid               |

**Why this combination wins:**

- **Railway** hosts the **frontend and backend in one project**, on a **private
  network**, with one bill, GitHub auto-deploy, and a clean **production/staging**
  split. It is **SOC 2 Type II** compliant with **automatic HTTPS** and
  **encrypted secrets**.
- **MongoDB Atlas** runs the **database**. We use a managed service (not a
  self-hosted database) because it gives **automated backups, encryption at rest,
  and compliance certificates** — important for real user data. Atlas has a **free
  tier** to start.
- Together this is the **cheapest** path that still meets **every** requirement.

> 💰 **Cost summary (details in Section 14):** ~**$5/month** for Railway (covers
> both frontend and backend) + **$0** to start on Atlas's free database tier.

---

## 4. The picture of what we are building

```
   GitHub                          Railway (one project)              MongoDB Atlas
   ┌──────────────────┐            ┌────────────────────────┐         ┌───────────────┐
   │ DATABI-Client    │  push ──►  │ FRONTEND service        │         │ PROD cluster   │
   │ (frontend repo)  │            │  app.databi.com 🔒      │         │ (real data)    │
   │   main / develop │            │                         │         │                │
   ├──────────────────┤            │ BACKEND service         │ ──────► │ DEV cluster    │
   │ DATABI-Server    │  push ──►  │  api.databi.com 🔒      │ private │ (test data)    │
   │ (backend repo)   │            │   ▲ private network ▲   │  net/   │                │
   │   main / develop │            │                         │  TLS    │ free tier OK   │
   └──────────────────┘            └────────────────────────┘         └───────────────┘
                                       │  two environments:
                                       │  production (main) + staging (develop)
                                       ▼
                                   Real users 🌎
```

**Golden rule:** Code flows **feature branch → develop (test) → main (real)**.
It never jumps straight to `main`. This is true for **both** repos.

---

## 5. How "dev" and "prod" stay separated

| Layer        | Production (real)                | Staging / Dev (test)             |
| ------------ | -------------------------------- | -------------------------------- |
| **Frontend** | Railway `production` env, `main` | Railway `staging` env, `develop` |
| **Backend**  | Railway `production` env, `main` | Railway `staging` env, `develop` |
| **Database** | Atlas **production** cluster     | Atlas **development** cluster    |
| **URL**      | `https://app.databi.com`         | `https://dev.databi.com`         |

Each environment uses its **own** secrets, so the test system uses the **test
database** and the real system uses the **real database**. They never mix.

---

## 6. The order we build things (important!)

Build from the **bottom up**, because each layer needs the one below it:

1. **Database first** (Atlas) — because the backend needs the database address.
2. **Backend next** (Railway) — because the frontend needs the backend address.
3. **Frontend last** (Railway) — it ties everything together for users.
4. **GitHub safety + go-live checks** — applied at the end.

> 🔐 **You will create some secrets** (database passwords, a session secret).
> **Type these directly into the website fields. Never paste a password into a
> chat, an email, or the code.** This plan never asks you to share a secret with
> anyone, including an AI assistant.

---

## 7. Before you start: accounts to create (checklist)

- [ ] A **GitHub account** with access to **both** repos:
      `IKxvxn/DATABI-Client` (frontend) and the backend repo (e.g. `IKxvxn/DATABI-Server`).
- [ ] A **Railway account** — created in Section 9 (sign up **with GitHub**).
- [ ] A **MongoDB Atlas account** — created in Section 8.
- [ ] A **Google Cloud account** — only if the app uses **"Sign in with Google"**
      (it does). Needed in Section 10.5 for OAuth keys.
- [ ] (Optional) Access to your domain registrar (GoDaddy/Namecheap/Cloudflare)
      if you want `databi.com` addresses.

---

# PART A — Database (MongoDB Atlas)

## 8. Set up the database

### 8.1 Create an Atlas account

1. Go to `https://www.mongodb.com/cloud/atlas/register`.
2. Sign up (you can use **"Sign up with Google"** for speed).
3. When asked, you can skip/answer the welcome questions.

✅ **Check:** You see the Atlas dashboard.

### 8.2 Create the DEVELOPMENT cluster (free)

1. Click **"Build a Database"** (or **"Create"**).
2. Choose the **"M0"** option — it is **Free**.
3. **Provider/Region:** pick a region close to your users (e.g. an AWS region in
   North America). Leave other defaults.
4. **Name** the cluster: `databi-dev`.
5. Click **"Create Deployment"**.

✅ **Check:** A cluster named `databi-dev` appears (it takes 1–3 minutes to start).

### 8.3 Create a database user (login for the backend)

When Atlas shows the **"Connect to..."** / **"Security Quickstart"** screen:

1. Choose **"Username and Password"**.
2. Username: `databi_app`
3. Click **"Autogenerate Secure Password"** and then **"Copy"** the password.
   - 📋 **Paste it temporarily into a private notes file on your computer.** You'll
     put it into Railway later (Section 10.4). Do **not** share it.
4. Click **"Create User"**.

✅ **Check:** The user `databi_app` is listed under **Database Access**.

### 8.4 Allow the backend to connect (network access)

1. In the left menu, click **"Network Access"** → **"Add IP Address"**.
2. For now, click **"Allow Access from Anywhere"** (it fills in `0.0.0.0/0`) and
   **Confirm**.
   - 🔒 **Why this is acceptable:** Atlas still **requires the username + password
     and encrypts all traffic (TLS)**, so the database is not open to the public.
   - 🔒 **To harden later (recommended for production):** replace `0.0.0.0/0` with
     Railway's outbound IP addresses, or use Atlas **Private Endpoint** on a paid
     tier. See Section 13.

✅ **Check:** An entry appears under **Network Access** (status "Active").

### 8.5 Get the connection string (the database address)

1. On the `databi-dev` cluster, click **"Connect"** → **"Drivers"**.
2. Copy the **connection string**. It looks like:
   `mongodb+srv://databi_app:<password>@databi-dev.xxxxx.mongodb.net/?retryWrites=true&w=majority`
3. Replace `<password>` with the password you copied in Step 8.3.
4. Add the database name before the `?`, so it ends like:
   `...mongodb.net/databi?retryWrites=true&w=majority`
5. 📋 Save this complete string in your private notes — it is the **dev**
   `MONGODB_URI` you'll paste into the backend later.

✅ **Check:** You have a full `mongodb+srv://...` string with a real password and
`/databi` in it.

### 8.6 Create the PRODUCTION cluster

Repeat **8.2 → 8.5** one more time, but name the cluster `databi-prod`.

- 💡 **Cheapest start:** a second **free M0** named `databi-prod` is fine to begin.
- 🔒 **For real, sensitive production data:** upgrade `databi-prod` to a **dedicated
  M10** tier later (adds automated backups + private networking; ~$57/mo). Start
  free, upgrade when you have real users.

✅ **Check:** You now have **two** connection strings saved privately: one for
`databi-dev`, one for `databi-prod`.

---

# PART B — Backend (Railway)

## 9. Create the Railway account and project

### 9.1 Sign up

1. Go to `https://railway.com`.
2. Click **"Login"** → **"Login with GitHub"** → **"Authorize Railway"**.
3. Choose the **Hobby ($5/month)** plan so services run all the time.

✅ **Check:** You see the Railway dashboard with a **"New Project"** button.

### 9.2 Create the project and deploy the backend

1. Click **"New Project"** → **"Deploy from GitHub repo"**.
2. If needed, click **"Configure GitHub App"**, grant access to the **backend
   repo** (e.g. `DATABI-Server`), and **Save**.
3. Select the **backend repo**. Railway creates a **service** and starts building.
4. Wait 2–4 minutes for the first build.

> ℹ️ If the build needs a start command, open the service → **Settings** →
> **Deploy** → set **Custom Start Command** to the backend's start script (ask the
> backend team; common values are `npm start` or `node dist/index.js`). Railway
> provides the `PORT` value automatically — the backend must listen on
> `process.env.PORT`.

✅ **Check:** The backend service shows a green **"Active"** status.

## 10. Configure the backend (production environment)

### 10.1 Give the backend a public address

1. Open the backend service → **Settings** → **Networking** → **Public
   Networking** → **"Generate Domain"**.
2. Railway gives a URL like `https://databi-server-production.up.railway.app`.

✅ **Check:** Visiting the URL shows a backend response (often a small JSON or a
"Cannot GET /" message — that's fine, it means it's running).

### 10.2 Add the backend environment variables (production)

> The **exact variable names depend on the backend code** — confirm with the
> backend team. The list below is the **typical** set this system needs, based on
> how the frontend talks to it (sessions cookie `databi_session`, Google login,
> and the `/auth /companies /external-dbs /table-data /geo` routes).

In the backend service → **Variables** tab → add each:

| Key                    | Value (example — use your real values)        | Why it's needed                             |
| ---------------------- | --------------------------------------------- | ------------------------------------------- |
| `MONGODB_URI`          | _(the `databi-prod` string from Step 8.6)_    | Where the data is stored                    |
| `NODE_ENV`             | `production`                                  | Turns on production behavior                |
| `SESSION_SECRET`       | _(a long random text you invent, 32+ chars)_  | Signs the login cookie securely             |
| `SESSION_COOKIE_NAME`  | `databi_session`                              | Must match the frontend's cookie name       |
| `COOKIE_DOMAIN`        | `.databi.com`                                 | Lets the login cookie work across app./api. |
| `CORS_ORIGIN`          | `https://app.databi.com`                      | Allows the real frontend to call the API    |
| `GOOGLE_CLIENT_ID`     | _(from Step 10.5)_                            | "Sign in with Google"                       |
| `GOOGLE_CLIENT_SECRET` | _(from Step 10.5)_                            | "Sign in with Google"                       |
| `GOOGLE_CALLBACK_URL`  | `https://api.databi.com/auth/google/callback` | Where Google sends users back               |

> 💡 To create `SESSION_SECRET`, just mash the keyboard for ~40 characters, or use
> a password generator. Keep it private.

✅ **Check:** All variables appear in the list; Railway redeploys automatically.

### 10.3 Set the production branch for the backend

1. Backend service → **Settings** → **Source** → set **Branch** to **`main`**.

✅ **Check:** Source shows branch `main`.

### 10.4 (Reference) where the database password lives

The database username/password is **inside** `MONGODB_URI` (Step 10.2). You do not
enter it anywhere else. ✅

### 10.5 Set up "Sign in with Google" keys (OAuth)

Only needed because the app offers Google login.

1. Go to `https://console.cloud.google.com/`. Create a project named `DATABI`.
2. In the left menu: **APIs & Services** → **OAuth consent screen**. Choose
   **External**, fill the app name `DATABI`, your support email, and **Save**.
3. Then **APIs & Services** → **Credentials** → **"Create Credentials"** →
   **"OAuth client ID"** → Application type **"Web application"**.
4. Under **Authorized redirect URIs**, click **Add URI** and enter **both**:
   - `https://api.databi.com/auth/google/callback` (production)
   - `https://api-dev.databi.com/auth/google/callback` (staging)
5. Click **Create**. Copy the **Client ID** and **Client Secret**.
6. Paste them into the backend variables (`GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`) from Step 10.2.

✅ **Check:** You have a Client ID and Secret saved into Railway.

---

# PART C — Frontend (Railway)

## 11. Deploy the frontend

### 11.1 Add the frontend service to the same project

1. Open your Railway **project** (the one with the backend).
2. Click **"New"** (or **"+ Create"**) → **"GitHub Repo"** → select
   **`DATABI-Client`** (the frontend).
3. Railway adds a **second service** and builds it. It auto-detects Next.js and
   runs `npm run build` then `npm start`.

> ℹ️ If the start fails, open the frontend service → **Settings** → **Deploy** →
> **Custom Start Command** → `npx next start -p $PORT`. Save and redeploy.

✅ **Check:** Now the project shows **two** services: backend and frontend, both
**Active**.

### 11.2 Give the frontend a public address

1. Frontend service → **Settings** → **Networking** → **Public Networking** →
   **"Generate Domain"**.

✅ **Check:** The generated URL opens the DATABI login page with HTTPS 🔒.

### 11.3 Add the frontend environment variables (production)

This project uses these **exact** names:

| Key                        | Value (example)                                   |
| -------------------------- | ------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`      | `https://api.databi.com` _(your backend address)_ |
| `NEXT_PUBLIC_COMPANY_ID`   | `691a633ffb8f9654ce33af92`                        |
| `NEXT_PUBLIC_DEFAULT_LANG` | `es`                                              |
| `SESSION_COOKIE_NAME`      | `databi_session`                                  |

> ℹ️ Optional path overrides (`NEXT_PUBLIC_COMPANY_PATH`,
> `NEXT_PUBLIC_EXTERNAL_DBS_PATH`, `NEXT_PUBLIC_TABLE_DATA_PATH`) — **skip** unless
> the backend team says otherwise; the app has safe defaults.

✅ **Check:** The four variables appear; after redeploy, the login page can reach
the backend.

### 11.4 Set the production branch for the frontend

1. Frontend service → **Settings** → **Source** → set **Branch** to **`main`**.

✅ **Check:** Source shows `main`.

---

# PART D — Make the test (staging) copy & go live

## 12. Create the STAGING environment (test copy of everything)

This makes a second copy of **both services** that tracks the `develop` branch and
uses the **dev database**.

1. At the **top of the project**, click the **environment switcher** (says
   **"production"**).
2. Click **"New Environment"** → name it `staging` → choose **"fork from
   production"** (copies both services and their variables).
3. With the switcher now on **`staging`**, change the **branch** of **each**
   service to **`develop`** (service → **Settings** → **Source** → Branch =
   `develop`).
4. Update the **staging variables** so they point at test resources:
   - **Backend** service (staging): set `MONGODB_URI` to the **`databi-dev`**
     string (Step 8.5); set `CORS_ORIGIN` to `https://dev.databi.com`;
     set `GOOGLE_CALLBACK_URL` to `https://api-dev.databi.com/auth/google/callback`.
   - **Frontend** service (staging): set `NEXT_PUBLIC_API_URL` to the **dev backend
     URL** (e.g. `https://api-dev.databi.com`).
5. **Generate domains** for the staging services (each service → **Settings** →
   **Networking** → **Generate Domain**).

✅ **Check:** Toggling the switcher between **production** and **staging** shows two
separate copies, each with its **own** database and URLs.

## 13. (Optional) Custom domains + hardening

### 13.1 Custom domains

For each public service, in the right environment:

1. Service → **Settings** → **Networking** → **Custom Domain** → **Add**.
2. Production: `app.databi.com` (frontend) and `api.databi.com` (backend).
   Staging: `dev.databi.com` (frontend) and `api-dev.databi.com` (backend).
3. Add the **CNAME** Railway shows into your domain's **DNS settings**.
4. Wait for each to go **Active** with HTTPS 🔒.

> 🍪 **Why custom subdomains matter for login:** with `app.databi.com` and
> `api.databi.com` sharing the `databi.com` domain, the login cookie works
> smoothly (same-site). The temporary `*.up.railway.app` URLs are different
> domains, which can block the login cookie. **Use the custom subdomains for real
> use.**

### 13.2 Database network hardening (recommended for production)

1. In Railway, open the **backend** service → **Settings** → look for **static
   outbound IP** (may require enabling). Copy the IP(s).
2. In Atlas → **Network Access** → replace `0.0.0.0/0` with those exact IPs.

✅ **Check:** Atlas only allows Railway's IPs, and the app still works.

## 14. Turn on GitHub safety (BOTH repos)

Do this for **`DATABI-Client`** and the **backend repo**.

### 14.1 Create the `develop` branch

1. Repo page → branch dropdown → type `develop` → **"Create branch: develop from
   main"**.

### 14.2 Protect `main`

1. Repo → **Settings** → **Branches** → **Add branch ruleset** → pattern `main`.
2. Turn ON: **Require a pull request**, **Require 1 approval**, **Require status
   checks to pass**, **Do not allow bypassing**. **Save**.

### 14.3 Turn on scanning

1. Repo → **Settings** → **Code security** → enable **Dependabot alerts**,
   **Dependabot security updates**, and **Secret scanning**.

✅ **Check:** Both repos have a `develop` branch, a protected `main`, and scanning
enabled.

---

## 15. Day-to-day workflow (how to safely ship a change)

Same routine for frontend or backend:

1. Create a **feature branch** from `develop`.
2. Open a **Pull Request** into **`develop`** → review → merge.
   → The **staging** system (`dev.databi.com`) updates automatically.
3. Test on staging. When good, open a **PR from `develop` into `main`**.
4. `main` is protected → needs **1 approval** + passing checks.
5. Merge → **production** (`app.databi.com`) updates automatically.

```
feature ──PR──► develop (staging + dev DB) ──PR + review──► main (production + prod DB)
```

✅ Code physically cannot reach production without testing and a review.

---

## 16. Security checklist (compliance)

- [ ] **HTTPS everywhere** — every site shows the padlock 🔒 (automatic).
- [ ] **Secrets not in code** — all in Railway Variables / Atlas; repos ignore
      `.env*` (already in `.gitignore`).
- [ ] **Separate credentials per environment** — production uses the prod DB and
      prod backend; staging uses the dev DB and dev backend.
- [ ] **Database requires login + TLS** — Atlas user/password + encrypted traffic;
      network access restricted to Railway IPs where possible (Section 13.2).
- [ ] **`main` protected on both repos** — PR + 1 approval (Section 14.2).
- [ ] **Dependency + secret scanning ON** — both repos (Section 14.3).
- [ ] **Least privilege** — only required people are in the Railway project
      (**Settings → Members**) and Atlas (**Project Access**). Remove leavers.
- [ ] **Compliant providers** — Railway (SOC 2 Type II) and MongoDB Atlas (SOC 2,
      ISO 27001, GDPR, encryption at rest).

---

## 17. Cost breakdown (cheapest that meets all requirements)

| Item                             | Cost to start     | If you scale up later          |
| -------------------------------- | ----------------- | ------------------------------ |
| **Railway Hobby** (FE + BE)      | **$5 / month**    | + usage if traffic grows       |
| **MongoDB Atlas — dev cluster**  | **$0** (free M0)  | stays free                     |
| **MongoDB Atlas — prod cluster** | **$0** (free M0)  | ~$57/mo (M10) for backups + HA |
| **GitHub**                       | **$0**            | $0                             |
| **HTTPS / TLS**                  | **$0** (included) | $0                             |
| **Custom domains (optional)**    | —                 | ~$10–15 / year (registrar)     |
| **Google OAuth**                 | **$0**            | $0                             |
| **Total to start**               | **~$5 / month**   | grows only with real usage     |

---

## 18. If production breaks: how to roll back (undo)

1. Set the environment switcher to **production**.
2. Open the affected service (frontend or backend) → **Deployments** tab.
3. Find the **last working deployment** (older, green check).
4. Click **"⋯"** → **"Redeploy"** / **"Rollback to this deployment"** → confirm.

✅ The system returns to the working version in under a minute. No coding needed.

---

## 19. Quick reference (cheat sheet)

| I want to…                         | Where to go                                                            |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Change which backend the app calls | Railway → **frontend** service → **Variables** → `NEXT_PUBLIC_API_URL` |
| Change the database the API uses   | Railway → **backend** service → **Variables** → `MONGODB_URI`          |
| Switch between dev and prod        | Railway → **environment switcher** at the top (production/staging)     |
| See errors / logs                  | Railway → service → **Deployments** → click a deployment               |
| Manage database users / access     | Atlas → **Database Access** / **Network Access**                       |
| Add a teammate                     | Railway **Settings → Members**; Atlas **Project Access**               |
| Undo a bad release                 | Railway → service → **Deployments** → redeploy an older one            |
| Approve a release to production    | GitHub → **Pull Requests** → merge `develop` → `main`                  |

---

## 20. Backup plan: Vercel for the frontend (optional)

If you ever want best-in-class frontend performance (global CDN, first-class
previews), host **only the frontend** on Vercel instead of Railway. Keep the
**backend on Railway** and the **database on Atlas**.

1. Sign up at `https://vercel.com/signup` with **GitHub**.
2. **Add New… → Project** → import `DATABI-Client` → keep the **Next.js** preset.
3. Add the **same frontend variables** from Section 11.3 — **Production** values
   for real, **Preview/Development** values for test (different `NEXT_PUBLIC_API_URL`).
4. **Deploy.** Vercel auto-deploys `main` to Production and other branches to
   Preview URLs. Assign `dev.databi.com` to the `develop` branch under
   **Settings → Domains**.

> Trade-off: two hosting platforms to manage. For a single-platform, lowest-ops
> setup, **Railway remains the recommended choice**.

---

## ✅ Done

When every checkbox in Sec tions 14 and 16 is ticked, the **whole system** is:

- **Frontend, backend, and database live on the internet** with HTTPS,
- Split into **dev** (`dev.databi.com`) and **prod** (`app.databi.com`), each with
  its **own database**,
- Connected to **GitHub** with automatic, review-gated deployments for both repos,
- **Secure and compliant**, at the **lowest cost** that meets all requirements.
