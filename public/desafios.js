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
    render();
  }

  // Disputa do mês (Sequência de ferro): mostra quem está na frente
  function disputa(g, k, eu) {
    const v = valorDe(eu, k), rank = [...g.membros].sort((a, b) => valorDe(b, k) - valorDe(a, k));
    const top = rank.length ? valorDe(rank[0], k) : 0, lideres = rank.filter(m => valorDe(m, k) === top && top > 0);
    const lider = v > 0 && v === top, pct = top ? Math.round(v / top * 100) : 0;
    const key = g.id + k.tipo;
    const status = !top ? "Ninguém bateu a meta numa semana ainda."
      : lider ? (lideres.length > 1 ? "Você está empatado na frente!" : "Você está na frente!")
      : `Na frente: ${h(lideres.map(m => m.nome).join(", "))} com ${sem(top)}`;
    return `<div class="dz-ch${lider && top >= k.meta ? " ok" : ""}">
      <div class="row between"><div><b>${h(k.titulo)}</b><div class="note">${h(k.descr)} · ${quando(k)}</div></div><span class="dz-f">${lider ? "🥇 " : ""}+${k.fichas}</span></div>
      <div class="dz-bar"><i style="width:${Math.max(3, pct)}%"></i></div>
      <div class="row between note"><span>Você: ${sem(v)} seguidas · ${status}</span><button class="link" data-a="rank" data-k="${key}">${open[key] ? "Esconder ranking" : "Ver ranking do grupo"}</button></div>
      ${open[key] ? `<ol class="dz-rank">${rank.map(m => `<li class="${m.eu ? "me" : ""}"><span>${h(m.nome)}${m.eu ? " (você)" : ""}</span><b>${sem(valorDe(m, k))}${valorDe(m, k) === top && top > 0 ? " 🥇" : ""}</b></li>`).join("")}</ol>` : ""}
    </div>`;
  }

  function render() {
    if (!box) return;
    if (!P) { box.innerHTML = `<div class="card"><h2>Desafios</h2><p class="note">${erro ? h(erro) : "Carregando…"}</p>${erro ? '<button class="btn" data-a="recarregar">Tentar de novo</button>' : ""}</div>`; return; }
    const cfg = P.config || {}, cat = P.catalogo || [];
    let html = `
      <div class="dz-bal">
        <div class="dz-coin">F</div>
        <div><b>${P.saldo.toLocaleString("pt-BR")}</b><small>fichas · valem ${reais(P.saldo, cfg)} de desconto no plano</small></div>
      </div>
      <p class="note dz-sub">100 fichas = ${reais(100, cfg)}. Desconto de até ${(cfg.limite_mes_centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por mês.</p>`;

    if (cfg.exigir_qr) html += `
      <div class="card dz-qr">
        <div><b>Na academia?</b><div class="note">Leia o QR Code da recepção antes ou durante o treino. Sem ele o treino não vale fichas.</div></div>
        <button class="btn primary" data-a="ler-qr">Ler QR Code</button>
      </div>`;

    // grupos
    const gs = P.grupos || [];
    gs.forEach(g => {
      const ativos = cat.filter(k => g.desafios.includes(k.tipo));
      const eu = g.membros.find(m => m.eu) || {};
      html += `<div class="card dz-g">
        <div class="row between"><h3>${h(g.nome)}</h3><span class="tag">${g.membros.length} ${g.membros.length > 1 ? "pessoas" : "pessoa"}</span></div>
        <div class="dz-code">Código do grupo: <b>${h(g.codigo)}</b> <button class="mini" data-a="convidar" data-g="${g.id}">Convidar</button></div>
        ${g.membros.length < 2 ? '<p class="note dz-warn">Convide pelo menos 1 pessoa: os desafios só dão fichas em grupo de 2 ou mais.</p>' : ""}
        ${ativos.length ? "" : '<p class="note">Nenhum desafio escolhido ainda.</p>'}
        ${ativos.map(k => {
          if (k.periodo === "disputa") return disputa(g, k, eu);
          const v = valorDe(eu, k), pct = Math.min(100, Math.round(v / k.meta * 100)), ok = v >= k.meta;
          const rank = [...g.membros].sort((a, b) => valorDe(b, k) - valorDe(a, k));
          const key = g.id + k.tipo;
          return `<div class="dz-ch${ok ? " ok" : ""}">
            <div class="row between"><div><b>${h(k.titulo)}</b><div class="note">${h(k.descr)} · ${quando(k)}</div></div><span class="dz-f">${ok ? "✓ " : ""}+${k.fichas}</span></div>
            <div class="dz-bar"><i style="width:${Math.max(3, pct)}%"></i></div>
            <div class="row between note"><span>Você: ${v} de ${k.meta}</span><button class="link" data-a="rank" data-k="${key}">${open[key] ? "Esconder ranking" : "Ver ranking do grupo"}</button></div>
            ${open[key] ? `<ol class="dz-rank">${rank.map(m => `<li class="${m.eu ? "me" : ""}"><span>${h(m.nome)}${m.eu ? " (você)" : ""}</span><b>${valorDe(m, k)}${valorDe(m, k) >= k.meta ? " ✓" : ""}</b></li>`).join("")}</ol>` : ""}
          </div>`;
        }).join("")}
        ${g.dono ? `<details class="dz-pick"><summary>Escolher desafios do grupo</summary>
          ${cat.map(k => `<label class="dz-opt"><input type="checkbox" data-a="toggle" data-g="${g.id}" data-t="${k.tipo}" ${g.desafios.includes(k.tipo) ? "checked" : ""}><span><b>${h(k.titulo)}</b> · +${k.fichas}<br><small>${h(k.descr)}</small></span></label>`).join("")}
        </details>` : ""}
        <button class="link dz-leave" data-a="sair" data-g="${g.id}">Sair do grupo</button>
      </div>`;
    });

    html += `<div class="card">
      <h3>${gs.length ? "Outro grupo" : "Entre num grupo para participar"}</h3>
      <p class="note">Os desafios são feitos em grupo. Cada pessoa que completar ganha as próprias fichas. Um mesmo desafio só dá fichas 1 vez por semana ou mês, mesmo que você esteja em vários grupos.</p>
      <div class="dz-row"><input id="dz-cod" placeholder="Código do grupo" maxlength="8" autocapitalize="characters"><button class="btn" data-a="entrar">Entrar</button></div>
      <div class="dz-row"><input id="dz-nome" placeholder="Nome do novo grupo" maxlength="40"><button class="btn primary" data-a="criar">Criar grupo</button></div>
    </div>`;

    // regras
    html += `<details class="card dz-rules"><summary><b>Como um treino vale fichas</b></summary><ol>
      <li>Começar o treino no app <b>com internet</b> (o horário é marcado pelo servidor).</li>
      ${cfg.exigir_qr ? "<li>Ler o <b>QR Code da academia</b> (ele muda a cada 30 segundos).</li>" : ""}
      <li>Durar pelo menos <b>${cfg.min_minutos} minutos</b>.</li>
      <li>Marcar pelo menos <b>${cfg.min_series} séries</b>, cada uma na hora em que terminar (marcar tudo de uma vez não vale).</li>
      <li>Vale <b>1 treino por dia</b>.</li>
    </ol><p class="note"><b>Sequência de ferro:</b> uma semana (segunda a domingo) conta quando tem ${cfg.seqferro_meta || 3} ou mais treinos válidos. Entram as semanas que começam no mês. Quando a última semana do mês acaba, quem tiver a maior sequência ganha as fichas.</p><p class="note">Carga e repetições não contam, porque ninguém consegue conferir. O treino que não vale fica salvo normalmente no histórico.</p></details>`;

    // últimos treinos conferidos
    if ((P.ultimos || []).length) html += `<div class="card"><h3>Treinos conferidos</h3>${P.ultimos.map(t => `
      <div class="dz-li"><span>${dataBR(t.dia + "T12:00")} · ${t.minutos} min · ${t.series} séries</span><b class="${t.valido ? "dz-yes" : "dz-no"}">${t.valido ? "✓ valeu" : "✗ não valeu"}</b></div>
      ${t.valido ? "" : `<div class="note dz-why">${t.motivos.map(h).join(" ")}</div>`}`).join("")}</div>`;

    // extrato
    html += `<div class="card"><h3>Extrato</h3>${(P.extrato || []).length ? P.extrato.map(e => `
      <div class="dz-li"><span>${dataBR(e.criado)} · ${h(e.titulo)}</span><b class="${e.fichas < 0 ? "dz-no" : ""}">${e.fichas > 0 ? "+" : ""}${e.fichas}</b></div>`).join("") : '<p class="note">Ainda sem fichas. Complete um desafio do seu grupo para ganhar.</p>'}</div>`;

    box.innerHTML = html;
    // a área do administrador fica no Perfil > Administração
    window.ironmindAdmin?.(!!P.admin);
    const adm = document.getElementById("dz-admin");
    if (adm && P.admin) { adm.innerHTML = `<div class="card dz-admin"><h3>Administração</h3><div id="dz-adm"></div></div>`; renderAdmin(); }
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
    else if (a === "rank") { open[b.dataset.k] = !open[b.dataset.k]; render(); }
    else if (a === "criar") { const n = document.getElementById("dz-nome").value.trim(); if (!n) return say("Escreva o nome do grupo."); run(() => F.grupoCriar(n), "Grupo criado! Agora convide as pessoas."); }
    else if (a === "entrar") { const c = document.getElementById("dz-cod").value.trim(); if (!c) return say("Escreva o código do grupo."); run(() => F.grupoEntrar(c), "Você entrou no grupo!"); }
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
