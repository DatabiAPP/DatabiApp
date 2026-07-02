# 🚀 Setup & Installation Guide — Databi Server

This guide walks you through installing dependencies, configuring the environment, and running the server locally or in production.

---

## Prerequisites

Before starting, ensure you have:

- **Node.js** `>= 18` (16+ may work, but 18+ recommended for ESM stability)
  - Check: `node --version`
- **npm** `>= 9`
  - Check: `npm --version`
- **MongoDB** running and accessible
  - For development: can be local or remote (Atlas, Docker container, etc.)
- **Git** (for version control)

### Optional for Development

- A MongoDB GUI like **MongoDB Compass** (helpful for debugging)
- **Postman** or **VS Code REST Client** (for testing endpoints)

---

## Step 1: Clone the Repository

```bash
git clone https://github.com/your-org/databi-server.git
cd databi-server
```

---

## Step 2: Install Dependencies

```bash
npm install
```

This will install all packages listed in `package.json`, including the shared types library
(the `predev` script will also run `npm install @ikxvxn/databi-sharedtypes@latest`).

> **Note:** If `npm install` hangs or fails, try clearing the cache:
>
> ```bash
> npm cache clean --force
> npm install
> ```

---

## Step 3: Configure Environment Variables

The server requires a `.env` file in the project root with the following variables:

### Create `.env`

Copy the template below and fill in your values:

```bash
# Server
PORT=3001

# MongoDB (Primary connection - main data)
MONGO_URI=mongodb://localhost:27017/databi

# MongoDB (Geographic data for Costa Rica)
GEO_MONGO_URI=mongodb://localhost:27017/geo_cr

# Frontend URL (for CORS)
FRONTEND_BASE_URL=http://localhost:3000

# Encryption (AES-256-CBC keys - MUST be hex strings)
# Generate with: openssl rand -hex 32 (key) and openssl rand -hex 16 (iv)
ENCRYPTION_KEY=your-32-char-hex-key-here
ENCRYPTION_IV=your-16-char-hex-iv-here

# Session cookies
SESSION_COOKIE_NAME=databi_session
SESSION_COOKIE_DOMAIN=localhost
SESSION_COOKIE_SECURE=false        # true in production with HTTPS
SESSION_COOKIE_SAMESITE=lax

# Google OAuth (get from Google Cloud Console)
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3001/auth/google/callback

# Concurrency control
P_LIMIT=10                         # Max concurrent syncs

# Language (defaults to 'es' if not set)
DEFAULT_LANGUAGE=es
```

### Generate Encryption Keys

For `ENCRYPTION_KEY` and `ENCRYPTION_IV`, generate secure hex strings:

**On macOS/Linux:**

```bash
openssl rand -hex 32  # for ENCRYPTION_KEY
openssl rand -hex 16  # for ENCRYPTION_IV
```

**On Windows (PowerShell):**

```powershell
# For ENCRYPTION_KEY (32 hex chars = 16 bytes)
[BitConverter]::ToString([byte[]](1..16 | ForEach-Object { Get-Random -Maximum 256 })) -replace '-', ''

# For ENCRYPTION_IV (16 hex chars = 8 bytes)
[BitConverter]::ToString([byte[]](1..8 | ForEach-Object { Get-Random -Maximum 256 })) -replace '-', ''
```

Or use an online generator (less secure, but convenient for development): https://www.cryptogenerator.com/

### MongoDB Setup

#### Local MongoDB

**Using Docker (recommended for development):**

```bash
docker run -d -p 27017:27017 --name databi-mongo mongo:latest
docker run -d -p 27018:27017 --name databi-geo-mongo mongo:latest
```

Then set in `.env`:

```
MONGO_URI=mongodb://localhost:27017/databi
GEO_MONGO_URI=mongodb://localhost:27018/geo_cr
```

**Using MongoDB Atlas (cloud):**

1. Create account at https://www.mongodb.com/cloud/atlas
2. Create a project and database
3. Get connection string (replace `<username>`, `<password>`, `<cluster>`)
4. Set in `.env`:

```
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/databi?retryWrites=true&w=majority
GEO_MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/geo_cr?retryWrites=true&w=majority
```

#### Verify MongoDB Connection

```bash
# Using MongoDB shell (if installed locally)
mongosh "mongodb://localhost:27017"
```

---

## Step 4: Run in Development Mode

```bash
npm run dev
```

You should see:

```
Server listening on port 3001
Conexión a MongoDB exitosa
[Geographic] Conexión a GEO_CR inicializada
DATABI MAIN - sincronización global de BDs: 2026-06-23T...
```

### Test the Server

Open a new terminal and test an endpoint:

```bash
# Test geo endpoint
curl http://localhost:3001/geo/provincias

# Or with HTTPie
http GET http://localhost:3001/geo/provincias

# Or use VS Code REST Client extension with a .http file
GET http://localhost:3001/geo/provincias
```

---

## Step 5: Code Formatting

Before committing, format your code:

```bash
npm run format
```

This runs Prettier on all `.ts`, `.js`, `.json`, and `.md` files.

---

## Development Workflow

### Typical Development Session

1. **Start the server:**

   ```bash
   npm run dev
   ```

   Leave this running; `tsx watch` will auto-reload on file changes.

2. **In another terminal, make changes:**

   - Edit files in `services/`, `controllers/`, `routes/`, etc.
   - Check the server terminal for compilation errors.

3. **Test your changes:**

   ```bash
   curl http://localhost:3001/your/endpoint
   # or use Postman/REST Client
   ```

4. **Review your code against the Checklist:**

   - See [CONTRIBUTING.md](CONTRIBUTING.md) § "📝 Checklist de PR"

5. **Format and commit:**
   ```bash
   npm run format
   git add .
   git commit -m "feat: describe your changes"
   ```

### Debugging

**Enable verbose logging:**

```bash
# In a file, add console.log statements or use NODE_DEBUG
NODE_DEBUG=mongoose npm run dev
```

**Use VS Code Debugger:**
Create `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Launch Server",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "dev"],
      "console": "integratedTerminal",
      "internalConsoleOptions": "neverOpen"
    }
  ]
}
```

Then press `F5` to debug (breakpoints work as expected).

---

## Production Deployment

### Build for Production

Since the project uses ESM + TypeScript directly:

```bash
# Option 1: Run directly with tsx (no build step needed)
tsx app.ts

# Option 2: Compile TypeScript first (optional)
npx tsc
node dist/app.js
```

### Environment Variables in Production

Set these in your hosting platform (Heroku, AWS, etc.):

- All variables from `.env`
- Set `SESSION_COOKIE_SECURE=true` (requires HTTPS)
- Use strong, randomly generated encryption keys
- Use production MongoDB URIs (Atlas, AWS DocumentDB, etc.)

### Docker Deployment

Create a `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3001

CMD ["npm", "run", "dev"]
```

Build and run:

```bash
docker build -t databi-server .
docker run -p 3001:3001 --env-file .env databi-server
```

### Performance Tuning

- **P_LIMIT:** Increase if you have many external databases syncing (default 10)
- **MongoDB indices:** Already defined in models, but verify they exist in production
- **Connection pooling:** Mongoose handles this; monitor in production with APM tools

---

## Troubleshooting

### "MONGO_URI no está definida en el environment"

**Solution:** Add `MONGO_URI` to your `.env` file or environment variables.

### "Module not found: @ikxvxn/databi-sharedtypes"

**Solution:** Run `npm install`. If persists, clear cache:

```bash
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

### "Error: listen EADDRINUSE `:3001`"

**Solution:** Port 3001 is in use. Either:

- Kill the process using port 3001
- Change `PORT` in `.env` to a free port (e.g., 3002)

### "Compilation errors after git pull"

**Solution:** The shared types library may have updated. Run:

```bash
npm run predev  # explicitly runs the predev script
npm run dev
```

### "TypeError: Cannot read property 'typeOfOrigin' of null"

**Solution:** An `ExternalDb` record is missing required fields. Check MongoDB directly:

```bash
db.externaldbs.findOne({ typeOfOrigin: { $exists: false } })
```

### MongoDB connection timeouts

**Solution:**

- Verify MongoDB is running: `mongosh localhost:27017`
- Check firewall/network rules
- For Atlas: whitelist your IP or use network access "0.0.0.0/0" (for development only)

### "Conexión a MongoDB exitosa" but then crashes

**Solution:** Check the error logs for schema validation errors. Enable verbose logging:

```bash
NODE_DEBUG=mongoose npm run dev
```

---

## Next Steps

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) for code style and patterns
2. Read [ONBOARDING.md](ONBOARDING.md) for architecture and study plan
3. Check [CONTRIBUTING.md](CONTRIBUTING.md) § "📝 Checklist de PR" before opening any PR
4. Follow the 7-phase study plan in [ONBOARDING.md](ONBOARDING.md)

---

## Useful Commands Summary

```bash
npm install                 # Install dependencies
npm run predev             # Update shared types explicitly
npm run dev                # Start dev server (tsx watch)
npm run format             # Format code with Prettier

# Testing endpoints (using curl or HTTPie)
curl http://localhost:3001/geo/provincias
http GET http://localhost:3001/companies/:id

# Docker
docker run -d -p 27017:27017 mongo:latest       # Start MongoDB container
docker ps                                        # List running containers
```

---

## Getting Help

- **Errors in code?** Check the console logs when running `npm run dev`
- **Questions about architecture?** Read the relevant section in [ONBOARDING.md](ONBOARDING.md)
- **Questions about patterns?** Check [CONTRIBUTING.md](CONTRIBUTING.md)
- **Need to debug?** Use VS Code debugger (see § "Debugging" above)

Good luck! 🚀
