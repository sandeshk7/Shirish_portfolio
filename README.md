# SHIRISH — Graphic Designer & Motion Graphics Portfolio + CMS

Personal portfolio website and private admin CMS for **Shirish Adhikari** (`shirishcreates`), built with semantic HTML5, CSS3, vanilla JavaScript, and a Node.js / Express backend.

---

## Architecture Overview

- **Public Portfolio (`/public`)**:
  - `index.html` — Hero, Selected Work overview, Featured projects, Services summary, About, Experience timeline, Creative Toolkit & Skills, Case Studies, and Contact form.
  - `work.html` — Dynamic portfolio browser with 6 primary categories, nested subcategories of arbitrary depth, client & campaign filters, shareable hash URLs (`#/category/subcategory?client=...&campaign=...`), masonry gallery supporting mixed aspect ratios, lazy loading, keyboard-accessible lightbox with fullscreen, and MP4 video viewer.
  - `services.html` & `service-detail.html` — Four-group service catalogue (`Digital Design`, `Brand Identity`, `Print & Promotional Design`, `Motion Graphics`) with group tabs, search filter, and dedicated service detail pages linking directly into the contact form.
  - `project.html` (also served at `case-study.html`) — Structured case study template rendering `Fonepoints Campaign Designs` and `Manchester United Social Media Rebrand` from the CMS store.
- **Private Admin Dashboard (`/admin`)**:
  - Session-authenticated CMS at `/admin` (`login.html`, `dashboard.html`, `projects.html`, `categories.html`, `clients.html`, `services.html`, `media.html`, `case-studies.html`, `content.html`, `settings.html`).
- **Backend (`/server`)**:
  - Express REST API (`/api/*` public endpoints and `/api/admin/*` protected endpoints), `express-session` with `session-file-store`, `bcrypt` password hashing, `multer` + `sharp` image/thumbnail processing, and atomic JSON collection storage.

---

## Data Storage Note (JSON Store vs. MySQL)

Per the override note in `PROJECT_SPEC.md`, this application **does not require MySQL or an external database server**. All collections (`admins`, `categories`, `clients`, `projects`, `media`, `services`, `case_studies`, `experience`, `settings`, `contact_messages`) are stored as JSON files in `/data` via `server/db/store.js`, and user sessions are persisted in `/data/sessions` via `session-file-store`.

See [database/schema.md](database/schema.md) for the full collection schema. If you later migrate to MySQL, replace the collection methods in `server/db/store.js` while keeping the REST API contracts unchanged.

---

## Local Setup on Windows

### Prerequisites
- **Node.js 18+** (`node -v`) and **npm**

### 1. Install dependencies
Open PowerShell in the project folder:
```powershell
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and set a strong `SESSION_SECRET`:
```powershell
Copy-Item .env.example .env
```
Generate a random 48-byte hex secret:
```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
Paste that value into `.env` as `SESSION_SECRET=...`.

### 3. Initialize the data store
Seeds categories, clients, services, experience entries, default site settings, and initial case studies into `/data` (skips collections that already contain data):
```powershell
npm run db:init
```

### 4. Create the first admin account
Run the interactive CLI prompt (requires a valid email and a password of at least 10 characters):
```powershell
npm run create-admin
```
There is no public registration page by design. Re-running `npm run create-admin` with an existing email updates that admin's password.

### 5. Start the server
```powershell
npm start
```
Or with automatic reload during development:
```powershell
npm run dev
```
- Public site: `http://localhost:3000/`
- Admin dashboard: `http://localhost:3000/admin`

### 6. Run store tests
```powershell
npm test
```

---

## Environment Variables (`.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port Express listens on |
| `NODE_ENV` | `development` | Set to `production` behind HTTPS (enables `secure` session cookies) |
| `SESSION_SECRET` | *(required)* | Secret used to sign `portfolio.sid` session cookies; server exits if missing |
| `CORS_ORIGIN` | `true` (reflect origin) | Allowed origin(s) for CORS in production (e.g. `https://yourdomain.com`) |
| `SITE_URL` | *(address being visited)* | Public address, e.g. `https://yourdomain.com`; used in canonical links, `/sitemap.xml` and link previews |
| `RATE_LIMIT_MAX` | `300` | Global API/page rate limit per 15-minute window |
| `LOGIN_RATE_LIMIT_MAX` | `10` | Max `/api/auth/login` attempts per 15-minute window |
| `BCRYPT_ROUNDS` | `10` | Cost factor for `bcrypt` password hashing |
| `DATA_DIR` | `./data` | Optional custom directory for JSON collections and `/sessions` |
| `MAX_UPLOAD_MB` | `100` | Maximum per-file upload size in MB for images/videos |

---

## How Pages Load

- **Content comes with the page.** `server/lib/pages.js` puts the published data, search tags and the hero text into each HTML file as it is sent, so a visit makes no API calls. A new public page needs an entry in `PAGES` there and a link in the sitemap list.
- **3D poster gallery (`public/js/spiral.js`)** loads when a visitor gets near it, draws each poster image once however often it repeats, and lowers its resolution if frames run late. Without WebGL it becomes a plain row of posters.
- **Opening film (`public/js/intro.js`)** plays on the first visit and on refresh. It is skipped on very slow (2G) connections, with data saving or reduced motion, and gives up if the page is not ready about five seconds after the screen goes black.
- **Files in `public/vendor` are cached for 30 days.** Give a changed file a new name. The three.js bundle is built from `scripts/three-gallery.entry.js`; the command is at the top of that file.

---

## Uploading & Organizing Designs in `/admin`

1. **Sign in** at `http://localhost:3000/admin` using the credentials created with `npm run create-admin`.
2. **Categories (`/admin/categories.html`)**:
   - Manage top-level categories and nested subcategories of any depth (e.g., `Design for Fonepoints` → `In-App Designs` → `Banners`).
   - Use the `↑` / `↓` buttons to reorder siblings or toggle `Published` to hide/show categories on the public site.
3. **Clients (`/admin/clients.html`)**:
   - Add or reorder clients (such as `eSewa`, `Fonepay`, `KFC`) and link them to a category (e.g., `Social Media Design`).
4. **Projects & Media (`/admin/projects.html`)**:
   - Click **New Project**, choose the category/subcategory, optional client, campaign name, year, and description, and click **Save project**.
   - Once saved, drag and drop multiple `JPG`, `PNG`, `WebP`, `GIF`, or `MP4` files into the gallery dropzone.
   - Images are automatically optimized and given `-thumb.webp` thumbnails under `/server/uploads/images/YYYY/MM/`; MP4 videos are stored under `/server/uploads/videos/YYYY/MM/`.
   - Drag cards to reorder gallery items, click **Set cover** to choose the cover image, edit **Alt text** and **Caption** inline, or **Replace** / **Delete** individual files.
   - Toggle **Publish / Unpublish** and **Feature / Unfeature** directly from the project list.
5. **Services (`/admin/services.html`)**, **Case Studies (`/admin/case-studies.html`)**, **Website Content & CV (`/admin/content.html`)**, and **Settings (`/admin/settings.html`)**:
   - Edit service groups/deliverables/thumbnails, edit the two case studies (`## Section` headings in content render as numbered sections on `project.html`), update Hero/About/Contact/Experience/Toolkit text, and upload your PDF CV.

---

## Deployment Steps

1. **Provision a Node.js 18+ host** (VPS, Render, Railway, Fly.io, DigitalOcean App Platform, etc.) behind HTTPS (Nginx, Caddy, or platform TLS).
2. **Configure persistent storage**:
   - Mount persistent disk volumes for both:
     - `/data` (or point `DATA_DIR` to a persistent mount) — stores all JSON data and session files.
     - `/server/uploads` — stores uploaded images, generated thumbnails, MP4 videos, and the uploaded PDF CV.
   - Without persistent mounts, ephemeral container restarts will wipe uploaded media and CMS changes.
3. **Set production environment variables**:
   - `NODE_ENV=production` (ensures `secure: true` session cookies over HTTPS; `app.set('trust proxy', 1)` is already enabled for reverse proxies)
   - `SESSION_SECRET=<strong-random-64+-char-secret>`
   - `CORS_ORIGIN=https://your-domain.com`
   - `SITE_URL=https://your-domain.com`
   - `PORT=3000` (or platform-assigned port)
4. **Install & initialize on first deploy**:
   ```bash
   npm ci --omit=dev
   npm run db:init
   npm run create-admin
   npm start
   ```
5. **Backups**: Back up `/data` and `/server/uploads` regularly (note: `/data/sessions` can be excluded from backups).

---

## Features Requiring External Configuration

- **Contact Form Email Delivery (SMTP)**:
  - Submissions to `POST /api/contact` are validated and saved persistently in `/data/contact_messages.json`.
  - No SMTP provider is configured by default, so the public form honestly informs visitors that their message was saved and no email was sent (`email_configured: false`).
  - To send email notifications on submission, install a mail transport (e.g., `nodemailer`), add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `CONTACT_TO_EMAIL` to `.env`, and update `server/routes/public.js` (`POST /api/contact`) to send the message and set `email_configured: true` only when delivery succeeds.
- **Custom Domain & HTTPS**:
  - Required in production when `NODE_ENV=production` so `secure` session cookies work properly on `/admin`.
- **Cloud Object Storage (optional)**:
  - Uploads currently write to local disk under `/server/uploads`. If deploying across multiple stateless instances without a shared volume, replace disk storage in `server/lib/upload.js` with S3/R2-compatible object storage.
