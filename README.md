# CanWeHire

Recruiter dashboard for matching a pasted job description against Lavi Sharma's resume.

## Local Development

```bash
npm run dev
```

Open `http://localhost:3000`.

## Local Embeddings

The app uses free local embeddings through `@xenova/transformers` with:

```text
Xenova/all-MiniLM-L6-v2
```

The model returns 384-dimensional vectors and is downloaded/cached locally by Transformers.js on first use.

## Supabase pgvector

Create the vector schema in Supabase with:

```sql
supabase/migrations/001_resume_chunks_pgvector.sql
```

Set these env vars for server-side indexing/search:

```bash
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
```

Index the parsed resume chunks:

```bash
curl -X POST http://localhost:3000/api/index-resume
```

After indexing, `/api/match` embeds the JD locally and searches `resume_chunks` with Supabase pgvector. If Supabase is not configured or no stored matches exist, it falls back to local in-process semantic matching over the parsed resume chunks.
