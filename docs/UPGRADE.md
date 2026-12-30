# Install the Festival update

This archive contains the full game, a built client and an offline practice file. The game source comes from the existing Punju Fight workspace. Use a separate Git branch to review differences against your deployed repository. Keep any later changes you made to the live site.

## Keep existing data

1. Stop new room creation while deploying. Let active rounds end and stop the old worker before starting the new worker. Live rooms use process memory. The next startup refunds locks left by an interrupted process.
2. Back up the database privately. For SQLite, stop the app before copying its database and any sidecar files. Keep the same database path and working directory. For PostgreSQL take a snapshot and keep the existing DATABASE_URL. If the host only provides temporary disk, store SQLite on a persistent volume or migrate the existing data to persistent storage first. Pointing the app at an empty database will show an empty account list.
3. Keep your existing JWT_SECRET, database credentials and cookie settings. The archive excludes secrets, Git metadata, Python environments and databases. Server environment values take precedence, followed by the root .env and then backend/.env. Never add these secrets to the Vercel frontend.
4. Startup applies backend/migrations/002_festival.sql once after 001. It adds the daily claim table, a ledger index and the arena field with a default for older matches. Account rows and wallet amounts stay in place. Do not rerun the initial SQL by hand. Do not rerun registration for an existing account. Run one Python worker and one replica using the current database.

## Copy and test on Windows

Save the new ZIP to Downloads. The commands assume the folder from your previous PowerShell session and an existing origin remote. Check the first two commands. Save any uncommitted work on its own branch before continuing. Use a fresh extraction directory.

```powershell
Set-Location 'E:\Downloads\Punju-Fight\PunjuFight'
git status --short
git remote -v
git switch -c feature/punju-festival
$unpack = Join-Path $env:TEMP ('pf-' + [guid]::NewGuid())
Expand-Archive -LiteralPath "$HOME\Downloads\Punju-Fight-Festival.zip" -DestinationPath $unpack
$update = Join-Path $unpack 'PunjuFight'
Get-ChildItem -LiteralPath $update -Force | Where-Object { $_.Name -notin @('Dockerfile','compose.yaml') } | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination . -Recurse -Force }
git status --short
git diff -- frontend/vercel.json frontend/vite.config.ts backend/main.py backend/db.py
```

This copies the supplied source into the working branch. It keeps your existing Dockerfile and Compose file. If you use containers, compare both with the copies in the extracted folder. The backend requires both frontend/src/catalog.json and frontend/src/signatures.json at runtime. Keep all additional routes or deployment settings specific to your repository. Only the API rewrite for the supplied EthioDeploy domain is included. If your EthioDeploy build installs from a Dockerfile, copy requirements.txt from the project root before running pip. The optional backend/requirements.txt contains the same packages for builds that copy that file separately. Keep both dependency lists in sync.

Use the existing Python 3.12 environment or create a fresh one to avoid conflicts with the old .venv. Activation is optional. For a local test of the update, use an isolated database and local browser origin in this PowerShell window. These process settings disappear when you close the window.

```powershell
py -3.12 -m venv .pf-venv
$python = '.\.pf-venv\Scripts\python.exe'
& $python -m pip install -r requirements-dev.txt
& $python -m pytest -q backend/tests
Push-Location frontend
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency install failed' }
npm run build
node solo.mjs
Pop-Location
$env:DATABASE_URL = 'sqlite:///./festival-sandbox.db'
$env:PUBLIC_ORIGIN = 'http://127.0.0.1:8000'
$env:SECURE_COOKIE = 'false'
& $python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --workers 1 --ws-max-size 2048 --no-access-log
```

Open http://127.0.0.1:8000 in a regular and a private browser window. After testing, stop the server with Ctrl+C and close the test shell. Your live accounts stay in the original database. Use the README instructions for the normal local game.

## Push the update

Open a new PowerShell window after checking the changes. The branch push lets you review the update before merging into the deployment branch.

```powershell
Set-Location 'E:\Downloads\Punju-Fight\PunjuFight'
git add -- backend frontend docs README.md requirements.txt requirements-dev.txt configure.py Play-Windows.cmd .env.example .gitignore .dockerignore
git diff --cached --stat
git diff --cached --name-only
```

Check that only the intended files are staged before running the next commands.

```powershell
git commit -m "Upgrade Punju Fight combat, arenas, match settlement and daily rewards"
git push -u origin feature/punju-festival
```

Exclude any .env, database, local environment, deployment key or unrelated file. If your deployment manifest needed changes, stage that reviewed file too. Open a pull request to the production branch. If both services deploy from main, merge the branch when ready to roll out both builds. Keep preview deployments separate from the production database.

## Vercel and EthioDeploy

| Location | Existing setting or required value |
| --- | --- |
| Vercel project root | frontend |
| Build and output | npm run build and dist |
| Vercel frontend variable | VITE_WS_URL=wss://punju-fight.ethiodeploy.app |
| frontend/vercel.json | /api/:path* → https://punju-fight.ethiodeploy.app/api/:path* |
| EthioDeploy | PUBLIC_ORIGIN=https://frontend-kushvanth.vercel.app |
| EthioDeploy | SECURE_COOKIE=true |
| EthioDeploy secrets | Preserve DATABASE_URL and JWT_SECRET |
| Backend entry point | backend.main:app from the project root, one worker, existing public port mapping |

Use the exact origin visible in the address bar. New preview aliases have different origins. Use the production domain above for the production account test. HTTP requests use relative URLs and the X-Game header. WebSockets use the configured host and a one-use room ticket fetched with the existing session. Keep WebSocket upgrades and the Sec-WebSocket-Protocol header enabled. Suppress sensitive headers and room URLs in logs. Do not relax origin or cookie validation. Rebuild the Vercel frontend after setting VITE_WS_URL.

After deployment, close old tabs and reopen the production site. Check an existing account's inventory, history and balance. Open a free room, accept the same arena on both devices, and check that both connections become ready. A 401 from /api/me before login is expected. A 403 on a POST requires checking the exact Origin and X-Game header. A room stuck connecting requires checking the ticket response and the WS upgrade. Never post full cookies or tokens in logs or screenshots.

If you must roll back, stop the new worker and preserve the latest data and ledger. A pre-upgrade backup predates any matches or daily claims processed after the upgrade. Reconcile those changes before restoring a snapshot.
