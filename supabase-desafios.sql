-- Ironmind: DESAFIOS EM GRUPO COM FICHAS
-- Cole tudo isto em Supabase > SQL Editor > New query e clique em Run (uma vez só).
-- Pode rodar de novo sem problema: nada é apagado.
--
-- Segurança: o celular NÃO consegue criar, mudar nem apagar fichas.
-- Quem decide se um treino vale e quantas fichas cada um ganha é o servidor,
-- usando o relógio do próprio servidor.

create extension if not exists pgcrypto with schema extensions;

-- Configuração (o administrador muda pelo Table Editor do Supabase)
create table if not exists public.fichas_config (
  id int primary key default 1 check (id = 1),
  centavos_por_ficha numeric not null default 5,     -- 100 fichas = R$ 5,00
  limite_mes_centavos int not null default 3000,     -- no máximo R$ 30,00 de desconto por pessoa por mês
  min_minutos int not null default 20,
  min_series int not null default 8,
  min_intervalo_seg int not null default 40,
  seqferro_meta int not null default 3,             -- Sequência de ferro: treinos válidos por semana para a semana contar
  exigir_qr boolean not null default true          -- só vale treino com QR Code da academia lido
);
insert into public.fichas_config(id) values (1) on conflict do nothing;
alter table public.fichas_config add column if not exists exigir_qr boolean not null default true;
alter table public.fichas_config add column if not exists seqferro_meta int not null default 3;

-- Quem é administrador (pode ver saldos e dar baixa nas trocas)
create table if not exists public.admins (user_id uuid primary key references auth.users(id) on delete cascade);

-- Lista de desafios prontos
create table if not exists public.desafios_catalogo (
  tipo text primary key, titulo text not null, descr text not null,
  fichas int not null, periodo text not null,      -- semana | mes | sequencia | disputa (quem fizer mais no mês vence)
  metrica text not null, meta int not null, ordem int not null default 0
);
insert into public.desafios_catalogo values
 ('semana3','Semana completa','3 treinos válidos na semana',30,'semana','treinos',3,1),
 ('semana5','Semana de ferro','5 treinos válidos na semana',60,'semana','treinos',5,2),
 ('corpo6','Corpo inteiro','Treinar 6 grupos musculares na semana',25,'semana','grupos',6,3),
 ('cedo2','Madrugador','2 treinos começados antes das 8h na semana',20,'semana','cedo',2,4),
 ('noite2','Coruja','2 treinos começados depois das 20h na semana',20,'semana','noite',2,5),
 ('mes12','Mês firme','12 treinos válidos no mês',100,'mes','treinos',12,6),
 ('mes16','Mês perfeito','16 treinos válidos no mês',150,'mes','treinos',16,7),
 ('seq4','Sequência de 4 semanas','4 semanas seguidas com 3 ou mais treinos',100,'sequencia','seq',4,8),
 ('seq8','Sequência de 8 semanas','8 semanas seguidas com 3 ou mais treinos',250,'sequencia','seq',8,9),
 ('seqferro','Sequência de ferro','Disputa do mês: vence quem fizer mais semanas seguidas com 3 ou mais treinos (mínimo 2 semanas; empate, todos ganham)',150,'disputa','seqferro',2,10)
on conflict (tipo) do update set titulo=excluded.titulo, descr=excluded.descr, fichas=excluded.fichas,
  periodo=excluded.periodo, metrica=excluded.metrica, meta=excluded.meta, ordem=excluded.ordem;

-- Início de treino marcado pelo relógio do servidor
create table if not exists public.treino_inicios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  inicio timestamptz not null default now(),
  usado boolean not null default false
);

-- Treinos conferidos pelo servidor
create table if not exists public.treinos_conferidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  inicio timestamptz not null, fim timestamptz not null,
  dia date not null, minutos int not null, series int not null,
  grupos text[] not null default '{}',
  valido boolean not null, motivos text[] not null default '{}'
);
create index if not exists treinos_conferidos_user_dia on public.treinos_conferidos(user_id, dia);

-- Extrato de fichas (ganhos positivos, trocas negativas). Chave única impede ganhar duas vezes.
create table if not exists public.fichas_extrato (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  chave text not null, titulo text not null, fichas int not null,
  criado timestamptz not null default now(),
  por uuid,
  unique (user_id, chave)
);

-- Grupos
create table if not exists public.grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null, codigo text not null unique,
  dono uuid not null references auth.users(id) on delete cascade,
  criado timestamptz not null default now()
);
create table if not exists public.grupo_membros (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entrou timestamptz not null default now(),
  primary key (grupo_id, user_id)
);
create table if not exists public.grupo_desafios (
  grupo_id uuid not null references public.grupos(id) on delete cascade,
  tipo text not null references public.desafios_catalogo(tipo),
  primary key (grupo_id, tipo)
);

-- Academias (locais com QR Code)
create table if not exists public.locais (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  segredo bytea not null default extensions.gen_random_bytes(32),
  chave_tela text not null default encode(extensions.gen_random_bytes(12), 'hex'),
  criado timestamptz not null default now()
);
create table if not exists public.checkins (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  local_id uuid not null references public.locais(id) on delete cascade,
  quando timestamptz not null default now()
);
create index if not exists checkins_user on public.checkins(user_id, quando);

-- Ninguém escreve direto nessas tabelas: só pelas funções abaixo.
alter table public.fichas_config enable row level security;
alter table public.admins enable row level security;
alter table public.desafios_catalogo enable row level security;
alter table public.treino_inicios enable row level security;
alter table public.treinos_conferidos enable row level security;
alter table public.fichas_extrato enable row level security;
alter table public.grupos enable row level security;
alter table public.grupo_membros enable row level security;
alter table public.grupo_desafios enable row level security;
alter table public.locais enable row level security;
alter table public.checkins enable row level security;

drop policy if exists r on public.fichas_config;      create policy r on public.fichas_config for select to authenticated using (true);
drop policy if exists r on public.desafios_catalogo;  create policy r on public.desafios_catalogo for select to authenticated using (true);
drop policy if exists r on public.treinos_conferidos; create policy r on public.treinos_conferidos for select to authenticated using (user_id = auth.uid());
drop policy if exists r on public.fichas_extrato;     create policy r on public.fichas_extrato for select to authenticated using (user_id = auth.uid());

create or replace function public.fx_eh_membro(g uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists(select 1 from grupo_membros where grupo_id = g and user_id = auth.uid()) $$;
drop policy if exists r on public.grupos;         create policy r on public.grupos for select to authenticated using (public.fx_eh_membro(id));
drop policy if exists r on public.grupo_membros;  create policy r on public.grupo_membros for select to authenticated using (public.fx_eh_membro(grupo_id));
drop policy if exists r on public.grupo_desafios; create policy r on public.grupo_desafios for select to authenticated using (public.fx_eh_membro(grupo_id));

-- ---------- funções internas ----------
create or replace function public.fx_tz(t timestamptz) returns timestamp
language sql immutable as $$ select t at time zone 'America/Sao_Paulo' $$;

-- Valor de uma métrica para uma pessoa num período [d0, d1)
create or replace function public.fx_metrica(u uuid, m text, d0 date, d1 date) returns int
language sql stable security definer set search_path = public, extensions as $$
  select case m
    when 'treinos' then (select count(*) from treinos_conferidos where user_id=u and valido and dia>=d0 and dia<d1)
    when 'grupos'  then (select count(distinct g) from treinos_conferidos, unnest(grupos) g where user_id=u and valido and dia>=d0 and dia<d1)
    when 'cedo'    then (select count(*) from treinos_conferidos where user_id=u and valido and dia>=d0 and dia<d1 and extract(hour from fx_tz(inicio)) < 8)
    when 'noite'   then (select count(*) from treinos_conferidos where user_id=u and valido and dia>=d0 and dia<d1 and extract(hour from fx_tz(inicio)) >= 20)
    else 0 end::int $$;

-- Semanas seguidas (terminando na semana de "ate") com 3+ treinos válidos; devolve (semanas, 1ª semana)
create or replace function public.fx_sequencia(u uuid, ate date, out semanas int, out desde date)
language plpgsql stable security definer set search_path = public, extensions as $$
declare w date := date_trunc('week', ate)::date;
begin
  semanas := 0; desde := w;
  loop
    exit when fx_metrica(u, 'treinos', w, w + 7) < 3 or semanas >= 60;
    semanas := semanas + 1; desde := w; w := w - 7;
  end loop;
end $$;

-- Sequência de ferro: maior sequência de semanas seguidas batendo a meta semanal dentro do mês de "mes".
-- Contam as semanas (segunda a domingo) que começam naquele mês; semana que ainda não começou não entra.
create or replace function public.fx_seq_mes(u uuid, mes date) returns int
language plpgsql stable security definer set search_path = public, extensions as $$
declare m0 date := date_trunc('month', mes)::date; m1 date := (date_trunc('month', mes) + interval '1 month')::date;
  w date; atual int := 0; melhor int := 0; meta int := coalesce((select seqferro_meta from fichas_config where id = 1), 3);
  hoje date := fx_tz(now())::date;
begin
  w := m0 + ((8 - extract(isodow from m0)::int) % 7);   -- 1ª segunda-feira do mês
  while w < m1 and w <= hoje loop
    if fx_metrica(u, 'treinos', w, w + 7) >= meta then atual := atual + 1; melhor := greatest(melhor, atual);
    else atual := 0; end if;
    w := w + 7;
  end loop;
  return melhor;
end $$;

-- Fecha as disputas de meses que já acabaram nos grupos da pessoa: quem teve o maior valor ganha (empate, todos ganham).
-- Só conta quem já estava no grupo antes do mês acabar. Dá fichas 1 vez por mês (chave tipo:mês), mesmo em vários grupos.
create or replace function public.fx_fechar_disputas(u uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c record; g record; k int; m0 date; m1 date; fim date; melhor int; ganhos jsonb := '[]'; n int; i int; us uuid[]; vs int[];
  hoje date := fx_tz(now())::date;
begin
  for c in select * from desafios_catalogo where periodo = 'disputa' loop
    for k in 1..2 loop
      m0 := (date_trunc('month', hoje) - make_interval(months => k))::date;
      m1 := (m0 + interval '1 month')::date;
      fim := m0 + ((8 - extract(isodow from m0)::int) % 7);        -- 1ª segunda do mês
      while fim + 7 < m1 loop fim := fim + 7; end loop;             -- última segunda do mês
      continue when hoje < fim + 7;                                -- a última semana ainda não acabou
      for g in
        select gd.grupo_id from grupo_desafios gd
          join grupo_membros gm on gm.grupo_id = gd.grupo_id and gm.user_id = u
         where gd.tipo = c.tipo
      loop
        select array_agg(m.user_id), array_agg(case c.metrica when 'seqferro' then fx_seq_mes(m.user_id, m0) else 0 end)
          into us, vs
          from grupo_membros m where m.grupo_id = g.grupo_id and fx_tz(m.entrou)::date < m1;
        continue when coalesce(array_length(us, 1), 0) < 2;
        select max(v) into melhor from unnest(vs) v;
        continue when melhor < c.meta;
        for i in 1..array_length(us, 1) loop
          continue when vs[i] <> melhor;
          insert into fichas_extrato(user_id, chave, titulo, fichas)
            values (us[i], c.tipo || ':' || to_char(m0, 'YYYY-MM'), c.titulo || ' (venceu ' || to_char(m0, 'MM/YYYY') || ')', c.fichas)
            on conflict do nothing;
          get diagnostics n = row_count;
          if n > 0 and us[i] = u then ganhos := ganhos || jsonb_build_object('titulo', c.titulo, 'fichas', c.fichas); end if;
        end loop;
      end loop;
    end loop;
  end loop;
  return ganhos;
end $$;

-- Confere todos os desafios ativos nos grupos da pessoa e dá as fichas que faltarem
create or replace function public.fx_avaliar(u uuid, d date) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare c record; v int; per text; d0 date; d1 date; s record; ganhos jsonb := '[]'; n int;
begin
  for c in
    select distinct k.* from desafios_catalogo k
      join grupo_desafios gd on gd.tipo = k.tipo
      join grupo_membros gm on gm.grupo_id = gd.grupo_id and gm.user_id = u
     where (select count(*) from grupo_membros x where x.grupo_id = gd.grupo_id) >= 2
       and k.periodo <> 'disputa'   -- disputas são fechadas no fim do mês (fx_fechar_disputas)
  loop
    if c.periodo = 'semana' then
      d0 := date_trunc('week', d)::date; d1 := d0 + 7; per := to_char(d0, 'IYYY-"S"IW');
      v := fx_metrica(u, c.metrica, d0, d1);
    elsif c.periodo = 'mes' then
      d0 := date_trunc('month', d)::date; d1 := (d0 + interval '1 month')::date; per := to_char(d0, 'YYYY-MM');
      v := fx_metrica(u, c.metrica, d0, d1);
    else
      s := fx_sequencia(u, d); v := s.semanas; per := to_char(s.desde, 'IYYY-"S"IW');
    end if;
    if v >= c.meta then
      insert into fichas_extrato(user_id, chave, titulo, fichas)
        values (u, c.tipo || ':' || per, c.titulo, c.fichas) on conflict do nothing;
      get diagnostics n = row_count;
      if n > 0 then ganhos := ganhos || jsonb_build_object('titulo', c.titulo, 'fichas', c.fichas); end if;
    end if;
  end loop;
  return ganhos || fx_fechar_disputas(u);
end $$;

-- ---------- funções chamadas pelo app ----------

-- 1) Ao começar o treino (precisa de internet nesse momento)
create or replace function public.fichas_iniciar() returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  delete from treino_inicios where user_id = auth.uid() and inicio < now() - interval '2 days';
  insert into treino_inicios(user_id) values (auth.uid()) returning id into t;
  return t;
end $$;

-- 2) Ao terminar: o app manda o código do início, os horários (ms) em que cada série foi marcada, os músculos
--    e o relógio do celular naquele momento (para corrigir celular adiantado/atrasado)
drop function if exists public.fichas_registrar(uuid, bigint[], text[]);
create or replace function public.fichas_registrar(p_inicio uuid, p_series bigint[], p_grupos text[], p_agora bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); t record; cfg record; ts timestamptz[]; fim timestamptz; mins int; n int;
  gaps int := 0; curtos int := 0; media numeric := 0; mot text[] := '{}'; ok boolean; v_dia date; ganhos jsonb := '[]'; i int;
begin
  if u is null then raise exception 'login'; end if;
  select * into cfg from fichas_config where id = 1;
  select * into t from treino_inicios where id = p_inicio and user_id = u and not usado for update;
  if t is null then
    return jsonb_build_object('valido', false, 'motivos', jsonb_build_array('O treino não foi iniciado com internet, então não vale fichas.'), 'ganhos', '[]'::jsonb);
  end if;
  update treino_inicios set usado = true where id = t.id;

  -- só vale série marcada entre o início (servidor) e agora (servidor)
  select coalesce(array_agg(x order by x), '{}') into ts
    from (select to_timestamp(ms / 1000.0) + (now() - to_timestamp(coalesce(p_agora, (extract(epoch from now()) * 1000)::bigint) / 1000.0)) x
            from unnest(coalesce(p_series, '{}')) ms) q
   where x >= t.inicio and x <= now();
  n := coalesce(array_length(ts, 1), 0);
  fim := case when n > 0 then ts[n] else now() end;
  mins := least(300, floor(extract(epoch from (fim - t.inicio)) / 60))::int;
  if n >= 2 then
    for i in 2..n loop
      gaps := gaps + 1;
      if extract(epoch from ts[i] - ts[i-1]) < 15 then curtos := curtos + 1; end if;
    end loop;
    media := extract(epoch from ts[n] - ts[1]) / (n - 1);
  end if;
  v_dia := fx_tz(t.inicio)::date;

  if mins < cfg.min_minutos then mot := array_append(mot, format('Durou %s min (mínimo %s).', mins, cfg.min_minutos)); end if;
  if n < cfg.min_series then mot := array_append(mot, format('%s séries marcadas (mínimo %s).', n, cfg.min_series)); end if;
  if n >= 2 and (media < cfg.min_intervalo_seg or curtos > gaps / 4) then mot := array_append(mot, 'Séries marcadas rápido demais, uma atrás da outra.'); end if;
  if exists(select 1 from treinos_conferidos where user_id = u and treinos_conferidos.dia = v_dia and valido) then
    mot := array_append(mot, 'Você já tem um treino válido hoje (vale 1 por dia).');
  end if;
  if cfg.exigir_qr and not exists(select 1 from checkins where user_id = u and quando between t.inicio - interval '90 minutes' and fim) then
    mot := array_append(mot, 'Faltou ler o QR Code da academia (na recepção).');
  end if;
  ok := coalesce(array_length(mot, 1), 0) = 0;

  insert into treinos_conferidos(user_id, inicio, fim, dia, minutos, series, grupos, valido, motivos)
  values (u, t.inicio, fim, v_dia, mins, n,
          (select coalesce(array_agg(distinct left(g, 40)), '{}') from unnest(coalesce(p_grupos, '{}')) g where g <> ''),
          ok, mot);
  if ok then ganhos := fx_avaliar(u, v_dia); end if;
  return jsonb_build_object('valido', ok, 'motivos', to_jsonb(mot), 'minutos', mins, 'series', n,
                            'intervalo', round(media), 'ganhos', ganhos);
end $$;

-- QR Code: muda a cada 30 segundos
create or replace function public.fx_qr(seg bytea, janela bigint) returns text
language sql immutable set search_path = public, extensions as $$ select upper(substr(encode(extensions.hmac(convert_to(janela::text, 'UTF8'), seg, 'sha256'), 'hex'), 1, 10)) $$;

-- Tela da recepção (não precisa de login, mas precisa da chave secreta da tela)
create or replace function public.qr_tela(p_local uuid, p_chave text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare l record; j bigint := floor(extract(epoch from now()) / 30);
begin
  select * into l from locais where id = p_local and chave_tela = p_chave;
  if l is null then raise exception 'Tela não autorizada.'; end if;
  return jsonb_build_object('nome', l.nome, 'codigo', fx_qr(l.segredo, j),
                            'expira_ms', ((j + 1) * 30 - extract(epoch from now())) * 1000);
end $$;

-- Aluno lê o QR Code (vale o código atual e os 2 anteriores = até 90 segundos)
create or replace function public.fichas_checkin(p_local uuid, p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare l record; j bigint := floor(extract(epoch from now()) / 30);
begin
  if auth.uid() is null then raise exception 'login'; end if;
  select * into l from locais where id = p_local;
  if l is null or upper(trim(p_codigo)) not in (fx_qr(l.segredo, j), fx_qr(l.segredo, j - 1), fx_qr(l.segredo, j - 2)) then
    raise exception 'QR Code vencido ou inválido. Leia de novo o que está na tela agora.';
  end if;
  if not exists(select 1 from checkins where user_id = auth.uid() and quando > now() - interval '30 minutes') then
    insert into checkins(user_id, local_id) values (auth.uid(), l.id);
  end if;
  return jsonb_build_object('local', l.nome);
end $$;

-- 3) Grupos
create or replace function public.grupo_criar(p_nome text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare g uuid; c text;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  if (select count(*) from grupos where dono = auth.uid()) >= 10 then raise exception 'Limite de 10 grupos.'; end if;
  loop
    c := upper(substr(translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/=0O1IL', 'XYZABCDE'), 1, 6));
    exit when not exists(select 1 from grupos where codigo = c);
  end loop;
  insert into grupos(nome, codigo, dono) values (left(coalesce(nullif(trim(p_nome), ''), 'Meu grupo'), 40), c, auth.uid()) returning id into g;
  insert into grupo_membros(grupo_id, user_id) values (g, auth.uid());
  insert into grupo_desafios(grupo_id, tipo) values (g, 'semana3'), (g, 'mes12');
  return jsonb_build_object('id', g, 'codigo', c);
end $$;

create or replace function public.grupo_entrar(p_codigo text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare g uuid;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  select id into g from grupos where codigo = upper(trim(p_codigo));
  if g is null then raise exception 'Código não encontrado.'; end if;
  if (select count(*) from grupo_membros where grupo_id = g) >= 50 then raise exception 'Grupo cheio (50 pessoas).'; end if;
  insert into grupo_membros(grupo_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

create or replace function public.grupo_sair(p_grupo uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from grupo_membros where grupo_id = p_grupo and user_id = auth.uid();
  -- se o dono saiu, passa o grupo para quem entrou primeiro; se ficou vazio, apaga
  if not exists(select 1 from grupo_membros where grupo_id = p_grupo) then delete from grupos where id = p_grupo;
  elsif (select dono from grupos where id = p_grupo) = auth.uid() then
    update grupos set dono = (select user_id from grupo_membros where grupo_id = p_grupo order by entrou limit 1) where id = p_grupo;
  end if;
end $$;

-- Só o dono do grupo escolhe os desafios
create or replace function public.grupo_desafio(p_grupo uuid, p_tipo text, p_ligar boolean) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if (select dono from grupos where id = p_grupo) is distinct from auth.uid() then raise exception 'Só quem criou o grupo escolhe os desafios.'; end if;
  if p_ligar then insert into grupo_desafios values (p_grupo, p_tipo) on conflict do nothing;
  else delete from grupo_desafios where grupo_id = p_grupo and tipo = p_tipo; end if;
end $$;

-- 4) Tudo que a tela Desafios precisa, numa chamada só
create or replace function public.fichas_painel() returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare u uuid := auth.uid(); hoje date := fx_tz(now())::date; w0 date := date_trunc('week', hoje)::date;
  m0 date := date_trunc('month', hoje)::date; m1 date := (date_trunc('month', hoje) + interval '1 month')::date;
begin
  if u is null then raise exception 'login'; end if;
  perform fx_fechar_disputas(u);   -- dá as fichas de quem venceu a disputa do mês passado
  return jsonb_build_object(
    'saldo', (select coalesce(sum(fichas), 0) from fichas_extrato where user_id = u),
    'semana_ganho', (select coalesce(sum(fichas), 0) from fichas_extrato where user_id = u and fichas > 0 and criado >= w0),
    'admin', exists(select 1 from admins where user_id = u),
    'config', (select to_jsonb(c) from fichas_config c where id = 1),
    'catalogo', (select jsonb_agg(to_jsonb(k) order by ordem) from desafios_catalogo k),
    'extrato', (select coalesce(jsonb_agg(jsonb_build_object('titulo', titulo, 'fichas', fichas, 'criado', criado) order by criado desc), '[]')
                  from (select * from fichas_extrato where user_id = u order by criado desc limit 40) e),
    'ultimos', (select coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'minutos', minutos, 'series', series, 'valido', valido, 'motivos', motivos) order by inicio desc), '[]')
                  from (select * from treinos_conferidos where user_id = u order by inicio desc limit 5) t),
    'grupos', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', g.id, 'nome', g.nome, 'codigo', g.codigo, 'dono', g.dono = u,
        'desafios', (select coalesce(jsonb_agg(tipo), '[]') from grupo_desafios where grupo_id = g.id),
        'membros', (select jsonb_agg(jsonb_build_object(
            'eu', m.user_id = u,
            'nome', coalesce((select name from profiles p where p.id = m.user_id), 'Atleta'),
            'treinos', fx_metrica(m.user_id, 'treinos', w0, w0 + 7),
            'grupos', fx_metrica(m.user_id, 'grupos', w0, w0 + 7),
            'cedo', fx_metrica(m.user_id, 'cedo', w0, w0 + 7),
            'noite', fx_metrica(m.user_id, 'noite', w0, w0 + 7),
            'mes', fx_metrica(m.user_id, 'treinos', m0, m1),
            'seq', (fx_sequencia(m.user_id, hoje)).semanas,
            'seqferro', fx_seq_mes(m.user_id, hoje)
          ) order by m.entrou) from grupo_membros m where m.grupo_id = g.id)
      ) order by g.criado), '[]')
      from grupos g join grupo_membros gm on gm.grupo_id = g.id and gm.user_id = u)
  );
end $$;

-- 5) Administrador: saldos e baixa das trocas
create or replace function public.admin_saldos() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare m0 timestamptz := date_trunc('month', fx_tz(now())) at time zone 'America/Sao_Paulo';
begin
  if not exists(select 1 from admins where user_id = auth.uid()) then raise exception 'Somente administrador.'; end if;
  return (select coalesce(jsonb_agg(x order by x->>'nome'), '[]') from (
    select jsonb_build_object('id', e.user_id,
      'nome', coalesce((select name from profiles p where p.id = e.user_id), 'Atleta'),
      'email', (select email from auth.users a where a.id = e.user_id),
      'saldo', sum(e.fichas),
      'trocado_mes', -coalesce(sum(e.fichas) filter (where e.fichas < 0 and e.criado >= m0), 0)) x
    from fichas_extrato e group by e.user_id) q);
end $$;

create or replace function public.admin_trocar(p_user uuid, p_fichas int, p_nota text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare cfg record; saldo int; mes int; m0 timestamptz := date_trunc('month', fx_tz(now())) at time zone 'America/Sao_Paulo';
begin
  if not exists(select 1 from admins where user_id = auth.uid()) then raise exception 'Somente administrador.'; end if;
  if p_fichas is null or p_fichas <= 0 then raise exception 'Quantidade inválida.'; end if;
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select * into cfg from fichas_config where id = 1;
  select coalesce(sum(fichas), 0) into saldo from fichas_extrato where user_id = p_user;
  if p_fichas > saldo then raise exception 'Saldo insuficiente (% fichas).', saldo; end if;
  select -coalesce(sum(fichas), 0) into mes from fichas_extrato where user_id = p_user and fichas < 0 and criado >= m0;
  if (mes + p_fichas) * cfg.centavos_por_ficha > cfg.limite_mes_centavos then
    raise exception 'Passa do limite do mês (R$ %).', to_char(cfg.limite_mes_centavos / 100.0, 'FM990D00');
  end if;
  insert into fichas_extrato(user_id, chave, titulo, fichas, por)
    values (p_user, 'troca:' || gen_random_uuid(), 'Troca por desconto' || coalesce(': ' || left(nullif(trim(p_nota), ''), 60), ''), -p_fichas, auth.uid());
  return jsonb_build_object('saldo', saldo - p_fichas, 'reais', round(p_fichas * cfg.centavos_por_ficha / 100.0, 2));
end $$;

create or replace function public.admin_local_criar(p_nome text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare l record;
begin
  if not exists(select 1 from admins where user_id = auth.uid()) then raise exception 'Somente administrador.'; end if;
  insert into locais(nome) values (left(coalesce(nullif(trim(p_nome), ''), 'Academia'), 60)) returning * into l;
  return jsonb_build_object('id', l.id, 'nome', l.nome, 'chave', l.chave_tela);
end $$;

create or replace function public.admin_locais() returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not exists(select 1 from admins where user_id = auth.uid()) then raise exception 'Somente administrador.'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'chave', chave_tela) order by criado), '[]') from locais);
end $$;

revoke all on function public.fx_qr(bytea, bigint) from public, anon, authenticated;
revoke all on function public.fx_avaliar(uuid, date) from public, anon, authenticated;
revoke all on function public.fx_metrica(uuid, text, date, date) from public, anon, authenticated;
revoke all on function public.fx_sequencia(uuid, date) from public, anon, authenticated;
revoke all on function public.fx_seq_mes(uuid, date) from public, anon, authenticated;
revoke all on function public.fx_fechar_disputas(uuid) from public, anon, authenticated;

-- Funções só para quem está logado (a tela do QR é a única liberada sem login)
do $$ declare f text; begin
  foreach f in array array['fichas_iniciar()','fichas_registrar(uuid,bigint[],text[],bigint)','fichas_checkin(uuid,text)',
    'grupo_criar(text)','grupo_entrar(text)','grupo_sair(uuid)','grupo_desafio(uuid,text,boolean)','fichas_painel()',
    'admin_saldos()','admin_trocar(uuid,integer,text)','admin_local_criar(text)','admin_locais()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
grant execute on function public.qr_tela(uuid, text) to anon, authenticated;

-- PARA VIRAR ADMINISTRADOR: troque o e-mail abaixo pelo seu, tire os dois tracinhos do começo da linha e rode só ela.
-- insert into public.admins select id from auth.users where email = 'SEU_EMAIL_AQUI' on conflict do nothing;
