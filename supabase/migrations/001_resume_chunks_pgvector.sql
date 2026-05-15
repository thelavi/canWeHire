create extension if not exists vector;

create table if not exists public.resume_chunks (
  id text primary key,
  title text not null,
  content text not null,
  source text not null,
  tags text[] not null default '{}',
  embedding vector(384) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists resume_chunks_embedding_idx
  on public.resume_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

create or replace function public.match_resume_chunks(
  query_embedding vector(384),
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
  select
    resume_chunks.id,
    resume_chunks.title,
    resume_chunks.content,
    resume_chunks.source,
    resume_chunks.tags,
    1 - (resume_chunks.embedding <=> query_embedding) as similarity
  from public.resume_chunks
  order by resume_chunks.embedding <=> query_embedding
  limit match_count;
$$;

