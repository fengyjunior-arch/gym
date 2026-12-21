/* Ironmind fora do claude.ai.
   Este arquivo recria os serviços que o app usava dentro do claude.ai
   (window.claude.use("db" | "user" | "downloads")) usando:
   - Supabase: login por e-mail, banco de dados e perfis;
   - download direto pelo navegador.
   O app (app.js) só é carregado depois do login. */
(function () {
  const CFG = window.IRONMIND_CONFIG || {};
  const VER = (document.currentScript && document.currentScript.src.split("v=")[1]) || "1";
  const SHARED = ["liga", "desafios", "feed", "curtidas", "clubes"];
  const $ = s => document.querySelector(s);
  const auth = $("#auth"), msg = $("#auth-msg");
  const say = (t, bad) => { msg.textContent = t; msg.className = "auth-msg" + (bad ? " bad" : ""); };

  if (!CFG.supabaseUrl || CFG.supabaseUrl.includes("COLE_AQUI") || !window.supabase) {
    auth.hidden = false; $("#auth-form").hidden = true;
    say("Falta configurar o arquivo config.js com os dados do Supabase. Veja o LEIA-ME.", true);
    return;
  }
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
  });

  /* ---------- cache local (para abrir sem internet) ---------- */
  const CK = "im:cache:";
  const cacheGet = k => { try { return JSON.parse(localStorage.getItem(CK + k)); } catch { return null; } };
  const cacheSet = (k, v) => { try { v == null ? localStorage.removeItem(CK + k) : localStorage.setItem(CK + k, JSON.stringify(v)); } catch {} };
  const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));

  /* ---------- banco: coleções e documentos ---------- */
  let USER = null;
  const watchers = new Map(); // coleção -> Set de funções que recarregam
  function poke(col) { (watchers.get(col) || []).forEach(f => f()); }

  function snapDoc(id, data) { return { id, exists: data != null, data: () => clone(data) }; }
  async function listCol(col) {
    const { data, error } = await sb.from("docs").select("id,data").eq("col", col);
    if (error) { const c = cacheGet("col:" + col); if (c) return c; throw error; }
    const rows = data.map(r => ({ id: r.id, data: r.data }));
    cacheSet("col:" + col, rows);
    return rows;
  }
  function makeDoc(col, id) {
    return {
      id,
      async get() {
        const { data, error } = await sb.from("docs").select("data").eq("col", col).eq("id", id).maybeSingle();
        if (error) { const c = cacheGet("doc:" + col + "/" + id); if (c !== null) return snapDoc(id, c.v); throw error; }
        cacheSet("doc:" + col + "/" + id, { v: data ? data.data : null });
        return snapDoc(id, data ? data.data : null);
      },
      async set(v) {
        const { error } = await sb.from("docs").upsert({ col, id, owner: USER.id, data: v, updated_at: new Date().toISOString() });
        if (error) throw error;
        cacheSet("doc:" + col + "/" + id, { v });
        poke(col);
      },
      async delete() {
        const { error } = await sb.from("docs").delete().eq("col", col).eq("id", id);
        if (error) throw error;
        cacheSet("doc:" + col + "/" + id, { v: null });
        poke(col);
      }
    };
  }
  function makeCol(col) {
    return {
      doc: id => makeDoc(col, id),
      async get() { const rows = await listCol(col); return { docs: rows.map(r => snapDoc(r.id, r.data)) }; },
      onSnapshot(cb, onErr) {
        let alive = true, busy = false;
        const load = async () => {
          if (!alive || busy) return; busy = true;
          try { const rows = await listCol(col); if (alive) cb({ docs: rows.map(r => snapDoc(r.id, r.data)) }); }
          catch (e) { onErr && onErr(e); }
          finally { busy = false; }
        };
        if (!watchers.has(col)) watchers.set(col, new Set());
        watchers.get(col).add(load);
        load();
        const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30000);
        const vis = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", vis);
        // tempo real: atualiza quando um amigo muda algo nesta coleção
        let ch = null;
        if (SHARED.includes(col)) {
          try { ch = sb.channel("rt-" + col + "-" + Math.random().toString(36).slice(2))
            .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "col=eq." + col }, () => load())
            .subscribe(); } catch {}
        }
        return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", vis); watchers.get(col)?.delete(load); if (ch) sb.removeChannel(ch); };
      }
    };
  }
  const db = {
    collection: path => makeCol(path),
    doc: path => { const i = path.lastIndexOf("/"); return makeDoc(path.slice(0, i), path.slice(i + 1)); }
  };

  /* ---------- usuário e perfis ---------- */
  const profCache = {};
  const user = {
    id: async () => USER?.id || null,
    async profiles(ids) {
      ids = [...new Set(ids)].filter(Boolean);
      const need = ids.filter(i => !profCache[i]);
      if (need.length) {
        const { data } = await sb.from("profiles").select("id,name").in("id", need);
        (data || []).forEach(r => { profCache[r.id] = { name: r.name || "Atleta" }; });
      }
      return Object.fromEntries(ids.map(i => [i, profCache[i] || { name: "Atleta" }]));
    }
  };

  /* ---------- downloads ---------- */
  const downloads = {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
      if (navigator.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === "AbortError") return; }
      }
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
  };


  /* ---------- desafios com fichas (tudo conferido pelo servidor) ---------- */
  const rpc = async (fn, args) => { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw new Error(error.message || "Erro"); return data; };
  const FQ = "im:fichas:fila";
  const filaGet = () => { try { return JSON.parse(localStorage.getItem(FQ)) || []; } catch { return []; } };
  const filaSet = v => { try { localStorage.setItem(FQ, JSON.stringify(v)); } catch {} };
  async function enviar(p) {
    return rpc("fichas_registrar", { p_inicio: p.fk, p_series: p.series, p_grupos: p.grupos, p_agora: Date.now() });
  }
  async function filaEnviar() {
    const fila = filaGet(); if (!fila.length || navigator.onLine === false) return [];
    const out = [], resto = [];
    for (const p of fila) { try { out.push(await enviar(p)); } catch (e) { if (/fetch|network|Failed/i.test(e.message)) resto.push(p); } }
    filaSet(resto); return out;
  }
  window.ironmindFichas = {
    iniciar: () => rpc("fichas_iniciar"),
    async registrar(p) {
      try { if (navigator.onLine === false) throw new Error("network"); return await enviar(p); }
      catch (e) { if (/fetch|network|Failed/i.test(e.message)) { filaSet([...filaGet(), p]); return { fila: true }; } throw e; }
    },
    filaEnviar,
    checkin: (local, codigo) => rpc("fichas_checkin", { p_local: local, p_codigo: codigo }),
    painel: () => rpc("fichas_painel"),
    grupoCriar: nome => rpc("grupo_criar", { p_nome: nome }),
    grupoEntrar: codigo => rpc("grupo_entrar", { p_codigo: codigo }),
    grupoSair: id => rpc("grupo_sair", { p_grupo: id }),
    grupoDesafio: (g, tipo, ligar) => rpc("grupo_desafio", { p_grupo: g, p_tipo: tipo, p_ligar: ligar }),
    adminSaldos: () => rpc("admin_saldos"),
    adminTrocar: (u, fichas, nota) => rpc("admin_trocar", { p_user: u, p_fichas: fichas, p_nota: nota }),
    adminLocalCriar: nome => rpc("admin_local_criar", { p_nome: nome }),
    adminLocais: () => rpc("admin_locais")
  };
  addEventListener("online", () => filaEnviar().catch(() => {}));
  // QR Code lido pela câmera do celular (abre o app com ?qr=local.codigo)
  const QRP = new URLSearchParams(location.search).get("qr");
  if (QRP) { try { sessionStorage.setItem("im:qr", QRP); history.replaceState(null, "", location.pathname); } catch {} }

  window.claude = { async use(n) { return { db, user, downloads }[n] || null; } }; // sem IA nesta versão

  /* ---------- login ---------- */
  async function ensureProfile(u) {
    const want = (localStorage.getItem("im:nome") || u.user_metadata?.name || (u.email || "").split("@")[0] || "Atleta").trim().slice(0, 40);
    const { data } = await sb.from("profiles").select("name").eq("id", u.id).maybeSingle();
    if (!data) await sb.from("profiles").upsert({ id: u.id, name: want });
  }
  let started = false;
  async function startApp(u) {
    if (started) return; started = true; USER = u;
    try { localStorage.setItem("im:uid", u.id); } catch {}
    auth.hidden = true; $("#app").hidden = false;
    ensureProfile(u).catch(() => {});
    const s = document.createElement("script"); s.src = "app.js?v=" + VER;
    s.onload = () => { const d = document.createElement("script"); d.src = "desafios.js?v=" + VER; document.body.appendChild(d); };
    document.body.appendChild(s);
  }
  /* login com e-mail e senha (+ criar conta, esqueci a senha, link sem senha) */
  const RESET = new URLSearchParams(location.search).has("reset");
  let modo = RESET ? "nova" : "entrar";
  const TXT = {
    entrar: ["Entre com seu e-mail e sua senha.", "Entrar"],
    criar: ["Crie sua conta: é rápido e grátis.", "Criar conta"],
    esqueci: ["Digite seu e-mail. Mandamos um link para você criar uma senha nova.", "Enviar link para nova senha"],
    link: ["Digite seu e-mail. Mandamos um link de acesso, sem senha.", "Receber link de acesso"],
    nova: ["Crie sua nova senha.", "Salvar nova senha"]
  };
  function setModo(m) {
    modo = m; say("");
    document.querySelectorAll("#auth [data-show]").forEach(el => el.hidden = !el.dataset.show.split(" ").includes(m));
    document.querySelectorAll("#auth-tabs button").forEach(b => { const on = b.dataset.mode === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    $("#auth-tabs").hidden = m === "nova";
    $("#auth-note").textContent = TXT[m][0]; $("#auth-send").textContent = TXT[m][1];
    $("#auth-email").required = m !== "nova";
    $("#auth-pass").autocomplete = m === "entrar" ? "current-password" : "new-password";
  }
  document.querySelectorAll("#auth-tabs button").forEach(b => b.onclick = () => setModo(b.dataset.mode));
  document.querySelectorAll("#auth [data-go]").forEach(b => b.onclick = () => setModo(b.dataset.go));
  $("#auth-eye").onclick = () => { const i = $("#auth-pass"), show = i.type === "password"; i.type = $("#auth-pass2").type = show ? "text" : "password"; };
  setModo(modo);
  const EMSG = [
    [/invalid login credentials/i, "E-mail ou senha errados. Se você entrava antes só pelo link do e-mail, toque em \"Esqueci minha senha\" para criar uma senha."],
    [/email not confirmed/i, "Seu e-mail ainda não foi confirmado. Abra o e-mail que enviamos e toque no link de confirmação."],
    [/already registered|already been registered|already exists/i, "Já existe uma conta com esse e-mail. Toque em \"Entrar\" (ou em \"Esqueci minha senha\")."],
    [/password should be at least|weak password|at least 6/i, "A senha precisa ter pelo menos 6 caracteres."],
    [/rate limit|too many|security purposes/i, "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."],
    [/signups not allowed|signup.*disabled/i, "Criar conta está desligado no servidor."],
    [/session missing|session.*expired|otp_expired|expired/i, "O link expirou. Toque em \"Voltar\" e depois em \"Esqueci minha senha\" para receber outro."],
    [/same.*password|different from the old/i, "A senha nova precisa ser diferente da antiga."]
  ];
  function erro(e) {
    const m = (e && e.message) || String(e || "");
    if (/fetch|network|Load failed/i.test(m)) return navigator.onLine === false ? "Você está sem internet. Ligue o Wi-Fi ou os dados móveis e tente de novo." : "Não consegui falar com o servidor do Ironmind. Ele pode estar pausado ou fora do ar: tente de novo em alguns minutos. (" + m + ")";
    const t = EMSG.find(([r]) => r.test(m)); return t ? t[1] : "Não deu certo: " + m;
  }
  const volta = location.origin + location.pathname;
  $("#auth-form").onsubmit = async e => {
    e.preventDefault();
    const email = $("#auth-email").value.trim(), nome = $("#auth-name").value.trim();
    const senha = $("#auth-pass").value, senha2 = $("#auth-pass2").value;
    if (modo !== "nova" && !email) return say("Digite seu e-mail.", true);
    if (["entrar", "criar", "nova"].includes(modo) && senha.length < 6) return say("A senha precisa ter pelo menos 6 caracteres.", true);
    if ((modo === "criar" || modo === "nova") && senha !== senha2) return say("As duas senhas estão diferentes. Digite a mesma senha nos dois campos.", true);
    if (modo === "criar" && !nome) return say("Digite seu nome.", true);
    try { if (nome) localStorage.setItem("im:nome", nome); } catch {}
    const btn = $("#auth-send"); btn.disabled = true; say("Aguarde…");
    try {
      let r;
      if (modo === "entrar") r = await sb.auth.signInWithPassword({ email, password: senha });
      else if (modo === "criar") r = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: volta, data: { name: nome } } });
      else if (modo === "esqueci") r = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta + "?reset=1" });
      else if (modo === "link") r = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: volta } });
      else r = await sb.auth.updateUser({ password: senha });
      if (r.error) throw r.error;
      if (modo === "criar") { if (r.data && r.data.session) say("Conta criada! Entrando…"); else say("Conta criada! Abra o e-mail que enviamos para " + email + " e toque no link para confirmar. Depois é só entrar com e-mail e senha."); }
      else if (modo === "esqueci") say("Pronto! Abra o e-mail que enviamos para " + email + " e toque no link para criar sua senha nova.");
      else if (modo === "link") say("Pronto! Abra o e-mail que enviamos para " + email + " e toque no link para entrar.");
      else if (modo === "nova") { say("Senha nova salva! Entrando…"); history.replaceState(null, "", location.pathname); const { data } = await sb.auth.getSession(); if (data.session?.user) startApp(data.session.user); }
      else say("Entrando…");
    } catch (err) { say(erro(err), true); }
    btn.disabled = false;
  };
  window.ironmindSignOut = async () => { try { await sb.auth.signOut(); } catch {} try { Object.keys(localStorage).filter(k => k.startsWith(CK) || k.startsWith("forja:")).forEach(k => localStorage.removeItem(k)); } catch {} location.reload(); };

  // vindo do link "Esqueci minha senha": mostra a tela de senha nova antes de abrir o app
  const precisaSenha = ev => ev === "PASSWORD_RECOVERY" || modo === "nova";
  sb.auth.onAuthStateChange((ev, session) => {
    if (precisaSenha(ev)) { if (modo !== "nova") setModo("nova"); auth.hidden = false; return; }
    if (session?.user) startApp(session.user);
  });
  sb.auth.getSession().then(({ data }) => {
    if (data.session?.user && modo !== "nova") startApp(data.session.user);
    else { auth.hidden = false; (modo === "nova" ? $("#auth-pass") : $("#auth-email")).focus(); }
  });

  /* ---------- instalação e offline ---------- */
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  let deferred = null;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; document.querySelectorAll("[data-install]").forEach(b => b.hidden = false); });
  window.ironmindInstall = async () => { if (!deferred) return false; deferred.prompt(); await deferred.userChoice; deferred = null; document.querySelectorAll("[data-install]").forEach(b => b.hidden = true); return true; };
})();
