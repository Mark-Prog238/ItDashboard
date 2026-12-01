# IT Dashboard

An internal IT operations and monitoring dashboard built with **Next.js 16**, **React 19**, **TypeScript**, and **Tailwind CSS v4** to centralize infrastructure monitoring, Mobile POS administration, equipment handover documentation, and audit logging.

---

## Features

- **Dashboard Overview (`/dashboard`)** — Centralized operational metrics, charts, and quick access to IT workflows.
- **Infrastructure & Hyper-V (`/infrastructure/hyperv`)** — Monitor and manage Hyper-V hosts and virtual machines.
- **Mobile POS Management (`/mobilepos`)** — Manage Mobile POS **devices** (`/mobilepos/devices`) and **users** (`/mobilepos/users`) integrated with Microsoft SQL Server.
- **Equipment Handover / Primopredaja (`/primopredaja`)** — Generate standardized IT equipment handover protocols (*Prevzem*, *Vračilo*, *Zamenjava*) from a Word template (`file.docx`) with export to **DOCX** and **PDF** (via headless LibreOffice).
- **Security Advisories (`/security/advisories`)** — Track security alerts and advisories in one place.
- **Service Status (`/status`)** — Monitor the health and availability of internal services.
- **Admin & Audit Logs (`/admin`, `/admin/logs`)** — Role-based administration, audit trail inspection, cache cleanup, audit log archival, and backup exports.
- **Authentication & RBAC** — Active Directory (LDAPS) sign-in powered by **Better Auth** with group-based authorization.
- **Dark & Light Mode** — Full theme support via `next-themes`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Framework** | Next.js 16 (App Router, `standalone`), React 19, TypeScript 5 |
| **Styling & UI** | Tailwind CSS v4, Base UI, Lucide React, Motion, Recharts |
| **Data & State** | TanStack Table, TanStack Form, TanStack Pacer, Zustand, Zod v4 |
| **Authentication** | Better Auth, Active Directory / LDAPS (`ldapts`) |
| **Databases** | PostgreSQL (`pg`), Microsoft SQL Server (`mssql`) |
| **Document Export** | Docxtemplater, PizZip, jsPDF, LibreOffice Writer (headless PDF conversion) |
| **Logging & Ops** | Pino, Docker (`node:24-alpine`), Docker Compose, GitHub Actions |

---

## Project Structure

```text
.
├── app/
│   ├── (auth)/                 # Sign-in page
│   ├── (dashboard)/            # Authenticated dashboard routes
│   │   ├── admin/              # Admin overview & audit logs
│   │   ├── dashboard/          # Main dashboard
│   │   ├── infrastructure/     # Infrastructure & Hyper-V views
│   │   ├── mobilepos/          # Mobile POS devices & users
│   │   ├── primopredaja/       # Equipment handover generator
│   │   ├── security/           # Security advisories
│   │   ├── settings/           # User settings
│   │   └── status/             # Service status monitor
│   └── api/auth/[...all]/      # Better Auth API handler
├── components/                 # Shared UI, charts, layout, and motion components
├── features/                   # Feature-sliced modules (queries, actions, components, stores)
├── lib/                        # Database clients, logger, audit helpers, utilities
├── scripts/                    # DB backup (Bash/PowerShell) & audit log archival scripts
├── file.docx                   # DOCX template for equipment handover protocols
├── Dockerfile                  # Multi-stage production container (includes LibreOffice)
└── compose.yaml                # Docker Compose stack (app + backup profile)
```

---

## Getting Started

### Prerequisites

- **Node.js 24+** (or Docker & Docker Compose)
- **PostgreSQL** database (dashboard state, auth sessions, audit logs)
- **Microsoft SQL Server** database (for Mobile POS)
- **Active Directory (LDAPS)** server
- **LibreOffice** installed locally *(only required for DOCX → PDF export in local dev; already bundled in Docker)*

### 1. Clone & Install

```bash
git clone https://github.com/Mark-Prog238/ItDashboard.git
cd ItDashboard
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root:

```env
# Better Auth
BETTER_AUTH_SECRET="replace-with-a-high-entropy-secret"
BETTER_AUTH_URL="http://localhost:3000"

# Active Directory (LDAPS)
LDAP_URL="ldaps://ad.example.com:636"
LDAP_DOMAIN="example.com"
LDAP_NETBIOS_DOMAIN="EXAMPLE"
LDAP_BASE_DN="DC=example,DC=com"

# PostgreSQL (Dashboard & Audit Logs)
DATABASE_HOST="127.0.0.1"
DATABASE_PORT="5432"
DATABASE_NAME="it_dashboard"
DATABASE_USER="postgres"
DATABASE_PASSWORD="your-password"

# MSSQL (Mobile POS)
VALKIRE_DATABASE_URL="Server=db.example.com,1433;Database=valkire;User Id=user;Password=pass;Encrypt=true;"

# Optional: LibreOffice binary path (if not in PATH)
# LIBREOFFICE_PATH="/usr/bin/soffice"

# Retention & Backups
AUDIT_RETENTION_DAYS="90"
BACKUP_RETENTION_DAYS="14"
```

### 3. Run Locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production application |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint across the codebase |

---

## Production & Operations

### Docker Deployment

The production `Dockerfile` builds a `standalone` Next.js image on `node:24-alpine` with LibreOffice Writer and fonts pre-installed for PDF generation:

```bash
docker compose up --build -d
```

The app is exposed on `http://localhost:8080` (mapped to container port `3000`).

### Backups & Audit Log Archival

- **PostgreSQL Backups (Docker):**
  ```bash
  docker compose --profile backup run --rm db-backup
  ```
- **Host Backup Scripts:** `scripts/db-backup.sh` (Linux/macOS) and `scripts/db-backup.ps1` (Windows) support `--dry-run` / `-DryRun`, SHA-256 checksums, and retention pruning.
- **Audit Log Archival:**
  ```bash
  node scripts/audit-archive.mjs --dry-run
  node scripts/audit-archive.mjs --retention-days=90 --export-ndjson=./backups/audit-archive.ndjson
  ```

For full deployment, restore, and archival instructions, see [README.Docker.md](./README.Docker.md).
