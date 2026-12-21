# NEXORA Database Structure Reference

## Scope

No relational database tables are defined in this project. The only database schema found in application source is IndexedDB database `nexora-large-data`, version 1, with one object store.

## IndexedDB object store

### `blobs`

| Property | Actual definition |
|---|---|
| Structure type | IndexedDB object store (not a SQL table) |
| Database | `nexora-large-data` |
| Database version | `1` |
| Object-store name | `blobs` |
| Key path | None; key is out-of-line |
| Key supplied by the app | String in the form `nexora-<hex hash>-<data URL length>` |
| Stored value | A browser `Blob` |
| Key behavior | IndexedDB object-store keys are unique; a write with an existing key replaces its value |
| Auto-increment | Not enabled |
| Secondary indexes | None declared |
| SQL columns / nullability / SQL defaults | Not applicable |
| SQL constraints / foreign keys | None |

The key is passed as the second argument to `objectStore.put(blob, id)` and to `objectStore.get(id)`. It is not a property inside the `Blob`. The application stores qualifying image, PDF, and octet-stream data URLs as Blobs, then stores a `nexora-idb://<key>` reference in the JSON data it persists elsewhere.

## Other browser persistence (not database tables)

`src/services/storage.js` uses `localStorage` JSON values for the main application data, company registry, Super Admin configuration, and tenant data. The tenant key pattern is `nexora_tenant_<companyId>`. Application seed data includes named collections, but those are JSON object properties and arrays; the project does not define them as relational tables. Their JavaScript object fields are not documented here as SQL columns.

No credential values or other secrets are reproduced in this reference.

