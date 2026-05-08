# Multi-Tenant Feature Flag Management System

A small SaaS-like feature flag system with:

- Super Admin frontend
- Organization Admin frontend
- End User frontend
- Node.js Express backend
- SQLite persistent database
- Custom JWT authentication

## Run

```bash
npm install
cp .env.example .env
npm start
```

Open:

- Super Admin: http://localhost:5000/super-admin
- Organization Admin: http://localhost:5000/admin
- End User: http://localhost:5000/user

## Static Super Admin Credentials

```text
Email: superadmin@example.com
Password: super123
```

## Flow

1. Super Admin logs in.
2. Super Admin creates an organization with a name and slug.
3. Organization Admin signs up using the organization slug.
4. Organization Admin creates feature flags for that organization.
5. End User enters organization slug and feature key to check whether the feature is enabled.
