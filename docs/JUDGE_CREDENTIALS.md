# Maidan Desk — Judge & Evaluation Credentials

**Live Application:** https://maidandesk.vercel.app

These are dedicated, synthetic project evaluation accounts configured in the live database so judges and reviewers can log in immediately across all four roles without being blocked by a first-login password-change screen.

| Role | Account holder | Login ID | Password |
|---|---|---|---|
| Admin | Evaluation Admin | `judge_admin` | `JudgeAdmin#2026!` |
| Coach | Evaluation Coach | `coach` | `coach123` |
| Scout | Evaluation Scout | `scout` | `scout123` |
| Player | Evaluation Player | `md260001` | `player123` |

## Login Instructions

1. Open [https://maidandesk.vercel.app](https://maidandesk.vercel.app).
2. Select the matching role tab (**Admin**, **Coach**, **Scout**, or **Player**).
3. Enter the **Login ID** and **Password** from the table above and click **Sign In**.

## What Each Role Can Inspect

- **Admin (`judge_admin`):** Opens `/app` (Governance Workspace) to inspect academy-wide players, staff provisioning, password resets, CSV exports, and the audit log.
- **Coach (`coach`):** Opens `/app` (Coach Workspace) to inspect the 6-player Cricket cohort (5 Ready, 1 Not Ready), the 6-player Football cohort (4 Ready, 2 Not Ready), closed attendance sessions, completed matches, the locked 5/5 Cricket Trial Squad (`2026-12-05`), and the unlocked 4/5 Short Football Trial Squad (`2026-12-06`).
- **Scout (`scout`):** Opens `/app/scout` (Scouting Radar) to inspect only Ready players, their averages, PDF dossier export, and the permitted Trial Squads.
- **Player (`md260001` — Aarav Sharma):** Opens `/app` (Player Portal) to inspect personal attendance (100%), personal Cricket match history, Readiness status (`Ready`), and **My Trial Squad Result** (`Selection Result: In`, avg `18`).
