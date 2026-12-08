# Single Postgres with pgvector (no dedicated vector database)

RAG needs vector similarity search over knowledge embeddings. We store embeddings in the **same PostgreSQL** via the **pgvector** extension (a `vector` column + HNSW/ivfflat index), rather than adopting a dedicated vector database. This is an MVP under a "single database, no overengineering until funded" constraint.

## Considered options

- **Plain array + app-side cosine (current state)** — works for a handful of chunks, but a full scan with in-app distance math is unusable past a few thousand vectors. Rejected.
- **pgvector in the shared Postgres (chosen)** — one datastore, one backup/restore, approximate-nearest-neighbour search _in the query_, scales to millions of vectors. Honors the single-database rule and removes the only real scaling cliff in RAG.
- **Dedicated vector DB (Pinecone / Qdrant / Weaviate)** — strong at very large scale, but adds another service, another bill, and another failure domain. Overengineering before product-market fit. Deferred behind a scale trigger.

## Consequences

- One operational surface; vectors and relational data share transactions and backups.
- Retrieval is **scoped by `chatbot_id`** in the query — which is also what makes tenant isolation hold by construction.
- A documented **scale-trigger ladder** governs when to grow: (1) add a read replica; (2) move pgvector to its own Postgres if vectors hurt OLTP; (3) partition large tables by `workspace_id`. Build nothing until a trigger fires.
