# Deployment Guide: DATABI-Client on Vercel

This document explains how DATABI-Client is deployed to Vercel using a Hobby account with two environments: **Preview** (development branch) and **Production** (master branch).

---

## Overview

Your Vercel project is configured with automatic Git-based deployments:

- **Production Environment** → `master` branch → `app.databi.com` (or similar)
- **Preview Environment** → `development` branch → `dev.databi.com` (or auto-generated URL)

Every time you push code to either branch, Vercel automatically builds and deploys your application.

---

## Environment Configuration

### Production Environment

**Branch Tracking:** `master`

- Triggered when you push commits to the `master` branch
- Creates a **Production Deployment** that goes live immediately
- Uses production environment variables set in Vercel Dashboard
- Updates your custom production domain (`app.databi.com`)
- This is your live, user-facing application

**How it works:**

```
Local master branch
        ↓
git push origin master
        ↓
GitHub receives push
        ↓
Vercel webhook triggered
        ↓
Vercel builds Next.js application
        ↓
Production Deployment created
        ↓
Production domain updated
        ↓
Users see new version
```

### Preview Environment

**Branch Tracking:** `development`

- Triggered when you push commits to the `development` branch
- Creates a **Preview Deployment** for testing
- Uses preview environment variables set in Vercel Dashboard
- Gets an auto-generated URL (e.g., `databi-client-git-development-[team].vercel.app`)
- Does NOT update production domain

> **Seguridad:** por defecto un Preview puede ser público. Activar *Vercel Authentication* y aislar
> las variables de Preview (base de datos, secretos y Blob de pruebas) según
> [PREVIEW_PROTECTION.md](./PREVIEW_PROTECTION.md).

**How it works:**

```
Local development branch
        ↓
git push origin development
        ↓
GitHub receives push
        ↓
Vercel webhook triggered
        ↓
Vercel builds Next.js application
        ↓
Preview Deployment created
        ↓
Preview URL generated
        ↓
Link posted to PR (if exists)
```

---

## Workflow: Development → Production

### Step 1: Feature Development

```bash
# Create feature branch from development
git checkout development
git pull origin development
git checkout -b feature/my-feature

# Make changes, commit, push
git add .
git commit -m "feat: add new feature"
git push origin feature/my-feature
```

→ **Vercel creates a preview deployment** for your feature branch
→ **Preview URL** available in PR comments or Vercel Dashboard

### Step 2: Test Preview

1. Open the preview URL provided by Vercel
2. Test your changes with **preview environment variables**
3. Team reviews and approves changes

### Step 3: Merge to Development

```bash
# Merge feature branch → development (via GitHub PR)
# Once approved, merge PR on GitHub
```

→ **Vercel redeploys development branch**
→ **Preview environment** updated at `dev.databi.com`
→ Test integrated changes in development environment

### Step 4: Promote to Production

When development is ready for production:

```bash
# Create PR: development → master (on GitHub)
# After review and approval, merge to master
```

→ **Vercel creates a production deployment**
→ **Production domain** updated automatically
→ **All users see new version immediately**

---

## Environment Variables

Environment variables are configured separately for each environment in the Vercel Dashboard.

### Setting Environment Variables

1. Go to your Vercel project dashboard
2. Click **Settings** → **Environment Variables**
3. Set variables with environment scope:
   - **Production** – Only used on production deployments
   - **Preview** – Only used on preview deployments (except specific branches)
   - **Development** – Used only on `development` branch (if configured)

### Example: Database Connection

**Production:**

```
DATABASE_URL=mongodb+srv://user:pass@prod-cluster.mongodb.net/databi
```

**Preview/Development:**

```
DATABASE_URL=mongodb+srv://user:pass@dev-cluster.mongodb.net/databi
```

### Common Environment Variables

```env
# Next.js API URL (backend)
NEXT_PUBLIC_API_URL=https://api.databi.com          # Production
NEXT_PUBLIC_API_URL=https://dev-api.databi.com      # Preview

# Google OAuth
NEXT_PUBLIC_GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com

# Session config
SESSION_COOKIE_NAME=databi_session
NEXT_PUBLIC_COMPANY_ID=your-company-id
NEXT_PUBLIC_DEFAULT_LANG=es
```

---

## Deployment URLs

### Production Domain

Your production domain is configured in Vercel Settings:

- **Custom Domain:** `app.databi.com` (or whatever you set)
- **Default Vercel Domain:** `databi-client.vercel.app`
- **Branch:** `master`

### Preview URLs

Preview deployments get auto-generated URLs:

- **Format:** `databi-client-git-[branch]-[team].vercel.app`
- **Example:** `databi-client-git-feature-my-feature-acme.vercel.app`
- **Branch:** Any branch except `master`

You can also assign a custom domain to the `development` branch:

1. Go to **Settings** → **Domains** in Vercel Dashboard
2. Add a domain (e.g., `dev.databi.com`)
3. Assign it to the `development` branch
4. Every push to `development` updates `dev.databi.com`

---

## Build & Deploy Process

When Vercel deploys your application:

1. **Webhook received** – GitHub notifies Vercel of new push
2. **Build** – Vercel runs `npm run build` (from `package.json`)
3. **Analysis** – Vercel scans for Next.js optimization opportunities
4. **Deploy** – Application deployed to Vercel's edge network
5. **Domain updated** – Custom domain points to new deployment (production only)

### Build Settings

Your Next.js project should have:

**`package.json`:**

```json
{
  "scripts": {
    "build": "next build",
    "start": "next start",
    "dev": "next dev"
  }
}
```

Vercel automatically runs `npm run build`, so make sure this command succeeds locally before pushing.

---

## Monitoring Deployments

### Vercel Dashboard

1. Go to https://vercel.com/dashboard
2. Select your project (`databi-client`)
3. View **Deployments** tab:
   - ✅ Successful deployments (blue)
   - ⏳ In-progress deployments (yellow)
   - ❌ Failed deployments (red)

### Deployment Details

Click any deployment to see:

- **Build logs** – Output from `npm run build`
- **Function logs** – Errors from API routes
- **Environment variables** – Applied to this deployment
- **Performance metrics** – Bundle size, Core Web Vitals
- **Rollback** – Revert to previous deployment

### GitHub Integration

In your GitHub PR:

- Vercel posts a comment with preview URL
- Shows build status (pass/fail)
- Shows performance metrics

---

## Troubleshooting

### Build Fails

1. **Check build logs** in Vercel Dashboard
2. **Reproduce locally:**
   ```bash
   npm run build
   ```
3. **Common issues:**
   - Missing environment variables → Set in Vercel Dashboard
   - TypeScript errors → Fix and commit
   - Missing dependencies → Run `npm install` and commit `package-lock.json`

### Preview URL Not Working

1. Check that your branch is pushed to GitHub
2. Wait 1-2 minutes for Vercel to detect and build
3. Refresh the preview URL
4. Check Vercel Dashboard for build errors

### Production Not Updated

1. **Verify push to master:**
   ```bash
   git log --oneline master -5
   ```
2. **Check Vercel Dashboard** for production deployment status
3. **Check custom domain DNS** if using custom domain
4. **Clear browser cache** (Ctrl+Shift+Delete)

---

## Best Practices

### Before Every Production Deployment

1. ✅ Test on preview environment (development branch)
2. ✅ Run tests locally: `npm test`
3. ✅ Check build locally: `npm run build`
4. ✅ Review changes in PR
5. ✅ Get approval from team member
6. ✅ Merge to `master`

### Commit Messages

Use clear, descriptive commit messages:

```bash
# Good
git commit -m "feat: add data export functionality"
git commit -m "fix: resolve session timeout issue"
git commit -m "perf: optimize table rendering"

# Avoid
git commit -m "fix stuff"
git commit -m "update"
```

### Rollback Strategy

If production has issues:

1. **Option A: Revert commit**

   ```bash
   git revert HEAD
   git push origin master
   ```

   → New deployment with reverted code

2. **Option B: Manual rollback in Vercel**
   - Go to **Deployments** tab
   - Click previous working deployment
   - Click **Promote to Production**
     → Immediate rollback

---

## Quick Reference

| Task                 | Command                                           |
| -------------------- | ------------------------------------------------- |
| Start development    | `npm run dev`                                     |
| Build locally        | `npm run build`                                   |
| Test locally         | `npm test`                                        |
| Push feature         | `git push origin feature/name`                    |
| Deploy to preview    | Merge to `development` (automatic)                |
| Deploy to production | Merge to `master` (automatic)                     |
| Check deployments    | https://vercel.com/dashboard                      |
| View build logs      | Vercel Dashboard → Deployments → Click deployment |
| Access preview URL   | Check GitHub PR comment or Vercel Dashboard       |
| Access production    | Visit `app.databi.com`                            |

---

## References

- [Vercel Environments Documentation](https://vercel.com/docs/deployments/environments)
- [Vercel Git Integration](https://vercel.com/docs/git)
- [Vercel Production Branch Setup](https://vercel.com/docs/git#customizing-the-production-branch)
- [Next.js Deployment on Vercel](https://nextjs.org/learn/basics/deploying-nextjs-app/deploy)
