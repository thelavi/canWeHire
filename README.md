# CanWeHire

Recruiter dashboard for comparing a job description with a resume, using
semantic embeddings, skill overlap, ranked evidence, and optional recruiter
chat. The score is a heuristic for human review, not a hiring decision.

The recruiter workspace supports separate Frontend and Full Stack resume
uploads. Each upload adds only new resume evidence, and matching automatically
searches the indexed resume knowledge base for the most relevant sections.
The interface uses a warm beige-and-brown editorial theme with subtle motion,
accessible reduced-motion support, and recruiter-friendly evidence cards.

## Local development

```bash
npm ci
npm run dev
npm test
npm run build
```

Open http://localhost:3000.

The production build is verified with `npm run build`. Use `npm run lint` for
static checks and `npm test` for the automated test suite.

Matching works in clearly labelled keyword-only mode without any cloud
credentials. To enable genuine semantic matching, configure your own Supabase
project as described below.

## Semantic matching (no paid inference provider)

CanWeHire now runs the open-source **gte-small** model via the built-in
Supabase Edge Functions AI runtime. Embeddings are normalized, 384-dimensional
vectors; long inputs are split into segments and combined into one normalized
embedding. The default resume reuses indexed pgvector embeddings, and the
application batches inference for customized resumes. Only public demo resume
vectors may be cached in memory by the matching route; custom resume and JD
vectors are not cached.

Supabase's Free plan includes an Edge Functions invocation quota; see the
[current pricing](https://supabase.com/docs/guides/functions/pricing).
This app does not use the paid Hugging Face Inference API or an OpenAI API key.

### Existing deployment: migration and rollout

1. In **the CanWeHire Supabase project** (not peerTalk), verify that the
   existing `resume_chunks` table and migrations 001–004 are present. Back up
   the database before applying a migration.
2. Apply only
   [005_gte_small_embeddings.sql](supabase/migrations/005_gte_small_embeddings.sql)
   in the Supabase SQL Editor if previous migrations were applied manually.
   If migrations are tracked by the CLI, use the normal migration workflow
   instead. Do **not** rerun the initial migration on an existing database.
   The migration adds a nullable model identifier, protects the resume table
   and RPCs, and prevents searching a mixed-model index. It does not delete
   any existing data.
3. Deploy the new Edge Function from this checkout. Install the
   [Supabase CLI](https://supabase.com/docs/guides/cli) if needed:

   ```bash
   supabase login
   supabase link --project-ref YOUR_CANWEHIRE_PROJECT_REF
   supabase functions deploy embed --no-verify-jwt
   ```

   Generate a high-entropy, dedicated secret locally (do not commit it):

   ```bash
   openssl rand -hex 32
   ```

   In Supabase **Edge Functions → Secrets**, add the generated value as
   `EMBEDDING_FUNCTION_SECRET`. Set the **same value** in Vercel below;
   keep it private. The function checks the dedicated secret before any
   inference, because the application uses NextAuth rather than an Auth
   JWT. Never expose this secret or the service-role key in a browser.
4. In Vercel → CanWeHire → Settings → Environment Variables, ensure these
   server-side variables are configured for Production (and Preview, if
   testing a preview deployment):

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | Existing CanWeHire Supabase project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Existing server-side Supabase service-role key |
   | `EMBEDDING_FUNCTION_SECRET` | Same secret set on the Supabase Edge Function |

   Keep your existing NextAuth, configuration encryption, Gmail and Groq
   settings. Do not prefix server-side values with `NEXT_PUBLIC_`. The old
   `HUGGINGFACE_API_KEY` / admin `huggingface_api_key` setting is no longer used.
5. Merge and deploy the updated application. Sign in to `/admin` and click
   **Reindex resume** to generate new vectors. Existing resume chunks and
   edits are preserved; if the table is empty, the demo resume is seeded.
   Reindexing checks each row revision before writing vectors. A conflicting
   edit or interrupted write can leave a partial index. Retry after resolving
   the conflict. Search ignores mixed-model indexes.
6. Verify that the public matcher shows `supabase/gte-small-chunked-v1
   embeddings + Supabase pgvector` for the saved profile.
   Upload/edit a custom resume and verify that the direct semantic matching
   path uses the provided content. In the Supabase SQL Editor, you can verify
   the model tags with a read-only query:

   ```sql
   select embedding_model, count(*)
   from public.resume_chunks
   group by embedding_model;
   ```

   All rows should have `supabase/gte-small-chunked-v1`. MiniLM and GTE
   embeddings cannot be compared even though both have 384 dimensions.

For a new Supabase project, apply migrations 001–005 in order, then follow
steps 3–6. For local semantic matching, put the same three server-side
environment variables in an untracked `.env.local` file. You may use a
separate development Supabase project to avoid operating on production data.

## Failure behaviour

- The dashboard, default matching and recruiter chat use the stored resume.
  Only publish content suitable for recruiters. Chat sends selected profile
  text to Groq. The dashboard receives a skill summary and section count.
- A stale vector index triggers direct matching against stored sections.
  When the configured profile cannot be read, default matching and chat
  return 503. Custom resumes work independently of the saved profile.
  Without a configured database the app uses the demo profile.
- Resume imports skip repeated bullets and common wording variants. Different
  metrics and new details are preserved. Review other paraphrases manually.
- Missing credentials, unavailable inference, timeouts or exhausted quota
  trigger a labelled keyword-only estimate with low confidence.
- Admin indexing/upload requires an authenticated admin. A failed inference
  does not delete the existing resume knowledge base.
- Groq recruiter chat and Gmail/email classification are separate features;
  continue using the existing Groq API key, subject to its account limits.
  The current chat/classification model is `openai/gpt-oss-120b` on Groq.
  No key is required for keyword-only matching. Chat sends its context to
  the configured LLM provider; don't submit private resumes without permission.

## Application tracker

The tracker supports manual application, referral, and status management. Gmail
sync code remains available for future work, but Gmail connection controls are
not shown in the current tracker UI. This keeps the recruiter-facing product
focused on reliable manual tracking rather than exposing an incomplete OAuth
integration. The separate demo tracker is not linked from the homepage.

## Product behaviour

- Match scores explain the semantic evidence, matched skills, and missing skill
  signals instead of presenting the score as a hiring decision.
- Ranked evidence cards identify the saved resume and display the supporting
  resume text used for the match.
- AI chat answers are constrained to short recruiter-friendly responses and
  renders bullets and emphasis cleanly in the interface.
- API keys, service-role credentials, and embedding secrets must remain
  server-side and should never be committed or exposed in screenshots.

See [Supabase built-in embedding documentation](https://supabase.com/docs/guides/ai/quickstarts/generate-text-embeddings).
