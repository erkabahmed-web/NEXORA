# NEXORA Database Schema Summary

## Counts

| Measure | Count | Notes |
|---|---:|---|
| Relational database tables | 0 | No SQL or ORM schema definitions found |
| IndexedDB object stores | 1 | `blobs` in `nexora-large-data`, version 1 |
| Relational primary-key constraints | 0 | No relational tables exist |
| IndexedDB object-store keys | 1 | Out-of-line key for `blobs`; app writes string keys |
| Foreign keys | 0 | None declared |
| Relational relationships | 0 | No FK-backed relationships or junction tables |
| Secondary IndexedDB indexes | 0 | None created in source |
| Migrations | 0 | None found |
| SQL schema files | 0 | None found |
| ORM entity/model definitions | 0 | None found |

## Interpretation

The project is a frontend application and does not define a server-side relational database. It persists application JSON through browser `localStorage` and stores selected binary values in the single IndexedDB object store described above. Application arrays and ID-like fields are not database tables or foreign keys.

These counts describe schema definitions found in the repository source, not records in a particular user's browser profile. Runtime browser data was not queried.

## Inspection scope

Reviewed tracked project source and configuration, including `package.json`, `package-lock.json`, `vite.config.js`, `vercel.json`, and `src/services/storage.js`; searched for SQL DDL, migrations, ORM models, database clients, keys, and references. Generated build output and installed dependencies were not treated as schema sources.

