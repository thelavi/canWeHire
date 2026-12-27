-- Keep existing vectors during rollout, but never compare different model spaces.
alter table public.resume_chunks
  add column if not exists embedding_model text;

-- The Next.js server uses the service role. No browser role should be able to
-- directly read, mutate or search the underlying resume table.
alter table public.resume_chunks enable row level security;
revoke all on table public.resume_chunks from public, anon, authenticated;
grant select, insert, update, delete on table public.resume_chunks to service_role;
revoke execute on function public.match_resume_chunks(vector, integer)
  from public, anon, authenticated;
grant execute on function public.match_resume_chunks(vector, integer) to service_role;

-- An exact similarity search is appropriate for this small resume corpus.
-- Return no results until every stored chunk uses the new model; the app can
-- then use its public default resume instead of searching a partial index.
create or replace function public.match_resume_chunks_v2(
  query_embedding vector(384),
  query_model text,
  match_count int default 6
)
returns table (
  id text,
  title text,
  content text,
  source text,
  tags text[],
  similarity float
)
language sql stable
as $$
  with compatible as materialized (
    select r.id, r.title, r.content, r.source, r.tags, r.embedding
    from public.resume_chunks r
    where r.embedding_model = query_model
      and not exists (
        select 1 from public.resume_chunks stale
        where stale.embedding_model is distinct from query_model
      )
  )
  select c.id, c.title, c.content, c.source, c.tags,
         1 - (c.embedding <=> query_embedding) as similarity
  from compatible c
  order by c.embedding <=> query_embedding
  limit greatest(1, least(match_count, 32));
$$;

revoke execute on function public.match_resume_chunks_v2(vector, text, integer)
  from public, anon, authenticated;
grant execute on function public.match_resume_chunks_v2(vector, text, integer)
  to service_role;
