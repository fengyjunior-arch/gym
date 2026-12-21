/* Ironmind: menu Desafios (em grupo, com fichas).
   Quem decide se um treino vale e quantas fichas cada um ganha é o servidor (supabase-desafios.sql).
   Este arquivo só mostra as informações e manda os pedidos. */
(function () {
  const F = window.ironmindFichas; if (!F) return;
  const box = document.getElementById("dz");
  const h = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const say = m => (window.toast ? window.toast(m) : console.log(m));
  const reais = (fichas, cfg) => (fichas * (+cfg?.centavos_por_ficha || 5) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const dataBR = d => new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  let P = null, open = {}, adminOpen = false, carregando = false, erro = "";

  const valorDe = (m, k) => k.metrica === "seqferro" ? (m.seqferro || 0) : k.metrica === "seq" ? m.seq : k.metrica === "treinos" ? (k.periodo === "mes" ? m.mes : m.treinos) : (m[k.metrica] || 0);
  const quando = k => k.periodo === "semana" ? "esta semana · renova segunda" : k.periodo === "mes" ? "este mês · renova dia 1" : k.periodo === "disputa" ? "este mês · fichas para quem vencer" : "semanas seguidas";
  const sem = n => n === 1 ? "1 semana" : `${n} semanas`;

  async function carregar() {
    if (carregando) return; carregando = true;
    try { await F.filaEnviar(); P = await F.painel(); erro = ""; }
    catch (e) { erro = /function|does not exist|schema cache/i.test(e.message) ? "O servidor ainda não foi preparado para os desafios (falta rodar o arquivo supabase-desafios.sql no Supabase)." : "Não consegui carregar agora. Verifique a internet."; }
    finally { carregando = false; }
    adminSujo = true; render();
  }

  // Tela no modelo "Pódio com abas": grupo escolhido no topo, abas Desafios | Ranking | Fichas
  let adminSujo = true;
  const ui = { sel: localStorage.getItem("im:dz-grupo") || "", aba: "desafios", ajustes: false, novo: false };
  const CORES = ["#f6c38b", "#ff7a3d", "#8fb7ff", "#9be3b0", "#e6a4ff", "#ffd86b"];
  const ini = n => (String(n || "?").trim()[0] || "?").toUpperCase();
  const avatar = (m, g, cls = "") => `<span class="dz2-av ${cls}" style="background:${CORES[g.membros.indexOf(m) % CORES.length]}">${h(ini(m.nome))}</span>`;
  const unid = k => k.metrica === "seq" || k.metrica === "seqferro" ? ["semana", "semanas"] : k.metrica === "grupos" ? ["grupo", "grupos"] : ["treino", "treinos"];
  const fmt = (n, k) => `${n} ${unid(k)[n === 1 ? 0 : 1]}`;
  const ordena = (g, k) => [...g.membros].sort((a, b) => valorDe(b, k) - valorDe(a, k) || (b.eu ? 1 : 0) - (a.eu ? 1 : 0));
  const fimTexto = k => {
    const hoje = new Date();
    if (k.periodo === "semana") { const d = (8 - hoje.getDay()) % 7 || 7; return d === 1 ? "renova amanhã" : `renova em ${d} dias`; }
    if (k.periodo === "mes" || k.periodo === "disputa") {
      const fim = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0), d = Math.round((fim - hoje) / 864e5) + 1;
      return (k.periodo === "disputa" ? `Disputa de ${hoje.toLocaleDateString("pt-BR", { month: "long" })} · ` : "") + (d <= 1 ? "termina hoje" : `termina em ${d} dias`);
    }
    return "semanas seguidas";
  };

  function dica(g, k) {
    const r = ordena(g, k), eu = g.membros.find(m => m.eu) || {}, v = valorDe(eu, k), top = r.length ? valorDe(r[0], k) : 0;
    if (k.periodo === "disputa") {
      const meta = P.config?.seqferro_meta || 3;
      if (!top) return `Bata ${meta} treinos numa semana para começar a sequência.`;
      if (v === top) return r.filter(m => valorDe(m, k) === top).length > 1 ? "Você está empatado na frente. Mais uma semana e passa!" : `Você está na frente. Continue com ${meta} treinos por semana.`;
      const lider = r[0], falta = top - v;
      return falta === 1 ? `Falta 1 semana seguida para alcançar ${h(lider.nome)}.` : `Faltam ${falta} semanas seguidas para alcançar ${h(lider.nome)}.`;
    }
    if (v >= k.meta) return "Você já completou. As fichas estão no seu extrato.";
    return `${k.meta - v === 1 ? "Falta" : "Faltam"} ${fmt(k.meta - v, k)} para você ganhar as fichas.`;
  }

  function podio(g, k) {
    const r = ordena(g, k).slice(0, 3), top = r.length ? valorDe(r[0], k) : 0;
    const ordem = r.length >= 3 ? [r[1], r[0], r[2]] : r.length === 2 ? [r[1], r[0]] : r;
    const alt = m => { const v = valorDe(m, k); return top ? 34 + Math.round(58 * v / top) : 34; };
    return `<div class="dz2-pod">${ordem.map(m => {
      const v = valorDe(m, k), first = v === top && top > 0;
      return `<div class="dz2-pc${first ? " p1" : ""}">${avatar(m, g, "lg")}<div class="dz2-pn">${m.eu ? "Você" : h(m.nome)}${first ? " 🥇" : ""}</div>
        <div class="dz2-pb" style="height:${alt(m)}px"><b>${v}</b><small>${unid(k)[v === 1 ? 0 : 1]}</small></div></div>`;
    }).join("")}</div>`;
  }

  function miniCard(g, k) {
    const eu = g.membros.find(m => m.eu) || {}, v = valorDe(eu, k), ok = k.periodo !== "disputa" && v >= k.meta;
    const pct = Math.min(100, Math.round(v / k.meta * 100));
    return `<button class="dz2-mini${ok ? " ok" : ""}" data-a="destaque" data-t="${k.tipo}">
      <b>${h(k.titulo)}</b><span class="dz2-mbar"><i style="width:${Math.max(3, pct)}%"></i></span>
      <span class="dz2-mf"><span>${ok ? "✓ feito" : k.periodo === "disputa" ? fmt(v, k) : `${v} de ${k.meta}`}</span><em>+${k.fichas}</em></span></button>`;
  }

  function abaDesafios(g, ativos, cfg) {
    if (!ativos.length) return `<div class="dz2-empty">Nenhum desafio escolhido ainda.${g.dono ? '<br><button class="btn primary" data-a="ajustes">Escolher desafios</button>' : "<br>Peça para quem criou o grupo escolher."}</div>`;
    const d = ativos.find(k => k.tipo === ui.destaque) || ativos.find(k => k.periodo === "disputa") || ativos[0];
    ui.destaque = d.tipo;
    const outros = ativos.filter(k => k !== d);
    return `<div class="dz2-fh"><div><b>${h(d.titulo)}</b><small>${h(fimTexto(d))}</small></div><span class="dz2-chip">+${d.fichas}</span></div>
      ${podio(g, d)}
      <p class="dz2-tip">${dica(g, d)}</p>
      <p class="dz2-desc">${h(d.descr)}</p>
      ${outros.length ? `<div class="dz2-lbl">Outros desafios</div><div class="dz2-sx">${outros.map(k => miniCard(g, k)).join("")}</div>` : ""}`;
  }

  function abaRanking(g, ativos) {
    if (!ativos.length) return '<div class="dz2-empty">Sem desafios para mostrar.</div>';
    return ativos.map(k => {
      const r = ordena(g, k), top = r.length ? valorDe(r[0], k) : 0;
      return `<div class="dz2-rk"><div class="dz2-fh"><div><b>${h(k.titulo)}</b><small>${h(fimTexto(k))}</small></div><span class="dz2-chip">+${k.fichas}</span></div>
        ${r.map((m, i) => { const v = valorDe(m, k), done = k.periodo === "disputa" ? v === top && top > 0 : v >= k.meta;
          return `<div class="dz2-rr${m.eu ? " me" : ""}"><span class="dz2-pos">${i + 1}</span>${avatar(m, g)}<span class="dz2-rn">${m.eu ? "Você" : h(m.nome)}</span><b>${k.periodo === "disputa" ? fmt(v, k) : `${v}/${k.meta}`}${done ? (k.periodo === "disputa" ? " 🥇" : " ✓") : ""}</b></div>`; }).join("")}
      </div>`;
    }).join("");
  }

  function abaFichas(cfg) {
    let s = `<div class="dz2-bal"><span class="dz2-coin">F</span><div><b>${P.saldo.toLocaleString("pt-BR")} fichas</b><small>valem ${reais(P.saldo, cfg)} de desconto no plano</small></div></div>
      <p class="dz2-desc">100 fichas = ${reais(100, cfg)}. Desconto de até ${(cfg.limite_mes_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por mês.</p>
      <div class="dz2-lbl">Extrato</div><div class="dz2-box">${(P.extrato || []).length ? P.extrato.map(e => `
        <div class="dz-li"><span>${dataBR(e.criado)} · ${h(e.titulo)}</span><b class="${e.fichas < 0 ? "dz-no" : "dz-yes"}">${e.fichas > 0 ? "+" : ""}${e.fichas}</b></div>`).join("") : '<p class="note">Ainda sem fichas. Complete um desafio do grupo para ganhar.</p>'}</div>`;
    if ((P.ultimos || []).length) s += `<div class="dz2-lbl">Treinos conferidos</div><div class="dz2-box">${P.ultimos.map(t => `
      <div class="dz-li"><span>${dataBR(t.dia + "T12:00")} · ${t.minutos} min · ${t.series} séries</span><b class="${t.valido ? "dz-yes" : "dz-no"}">${t.valido ? "✓ valeu" : "✗ não valeu"}</b></div>
      ${t.valido ? "" : `<div class="note dz-why">${t.motivos.map(h).join(" ")}</div>`}`).join("")}</div>`;
    s += `<details class="dz2-box dz-rules"><summary><b>Como um treino vale fichas</b></summary><ol>
      <li>Começar o treino no app <b>com internet</b> (o horário é marcado pelo servidor).</li>
      ${cfg.exigir_qr ? "<li>Ler o <b>QR Code da academia</b> (ele muda a cada 30 segundos).</li>" : ""}
      <li>Durar pelo menos <b>${cfg.min_minutos} minutos</b>.</li>
      <li>Marcar pelo menos <b>${cfg.min_series} séries</b>, cada uma na hora em que terminar.</li>
      <li>Vale <b>1 treino por dia</b>.</li>
    </ol><p class="note"><b>Sequência de ferro:</b> uma semana (segunda a domingo) conta quando tem ${cfg.seqferro_meta || 3} ou mais treinos válidos. Entram as semanas que começam no mês. Quando a última semana do mês acaba, quem tiver a maior sequência ganha as fichas.</p>
    <p class="note">Carga e repetições não contam, porque ninguém consegue conferir. Um mesmo desafio só dá fichas 1 vez por semana ou mês, mesmo em vários grupos.</p></details>`;
    return s;
  }

  function novoGrupo(primeiro) {
    return `<div class="dz2-box dz2-new">
      <b>${primeiro ? "Entre num grupo para participar" : "Outro grupo"}</b>
      <p class="note">Os desafios são feitos em grupo. Cada pessoa que completar ganha as próprias fichas.</p>
      <div class="dz-row"><input id="dz-cod" placeholder="Código do grupo" maxlength="8" autocapitalize="characters"><button class="btn" data-a="entrar">Entrar</button></div>
      <div class="dz-row"><input id="dz-nome" placeholder="Nome do novo grupo" maxlength="40"><button class="btn primary" data-a="criar">Criar</button></div>
      ${primeiro ? "" : '<button class="link" data-a="novo">Fechar</button>'}
    </div>`;
  }

  function render() {
    if (!box) return;
    if (!P) { box.innerHTML = `<div class="card"><h2>Desafios</h2><p class="note">${erro ? h(erro) : "Carregando…"}</p>${erro ? '<button class="btn" data-a="recarregar">Tentar de novo</button>' : ""}</div>`; return; }
    const cfg = P.config || {}, cat = P.catalogo || [], gs = P.grupos || [];
    const g = gs.find(x => x.id === ui.sel) || gs[0];
    if (g) ui.sel = g.id;
    let html = `<div class="dz2">`;
    html += `<div class="dz2-top">
      ${g ? `<div class="dz2-sel"><b>${h(g.nome)}</b><span>▾</span><select data-a="grupo" aria-label="Escolher grupo">${gs.map(x => `<option value="${x.id}"${x === g ? " selected" : ""}>${h(x.nome)}</option>`).join("")}<option value="+">+ Criar ou entrar em outro grupo</option></select></div>` : "<b class='dz2-t'>Desafios</b>"}
      <span class="dz2-coinpill" data-a="aba" data-v="fichas"><span class="dz2-coin sm">F</span>${P.saldo.toLocaleString("pt-BR")}</span>
      ${g ? `<button class="dz2-ib" data-a="convidar" data-g="${g.id}" aria-label="Convidar">↗</button><button class="dz2-ib${ui.ajustes ? " on" : ""}" data-a="ajustes" aria-label="Ajustes do grupo">⚙</button>` : ""}
    </div>`;
    if (!g) { box.innerHTML = html + novoGrupo(true) + `<div class="dz2-lbl">Suas fichas</div>` + abaFichas(cfg) + "</div>"; return finalizar(); }

    if (ui.novo) html += novoGrupo(false);
    if (ui.ajustes) html += `<div class="dz2-box dz2-adj">
      <div class="dz-li"><span>Código do grupo</span><b class="dz2-code">${h(g.codigo)}</b></div>
      <div class="dz-li"><span>Pessoas</span><span class="dz2-avs">${g.membros.map(m => avatar(m, g)).join("")}</span></div>
      ${g.dono ? `<div class="dz2-lbl">Desafios do grupo</div>${cat.map(k => `<label class="dz-opt"><input type="checkbox" data-a="toggle" data-g="${g.id}" data-t="${k.tipo}" ${g.desafios.includes(k.tipo) ? "checked" : ""}><span><b>${h(k.titulo)}</b> · +${k.fichas}<br><small>${h(k.descr)}</small></span></label>`).join("")}` : '<p class="note">Só quem criou o grupo escolhe os desafios.</p>'}
      <button class="link dz-leave" data-a="sair" data-g="${g.id}">Sair do grupo</button>
    </div>`;

    html += `<div class="dz2-tabs" role="tablist">${[["desafios", "Desafios"], ["ranking", "Ranking"], ["fichas", "Fichas"]].map(([v, t]) => `<button role="tab" aria-selected="${ui.aba === v}" data-a="aba" data-v="${v}">${t}</button>`).join("")}</div>`;

    if (ui.aba !== "fichas") {
      if (g.membros.length < 2) html += `<div class="dz2-warn"><span>Convide pelo menos 1 pessoa: os desafios só dão fichas em grupo de 2 ou mais.</span><button class="btn sm primary" data-a="convidar" data-g="${g.id}">Convidar</button></div>`;
      if (cfg.exigir_qr) html += `<button class="dz2-qr" data-a="ler-qr"><span>▣</span><span><b>Na academia?</b> Leia o QR Code da recepção para o treino valer fichas</span><em>Ler</em></button>`;
    }
    const ativos = cat.filter(k => g.desafios.includes(k.tipo));
    html += ui.aba === "ranking" ? abaRanking(g, ativos) : ui.aba === "fichas" ? abaFichas(cfg) : abaDesafios(g, ativos, cfg);
    box.innerHTML = html + "</div>";
    finalizar();
  }

  function finalizar() {
    // a área do administrador fica no Perfil > Administração
    window.ironmindAdmin?.(!!P.admin);
    const adm = document.getElementById("dz-admin");
    if (adm && P.admin && (adminSujo || !adm.querySelector("#dz-adm"))) { adminSujo = false; adm.innerHTML = `<div class="card dz-admin"><h3>Administração</h3><div id="dz-adm"></div></div>`; renderAdmin(); }
  }

  /* ---------- administrador ---------- */
  async function renderAdmin() {
    const el = document.getElementById("dz-adm"); if (!el) return;
    el.innerHTML = '<p class="note">Carregando…</p>';
    try {
      const [saldos, locais] = await Promise.all([F.adminSaldos(), F.adminLocais()]);
      const cfg = P.config;
      el.innerHTML = `
        <h4>Saldos dos alunos</h4>
        ${saldos.length ? saldos.map(u => `<div class="dz-adm-u">
          <div class="row between"><span><b>${h(u.nome)}</b><br><small class="note">${h(u.email || "")}</small></span><span><b>${u.saldo}</b> fichas<br><small class="note">${reais(u.saldo, cfg)} · trocou este mês: ${u.trocado_mes}</small></span></div>
          <div class="dz-row"><input type="number" min="1" placeholder="Fichas" data-f="${u.id}"><input placeholder="Observação (ex: mensalidade dez)" data-n="${u.id}"><button class="btn sm primary" data-a="trocar" data-u="${u.id}">Dar baixa</button></div>
        </div>`).join("") : '<p class="note">Ninguém tem fichas ainda.</p>'}
        <h4>Academias (QR Code)</h4>
        ${locais.map(l => `<div class="dz-li"><span>${h(l.nome)}</span><button class="mini" data-a="tela" data-l="${l.id}" data-k="${l.chave}">Copiar link da tela</button></div>`).join("") || '<p class="note">Nenhuma academia cadastrada.</p>'}
        <div class="dz-row"><input id="dz-local" placeholder="Nome da academia"><button class="btn sm" data-a="local">Cadastrar</button></div>
        <p class="note">Abra o link da tela num tablet ou TV na recepção. O QR Code muda sozinho a cada 30 segundos.</p>`;
    } catch (e) { el.innerHTML = `<p class="note dz-no">${h(e.message)}</p>`; }
  }

  /* ---------- leitor de QR Code ---------- */
  let scan = null;
  function parseQR(txt) {
    const m = String(txt).match(/[?&]qr=([0-9a-f-]{36})\.([A-Z0-9]{6,12})/i) || String(txt).match(/^([0-9a-f-]{36})\.([A-Z0-9]{6,12})$/i);
    return m ? { local: m[1], codigo: m[2] } : null;
  }
  async function fazerCheckin(q) {
    try { const r = await F.checkin(q.local, q.codigo); say(`Presença confirmada em ${r.local}! Bom treino.`); }
    catch (e) { say(e.message); }
  }
  function loadJsQR() {
    if (window.jsQR) return Promise.resolve();
    return new Promise((ok, bad) => { const s = document.createElement("script"); s.src = "lib/jsQR.js"; s.onload = ok; s.onerror = bad; document.head.appendChild(s); });
  }
  async function abrirLeitor() {
    fecharLeitor();
    const wrap = document.createElement("div"); wrap.className = "dz-scan";
    wrap.innerHTML = `<div class="dz-scan-box"><video playsinline muted></video><div class="dz-scan-frame"></div></div><p>Aponte para o QR Code da recepção</p><button class="btn">Cancelar</button>`;
    document.body.appendChild(wrap);
    wrap.querySelector("button").onclick = fecharLeitor;
    const video = wrap.querySelector("video");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
    catch { fecharLeitor(); say("Não consegui abrir a câmera. Libere a câmera para o app ou use a câmera normal do celular."); return; }
    video.srcObject = stream; await video.play().catch(() => {});
    let det = null;
    if ("BarcodeDetector" in window) { try { det = new BarcodeDetector({ formats: ["qr_code"] }); } catch {} }
    if (!det) { try { await loadJsQR(); } catch { fecharLeitor(); say("Não consegui carregar o leitor."); return; } }
    const cv = document.createElement("canvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
    scan = { wrap, stream, alive: true };
    const tick = async () => {
      if (!scan?.alive) return;
      let txt = null;
      try {
        if (video.readyState >= 2) {
          if (det) { const r = await det.detect(video); txt = r[0]?.rawValue || null; }
          else { const w = cv.width = Math.min(640, video.videoWidth), hh = cv.height = Math.round(video.videoHeight * w / video.videoWidth);
            ctx.drawImage(video, 0, 0, w, hh); const r = window.jsQR(ctx.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: "dontInvert" }); txt = r?.data || null; }
        }
      } catch {}
      const q = txt && parseQR(txt);
      if (q) { fecharLeitor(); fazerCheckin(q).then(carregar); return; }
      setTimeout(tick, 250);
    };
    tick();
  }
  function fecharLeitor() { if (!scan) { document.querySelectorAll(".dz-scan").forEach(x => x.remove()); return; } scan.alive = false; scan.stream?.getTracks().forEach(t => t.stop()); scan.wrap.remove(); scan = null; }

  /* ---------- cliques ---------- */
  const onClick = async e => {
    const b = e.target.closest("[data-a]"); if (!b || b.tagName === "INPUT") return;
    const a = b.dataset.a;
    const run = async (fn, okMsg) => { b.disabled = true; try { await fn(); if (okMsg) say(okMsg); await carregar(); } catch (er) { say(er.message); } finally { b.disabled = false; } };
    if (a === "recarregar") carregar();
    else if (a === "ler-qr") abrirLeitor();
    else if (a === "aba") { ui.aba = b.dataset.v; ui.ajustes = false; render(); }
    else if (a === "ajustes") { ui.ajustes = !ui.ajustes; ui.novo = false; render(); }
    else if (a === "novo") { ui.novo = !ui.novo; render(); }
    else if (a === "destaque") { ui.destaque = b.dataset.t; render(); box.scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if (a === "criar") { const n = document.getElementById("dz-nome").value.trim(); if (!n) return say("Escreva o nome do grupo."); run(async () => { const r = await F.grupoCriar(n); if (r?.id) ui.sel = r.id; ui.novo = false; }, "Grupo criado! Agora convide as pessoas."); }
    else if (a === "entrar") { const c = document.getElementById("dz-cod").value.trim(); if (!c) return say("Escreva o código do grupo."); run(async () => { const id = await F.grupoEntrar(c); if (id) ui.sel = id; ui.novo = false; }, "Você entrou no grupo!"); }
    else if (a === "sair") { if (b.dataset.arm) run(() => F.grupoSair(b.dataset.g), "Você saiu do grupo."); else { b.dataset.arm = 1; b.textContent = "Toque de novo para sair"; setTimeout(() => { delete b.dataset.arm; b.textContent = "Sair do grupo"; }, 4000); } }
    else if (a === "convidar") {
      const g = P.grupos.find(x => x.id === b.dataset.g);
      const txt = `Entre no meu grupo "${g.nome}" de desafios do Ironmind! Abra o app, vá em Desafios e use o código ${g.codigo}. ${location.origin}`;
      try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); say("Convite copiado. É só colar no WhatsApp."); } } catch {}
    }
    else if (a === "admin") { adminOpen = !adminOpen; render(); }
    else if (a === "trocar") {
      const u = b.dataset.u, f = parseInt(document.querySelector(`[data-f="${u}"]`).value), n = document.querySelector(`[data-n="${u}"]`).value;
      if (!(f > 0)) return say("Escreva quantas fichas.");
      if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = `Confirmar ${f} fichas (${reais(f, P.config)})`; setTimeout(() => { delete b.dataset.arm; b.textContent = "Dar baixa"; }, 5000); return; }
      run(async () => { const r = await F.adminTrocar(u, f, n); say(`Baixa feita: ${r.reais.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} de desconto. Saldo agora: ${r.saldo}.`); });
    }
    else if (a === "local") { const n = document.getElementById("dz-local").value.trim(); if (!n) return say("Escreva o nome da academia."); run(() => F.adminLocalCriar(n), "Academia cadastrada."); }
    else if (a === "tela") {
      const link = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}qr.html?l=${b.dataset.l}&k=${b.dataset.k}`;
      try { await navigator.clipboard.writeText(link); say("Link copiado. Abra ele no tablet/TV da recepção."); } catch { say(link); }
    }
  };
  box?.addEventListener("click", onClick);
  document.getElementById("dz-admin")?.addEventListener("click", onClick);
  box?.addEventListener("change", e => {
    const sel = e.target.closest('[data-a="grupo"]');
    if (sel) {
      if (sel.value === "+") { ui.novo = true; ui.ajustes = false; }
      else { ui.sel = sel.value; ui.destaque = null; ui.ajustes = false; ui.novo = false; try { localStorage.setItem("im:dz-grupo", sel.value); } catch {} }
      render(); return;
    }
    const c = e.target.closest('[data-a="toggle"]'); if (!c) return;
    c.disabled = true;
    F.grupoDesafio(c.dataset.g, c.dataset.t, c.checked).then(carregar).catch(er => { say(er.message); c.checked = !c.checked; c.disabled = false; });
  });

  /* ---------- depois de salvar um treino ---------- */
  window.fichasDepoisDoTreino = async p => {
    if (!p.fk) { setTimeout(() => say("Este treino não vale fichas: ele começou sem internet."), 6000); return; }
    try {
      const r = await F.registrar(p);
      let m;
      if (r.fila) m = "Sem internet: o treino vai para a conferência das fichas quando a conexão voltar.";
      else if (r.valido && r.ganhos.length) m = `Treino válido! +${r.ganhos.reduce((s, g) => s + g.fichas, 0)} fichas (${r.ganhos.map(g => g.titulo).join(", ")}) 🪙`;
      else if (r.valido) m = "Treino válido para os desafios! ✓";
      else m = "Não valeu fichas: " + r.motivos.join(" ");
      setTimeout(() => say(m), 6000);
    } catch (e) { /* servidor sem desafios ainda: não atrapalha o treino */ }
    P = null;
  };

  window.renderDesafios = () => { render(); carregar(); };

  // QR Code lido pela câmera normal do celular
  try { const q = sessionStorage.getItem("im:qr"); if (q) { sessionStorage.removeItem("im:qr"); const p = parseQR(q); if (p) setTimeout(() => fazerCheckin(p), 800); } } catch {}
  carregar(); // já deixa os desafios prontos (e mostra o Administração no Perfil para quem é admin)
})();
