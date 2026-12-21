# NEXORA Database Relationships

## Declared database relationships

No SQL foreign keys, ORM relations, junction tables, or relational joins are declared in the inspected project. Therefore, the actual relational foreign-key relationship count is **0**.

The IndexedDB `blobs` object store has one key/value mapping: an out-of-line IndexedDB key identifies a stored `Blob`. This is the identity mechanism of that object store, not a relationship between relational tables.

## Application-level references (not foreign keys)

The following links are implemented as browser-storage conventions or ordinary application data. They are not database-enforced relationships:

- **Tenant selection:** tenant data is read from a `localStorage` key derived from the session's `companyId` (`nexora_tenant_<companyId>`). This is key naming and client behavior, not a company-to-tenant foreign key.
- **Company identity fields:** application normalization fills `companyId` on user and employee objects. No database constraint validates those values against the company registry.
- **Binary-data references:** serialized JSON may contain `nexora-idb://<key>` strings that the storage service resolves with `getBlob(key)`. No relational FK or referential-integrity constraint protects these references.

The ERD intentionally does not draw these application-level references as foreign-key relationships. They are not enforced by a central database and do not establish relational cardinality or tenant isolation.

