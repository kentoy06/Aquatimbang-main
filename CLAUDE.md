# Working on AquaTimbang (instructions for Claude)

AquaTimbang is a capstone project: a React (Vite) website in `src/` and a
Django REST API in `backend/`. See `README.md` to run it and
`docs/DEPLOYMENT.md` for hosting (Cloudflare Pages + PythonAnywhere).

## Pull requests

- After finishing and pushing a change, **always open a pull request** to
  `main` without waiting to be asked, and give the team the link. The team
  reviews and merges it themselves; never merge it yourself.
- If the branch's previous pull request was already merged, start the branch
  again from the latest `main` and open a new pull request.
- In the pull request description, say whether PythonAnywhere needs
  `python manage.py migrate` (a database change) or only `git pull` + Reload.

## Notes for the panel

The team must be able to explain every change to their capstone panel.

- Add plain-language comments (`NOTE:`) in the code you change: what it does,
  the formula, and the variables used.
- For forecasting, keep clear what is predicted (the dependent variable: the
  daily published price per kg) and what explains it (the independent
  variables: fuel price, rainy, stormy, holiday). See the notes at the top of
  `backend/api/forecasting.py`.
- Say how the change supports the system's goals: fair pricing,
  transparency, and better market information.
- Update `docs/PANEL-NOTES.md` when a feature, formula or automation changes.
- Update `docs/WHERE-TO-FIND.md` when a feature is added or moved: which
  account, which side menu button, and what is on that page. In the pull
  request description, also say where to find the change.

## Checks before pushing

- `cd backend && python manage.py test api`
- `npm run build`
- Vendor-facing text: add Filipino and Cebuano translations in
  `src/i18n/vendor.js`.
