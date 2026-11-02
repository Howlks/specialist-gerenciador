-- Área do aluno do Specialist Agent: matrículas, aulas e os PDFs dos cursos.
-- Rode tudo de uma vez no SQL Editor do Supabase. Pode rodar de novo depois: nada é apagado.
-- Passo a passo em docs/CURSOS.md.
--
-- Quem é aluno: a pessoa que entrou pelo link enviado ao e-mail. O e-mail vem do token dela
-- (auth.jwt() ->> 'email') e precisa estar em public.matriculas para o curso.
-- IMPORTANTE: deixe "Confirm email" ligado (Authentication > Sign In / Providers > Email).
-- Desligado, qualquer pessoa poderia criar uma conta com o e-mail de outra e ver as aulas dela.

-- 1. Matrículas: quem pode ver qual curso. Você preenche pelo painel, por CSV ou pela automação da compra.
create table if not exists public.matriculas (
  email text not null,
  curso text not null,
  criado_em timestamptz not null default now(),
  primary key (email, curso)
);
comment on table public.matriculas is 'Quem está matriculado em qual curso. Use o mesmo e-mail que a pessoa usa para entrar. Maiúsculas não importam.';

-- 2. Aulas: o vídeo (id do YouTube) e o PDF (caminho dentro do bucket) de cada aula.
-- modulo e ordem começam em 1 e seguem a ordem do data/cursos.json.
create table if not exists public.aulas (
  curso text not null,
  modulo int not null check (modulo > 0),
  ordem int not null check (ordem > 0),
  titulo text,
  video text,
  pdf text,
  primary key (curso, modulo, ordem)
);
comment on table public.aulas is 'Uma linha por aula liberada. video: id ou link do YouTube (não listado). pdf: caminho no bucket cursos, começando pelo id do curso.';

-- As regras comparam o e-mail sem diferenciar maiúsculas; este índice deixa a busca rápida.
create index if not exists matriculas_email_curso_idx on public.matriculas (lower(email), curso);

-- 3. Segurança das tabelas: ninguém escreve pela API do site. Quem entrou só lê o que é dele.
alter table public.matriculas enable row level security;
alter table public.aulas enable row level security;

revoke all on table public.matriculas, public.aulas from anon, authenticated;
grant select on table public.matriculas, public.aulas to authenticated;
-- A chave secreta (service_role) fica só no servidor, por exemplo na automação da compra.
grant select, insert, update, delete on table public.matriculas, public.aulas to service_role;

drop policy if exists "aluno vê as próprias matrículas" on public.matriculas;
create policy "aluno vê as próprias matrículas"
on public.matriculas for select
to authenticated
using ( lower(email) = lower((select auth.jwt() ->> 'email')) );

drop policy if exists "aluno vê as aulas dos cursos em que está matriculado" on public.aulas;
create policy "aluno vê as aulas dos cursos em que está matriculado"
on public.aulas for select
to authenticated
using (
  curso in (
    select m.curso
    from public.matriculas m
    where lower(m.email) = lower((select auth.jwt() ->> 'email'))
  )
);

-- 4. Os PDFs: um bucket privado chamado "cursos", com uma pasta por curso.
-- Exemplo de caminho: zero-ao-deploy/modulo-1/aula-1.pdf (a primeira pasta é o id do curso).
-- Se trocar o nome do bucket aqui, troque também "bucket" em data/config.json.
insert into storage.buckets (id, name, public)
values ('cursos', 'cursos', false)
on conflict (id) do update set public = false;

-- Aluno matriculado pode ler (e gerar o link temporário de) os arquivos da pasta do curso dele.
-- Ninguém envia nem apaga pela API: você sobe os arquivos pelo painel.
drop policy if exists "aluno lê os PDFs dos cursos em que está matriculado" on storage.objects;
create policy "aluno lê os PDFs dos cursos em que está matriculado"
on storage.objects for select
to authenticated
using (
  bucket_id = 'cursos'
  and (storage.foldername(name))[1] in (
    select m.curso
    from public.matriculas m
    where lower(m.email) = lower((select auth.jwt() ->> 'email'))
  )
);

-- Exemplos (tire os dois traços do começo da linha para usar):
-- insert into public.matriculas (email, curso) values ('aluna@exemplo.com', 'zero-ao-deploy');
-- insert into public.aulas (curso, modulo, ordem, titulo, video, pdf)
-- values ('zero-ao-deploy', 1, 1, 'Arquivos, pastas e programas', 'ID_DO_VIDEO', 'zero-ao-deploy/modulo-1/aula-1.pdf');
