# Putting AquaTimbang online

The website (React) is already published by GitHub Pages at
`https://kentoy06.github.io/Aquatimbang-main/`. It needs the Django backend
running somewhere on the internet to log in and load data. This guide uses
**PythonAnywhere's free plan**, because it:

- runs Django with HTTPS included,
- keeps the database file and uploaded photos and documents (many free hosts
  delete them on restart).

**Database:** the free plan does **not** include MySQL. On the free plan the
backend uses **SQLite**, a database stored in one file
(`backend/db.sqlite3`). It needs no setup and is fine for a capstone demo.
Django works the same with both, so no code changes. If the panel asks:
the system is built for MySQL (used on the development computers), and
the demo server uses SQLite only because of the free plan. To use MySQL
online, upgrade PythonAnywhere to a paid plan and follow
[Using MySQL (paid plan)](#using-mysql-paid-plan) at the end.

> These steps follow PythonAnywhere's documented setup. They could not be
> tried from the development environment, so if a screen looks different,
> follow PythonAnywhere's own help page for that step.

Replace `yourname` below with your PythonAnywhere username.

---

## 1. Create the account

Sign up at <https://www.pythonanywhere.com> (Beginner / free plan).
Your backend address will be `https://yourname.pythonanywhere.com`.
On the free plan there is nothing to set up in the Databases tab.

## 2. Get the code and install the packages

Open **Consoles → Bash** and run:

```bash
git clone https://github.com/kentoy06/Aquatimbang-main.git
cd Aquatimbang-main/backend
mkvirtualenv --python=python3.11 --system-site-packages aquatimbang
pip install -r requirements.txt
```

`--system-site-packages` reuses the numpy, pandas, scipy and statsmodels that
PythonAnywhere already has installed, which saves disk space (the free plan
has 512 MB). Check what is left with `du -sh ~`.

If the install stops with a disk-quota error, install only what the site
needs and skip the auto-order search:

```bash
pip install "Django>=5.2,<5.3" "djangorestframework>=3.18,<4" "django-cors-headers>=4.9,<5" Pillow
```

Forecasts still work without `pmdarima`: when the SARIMAX libraries are
missing, the forecast page shows the trend line with its warning (UC-6 E1).

## 3. Settings file

Still in `Aquatimbang-main/backend`, create the settings file:

```bash
nano .env
```

Paste this, fill in your values, then save with **Ctrl+O, Enter, Ctrl+X**:

```ini
DJANGO_SECRET_KEY=paste-a-long-random-string-here
DJANGO_DEBUG=False
DJANGO_ALLOWED_HOSTS=yourname.pythonanywhere.com
CSRF_TRUSTED_ORIGINS=https://yourname.pythonanywhere.com

# No DB_ENGINE line: the free plan uses SQLite (backend/db.sqlite3).

CORS_ALLOWED_ORIGINS=https://kentoy06.github.io
FRONTEND_URL=https://kentoy06.github.io/Aquatimbang-main/
MEDIA_ROOT=/home/yourname/aquatimbang-media

# Email for password reset links and lockout notices (optional, see step 7).
EMAIL_HOST=
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
```

Make the secret key with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(50))"
```

## 4. Create the tables and the first Administrator

```bash
python manage.py migrate
python manage.py setup_aquatimbang --admin-username admin --admin-email you@example.com
python manage.py collectstatic --noinput
mkdir -p ~/aquatimbang-media
```

`setup_aquatimbang` creates the three roles (Administrator, LGU Officer,
Fish Vendor) and asks for the Administrator's password. Afterwards log in as
that Administrator and add the municipalities, markets and fish species.

## 5. Set up the web app

Open the **Web** tab → **Add a new web app** → *Manual configuration* →
**Python 3.11**. Then on that page:

1. **Virtualenv:** `/home/yourname/.virtualenvs/aquatimbang`
2. **Source code:** `/home/yourname/Aquatimbang-main/backend`
3. **WSGI configuration file:** click the link, delete everything, paste:

   ```python
   import os
   import sys

   path = "/home/yourname/Aquatimbang-main/backend"
   if path not in sys.path:
       sys.path.insert(0, path)

   os.environ["DJANGO_SETTINGS_MODULE"] = "aquatimbang_backend.settings"

   from django.core.wsgi import get_wsgi_application
   application = get_wsgi_application()
   ```

4. **Static files:** URL `/static/` → Directory `/home/yourname/Aquatimbang-main/backend/staticfiles`
5. **Force HTTPS:** turn on.
6. Click the green **Reload** button.

Check it: <https://yourname.pythonanywhere.com/api/health/> should answer.
If not, open the **error log** link on the Web tab.

## 6. Point the website at the backend

On GitHub: **kentoy06/Aquatimbang-main → Settings → Secrets and variables →
Actions → Variables → New repository variable**

- Name: `VITE_API_BASE_URL`
- Value: `https://yourname.pythonanywhere.com/api`

Then **Actions → Deploy to GitHub Pages → Run workflow** (or push any
change). When it finishes, the website logs in using the online backend.

## 6b. Host the website on Cloudflare Pages (instead of GitHub Pages)

Cloudflare Pages hosts only the website (React). The backend, database, and
photos stay on PythonAnywhere: Cloudflare cannot run Django or the forecasting
libraries.

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com) (a free account is enough).
2. **Workers & Pages → Create → Pages → Connect to Git**, allow access to GitHub,
   and choose **kentoy06/Aquatimbang-main**.
3. Build settings:
   - Production branch: `main`
   - Framework preset: **React (Vite)** (or None)
   - Build command: `npm run build`
   - Build output directory: `dist`
4. **Environment variables (Production)** → add
   `VITE_API_BASE_URL` = `https://yourname.pythonanywhere.com/api`
   (Node 22 is picked up from the `.node-version` file; the site is built for
   the address root automatically.)
5. **Save and Deploy.** The site appears at `https://<project-name>.pages.dev`.
   Every merge into `main` rebuilds it automatically.
6. Tell the backend about the new address. On PythonAnywhere, edit
   `~/Aquatimbang-main/backend/.env` and change these lines (keep the GitHub
   address in the lists while you still use it):

   ```ini
   CORS_ALLOWED_ORIGINS=https://<project-name>.pages.dev,https://kentoy06.github.io
   CSRF_TRUSTED_ORIGINS=https://yourname.pythonanywhere.com,https://<project-name>.pages.dev
   FRONTEND_URL=https://<project-name>.pages.dev/
   ```

   Then **Reload** the web app on the Web tab.
7. Optional: a custom domain such as `aquatimbang.com` under the Pages
   project's **Custom domains** tab. Add it to the three lines above too.

Once the Cloudflare site works, the GitHub Pages workflow can be turned off
(Actions → Deploy to GitHub Pages → Disable workflow) or left running as a backup.

## 7. Email (optional): password reset and lockout notices

Without email settings, emails are only written to the server log. To send
them for real with Gmail:

1. Turn on **2-Step Verification** for the Gmail account.
2. Create an **App password** (Google Account → Security → App passwords).
3. In `.env` set:

   ```ini
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USE_TLS=True
   EMAIL_HOST_USER=yourteam@gmail.com
   EMAIL_HOST_PASSWORD=the-16-letter-app-password
   DEFAULT_FROM_EMAIL=AquaTimbang <yourteam@gmail.com>
   ```

4. Reload the web app.

Free PythonAnywhere accounts can only reach approved sites; Gmail's mail
server is one of them. If emails fail, check PythonAnywhere's help page on
sending email from a free account.

## 8. Updating the online backend later

```bash
cd ~/Aquatimbang-main && git pull
cd backend && workon aquatimbang
pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
```

Then click **Reload** on the Web tab.

## 9. Database backups, and putting one back

The system backs up the database at the first login of each day, into
`backend/backups` (see Administrator → System → Database Backup). To make one now:

```bash
cd ~/Aquatimbang-main/backend && workon aquatimbang && python manage.py backup_database
```

**To put a backup back** (everything saved after that backup is replaced):

1. See the list:

   ```bash
   cd ~/Aquatimbang-main/backend && workon aquatimbang && python manage.py restore_database
   ```

2. Run it again with a name from the list, and type `YES`:

   ```bash
   python manage.py restore_database aquatimbang-2027-01-01.sqlite3.gz
   ```

3. **Web** tab → **Reload**. Everyone logs in again.

The database as it was is saved first as `before-restore-….sqlite3.gz`; use that
name in step 2 to undo the restore. A downloaded backup works too: upload it on
the **Files** tab and give its path.

**MySQL** backups are `.json.gz` files. Put one back into an *empty* database:
`python manage.py migrate`, then `python manage.py flush`, then
`python manage.py loaddata <path of the file>`.

## Things to know

- **Free plan:** log in to PythonAnywhere at least once every 3 months and
  click "Run until 3 months from today" on the Web tab, or the site stops.
- **Test data:** the online database starts empty. Real prices must be
  entered (or imported) there; your laptop's database is separate.
- **Privacy:** uploaded IDs, permits and photos are only served to logged-in
  reviewers; only fish photos are public.

## Using MySQL (paid plan)

After upgrading PythonAnywhere to a paid plan:

1. **Databases** tab → set a MySQL password → create a database named
   `aquatimbang` (full name `yourname$aquatimbang`). The host is shown under
   *Connecting:*, e.g. `yourname.mysql.pythonanywhere-services.com`.
2. Add to `backend/.env`:

   ```ini
   DB_ENGINE=mysql
   DB_NAME=yourname$aquatimbang
   DB_USER=yourname
   DB_PASSWORD=your-mysql-password
   DB_HOST=yourname.mysql.pythonanywhere-services.com
   DB_PORT=3306
   ```

3. Run `python manage.py migrate` and `python manage.py setup_aquatimbang`
   again (the MySQL database starts empty), then **Reload** the web app.

## Demo data (before the DVMF price history arrives)

To show the forecast and "Why is the price changing?" without real data, load
about two years of **simulated** prices and matching weather, fuel and holiday
records for Cebu City:

```
workon aquatimbang && cd ~/Aquatimbang-main/backend
python manage.py load_fish_species      # if the fish list is empty
python manage.py load_demo_data
```

- Demo prices have the source `SIMULATED DEMO DATA`, and demo external factors
  start with `[Demo]`, so they are easy to recognise. Tell the panel the data is
  simulated.
- Days that already have a real price or external factor are skipped.
- Before importing the real DVMF history, remove all demo data:
  `python manage.py load_demo_data --clear`. Real records are never touched.
- The first forecast for each fish takes up to a minute. Open each one once
  before the demo; after that the saved forecast loads instantly.

## Archiving unused vendor accounts

Fish Vendor accounts with no login for 5 years (or, if they never logged in,
5 years after registering) are archived automatically: they can't log in, but
nothing is deleted. The check runs by itself once a day, at the first login of
the day, so no scheduled task is needed. To run it now:

```
python manage.py archive_inactive_vendors
```

An Administrator reactivates an archived vendor in User Management (Inactive
tab, ▶ Activate).
