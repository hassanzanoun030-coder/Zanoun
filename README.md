<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1Hl1Ql1xD8JAV1XbCgFOIzNQvhrRV5pAy

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Developer panel password

The Developer Panel password is read only by the server from the
`DEVELOPER_PANEL_PASSWORD` environment variable. Configure this variable on the
server machine before starting the app, then restart the server. On Windows,
set it in the Environment Variables settings for the account that launches the
server (or for the system account if it runs as a service). Do not put this
password in frontend settings or commit it to the repository. If it is unset,
the Developer Panel login will remain locked and show a configuration message.

## Shared server network access

In production, configure `ZANOUN_ALLOWED_ORIGINS` on the server as a comma-separated
list of exact browser origins, including the scheme and port when non-default
(for example, `https://app.example.com`). Production does not enable cross-origin
browser access by default. Same-origin requests continue to work. Development
without this variable allows only the local origins on ports 3000, 4173, and 5173.

The application uses bearer sessions rather than cross-origin cookies for shared
database and Socket.IO access; CORS credentials are disabled. Do not use this as
a substitute for HTTPS: terminate TLS at a trusted reverse proxy or serve HTTPS
directly, and configure that proxy to set the forwarded protocol correctly.
Never put credentials in `ZANOUN_ALLOWED_ORIGINS`.

Packaged desktop clients that load the UI from `file://` may send the opaque
origin `null` when connecting to a remote server. Add `null` to the explicit
allow-list only when those clients need it; opaque origins are shared by
unrelated local documents, so prefer serving the UI from a dedicated HTTPS
origin where possible. Shared database routes still require a valid bearer
session and collection permission.

## Shared data storage

The server stores synchronized application data in `shared_database.json` by default.
To use PostgreSQL instead, set these variables in the server environment (or in its
uncommitted `.env` file) and restart the server:

```env
SHARED_DATABASE_BACKEND=postgres
DATABASE_URL=postgresql://zanoun_user:your-password@localhost:5432/zanoun
```

Create the PostgreSQL database and user first. The user needs permission to create
tables and to select, insert, and update rows in the database. On first connection,
Zanoun creates the `zanoun_shared_database` table and initializes it from the
existing `shared_database.json` file when that file is present. The file is not
deleted or changed. If PostgreSQL already has a row in that table, its data is kept.

To switch back to file storage while leaving `DATABASE_URL` configured, set
`SHARED_DATABASE_BACKEND=file` and restart. Without `SHARED_DATABASE_BACKEND`,
PostgreSQL is selected when `DATABASE_URL` is set; otherwise file storage is used.
Set `PGSSLMODE=disable` only when connecting to a PostgreSQL server that does not use
TLS. Keep database credentials out of source control.

The SQL Server connection settings are separate from synchronized application-data
storage; selecting PostgreSQL here does not remove the SQL Server connection tools.

Before enabling shared mode on a release, back up `shared_database.json` and
update all clients to a release that sends `If-Match`. Older clients will receive
`428`; stale writes receive `409` and must be reviewed/reloaded rather than
automatically retried with a newer version. Do not roll back to a server version
that accepts unconditional writes after updated clients have written data unless
all writers are stopped and the resulting data has been reconciled. Multiple
server processes were tested against one local filesystem; multi-host and
network-filesystem lock/rename semantics are not guaranteed.
