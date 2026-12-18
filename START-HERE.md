# Start here

TAGR is a web app: you photograph clothes or shoes, and it shows what they are and what they sell for
second-hand. The work is split in three. **You build parts 1 and 2.**

| Part | What | Who | Files |
| --- | --- | --- | --- |
| 1 | **Discover page**: search by words or photo, with filters | **You** | `frontend/features/discovery/` |
| 2 | **Saved products page**: watchlist, price changes, comparison | **You** | `frontend/features/saved/` |
| 3 | Scanner, product page, calculator, server, real marketplaces | Us | everything else |

The server is already built, and so are the functions that fetch data. Your two pages exist as empty
placeholders. You need **no API keys**: the app runs on made-up test data.

## 1. Install (once)

You need [Python 3.11 or newer](https://www.python.org/downloads/) and [Node.js 22 LTS](https://nodejs.org).

Clone the repository to a **short path**, such as `C:\dev\Market-Ai`. Long Windows paths break the installation.
Open a terminal in that folder.

Windows (PowerShell):

```powershell
Set-Content .env "APP_ENV=fixtures"
cd backend
py -3 -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
cd ..\frontend
npm ci
```

Mac or Linux:

```bash
echo "APP_ENV=fixtures" > .env
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -e ".[dev]"
cd ../frontend
npm ci
```

## 2. Run (every time)

Use two terminals, both opened in the project folder.

Terminal 1, the server:

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

(Mac or Linux: `.venv/bin/python` instead of `.venv\Scripts\python`.)

Terminal 2, the website:

```powershell
cd frontend
npm run dev
```

Open http://localhost:3000. You should see a yellow bar that says **Synthetic test data**. If you do not,
the server is not running or `.env` is missing.

## 3. Build

Do one part at a time. Each has its own brief, with a prompt you can give to an AI coding tool:

1. [Part 1: Discover](docs/parts/PART-1-DISCOVER.md)
2. [Part 2: Saved products](docs/parts/PART-2-SAVED.md)

## 4. Rules that keep our work compatible

- **Only change these:** `frontend/features/discovery/`, `frontend/features/saved/`,
  `frontend/tests/discover.test.ts` and `frontend/tests/saved.test.ts`. Add as many files as you like there.
- You may **use** anything in `frontend/lib/` and `frontend/components/ui/`, but do not edit it. Need a
  change or a new package? Write it in your pull request and we will make it.
- Keep the names `DiscoverView` and `SavedView`, because the pages import them.
- **Never make up data.** A missing price shows "No data", never 0. Asking prices and completed sales are
  never mixed. Every listing links to its source.
- Asking prices are orange (`asking`) and sales are blue (`sold`), as on the product page.

## 5. Check before you hand it in

In the `frontend` folder, all three must finish without errors:

```powershell
npm run typecheck
npm test
npm run build
```

Then go through the "Done when" list in both briefs.

## 6. Hand it in

Use one branch and one pull request for each part, so part 1 can be merged before part 2 is finished:

```powershell
git switch main
git pull
git switch -c feature/discover
```

Commit as you go. When the checks in step 5 pass, push the branch and open a pull request into `main`:

```powershell
git push -u origin feature/discover
```

Then do the same for part 2 on `feature/saved`. Write in the pull request what works, what does not, and
anything you want changed outside your folders.

Never commit `.env`, `node_modules`, `.next` or `.venv`. Git already ignores them.
