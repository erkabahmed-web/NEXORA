# NEXORA Actual Database ERD

## Inspection result

The inspected project contains no SQL relational schema, migrations, ORM models, or backend database definitions. The only database schema explicitly created by application code is a browser IndexedDB database with one object store. The diagram below models that store's actual key/value structure; it is not a proposed SQL schema.

```mermaid
erDiagram
    BLOBS {
        string key PK "Out-of-line IndexedDB key; not a SQL column"
        Blob value "Blob payload stored under the key"
    }
```

`BLOBS` is the IndexedDB object store named `blobs` in database `nexora-large-data`, version 1. Its key is supplied separately to `put(blob, id)`; the store has no `keyPath`. In application writes, that key is a string generated as `nexora-<hex hash>-<data URL length>`. IndexedDB enforces key uniqueness within the store. The `PK` marker represents this object-store identity key, not a declared relational primary-key constraint.

There are no other database entities or declared relationships to draw. Company, user, sales, inventory, and other collections found in application state are browser-stored JSON, not database tables.

## Browser JSON storage (not relational entities)

The storage service also stores JSON values in `localStorage`, including `nexora_data`, `nexora_companies`, `nexora_super_admin`, and tenant-specific keys following `nexora_tenant_<companyId>`. These values do not have a database-enforced column schema, primary keys, foreign keys, or relational constraints, so they are intentionally excluded from the ER diagram.

Some supported binary data is stored in the `blobs` object store and represented in JSON by `nexora-idb://<key>` strings. This is an application-level lookup convention, not a database foreign key.

## Source evidence

- `src/services/storage.js`: defines database name/version and creates the `blobs` object store without a key path.
- `src/services/storage.js`: writes and reads `Blob` values using separately supplied keys.
- `src/services/storage.js`: defines the browser JSON storage keys and tenant-key convention.
- Project manifests and tracked source contain no SQL schema, migration, or ORM model definitions.

