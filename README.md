# Daymark — Daily Tracker

A mobile-friendly daily task tracker built with OpenUI5 and SAP Fiori's Horizon theme. The app uses a UI5 MVC structure, so its views, controller, component, and manifest follow familiar Fiori conventions.

## Published app

The app is published with GitHub Pages at <https://s-rohitks.github.io/daily-tracker/>. Changes pushed to the `predator` branch are deployed automatically by GitHub Actions.

## Run locally

The UI5 runtime is loaded from SAP's UI5 CDN, so an internet connection is needed. From the repository root, serve the `webapp` folder:

```sh
python3 -m http.server 8080 --directory webapp
```

Open [http://localhost:8080](http://localhost:8080).

## Tasks and saved data

- Add tasks with a category, due date, and priority; mark tasks complete or delete them.
- Filter tasks by all, today, upcoming, or completed, and see daily counts at a glance.
- Changes are saved automatically in this browser's local storage and remain after refreshing or reopening the app on this device.
- Use **Export** regularly to download a JSON backup. **Import** restores a backup and replaces the tasks on this device after confirmation.

This starter app stores data only in the current browser profile. It does not sync across browsers or devices, and clearing browser site data can remove saved tasks; keep an exported backup for safekeeping.
