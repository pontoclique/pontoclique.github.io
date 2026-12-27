import { conectar } from './dados.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dia = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const br = s => s ? s.slice(8) + '/' + s.slice(5, 7) : '';
const hora = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const setHTML = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; return true; } };
const ABAS = { inicio: 'Início', conversa: 'Conversa', pendentes: 'Pendentes', projetos: 'Projetos', ideias: 'Ideias', agenda: 'Agenda' };
const FASES = ['Andando', 'Pausado', 'Terminado'];
const KINDS = ['pessoas', 'mensagens', 'itens', 'projetos', 'ideias'];

$('tabs').innerHTML = Object.entries(ABAS).map(([k, t]) => `<a href="#${k}" data-k="${k}">${t}<span></span></a>`).join('');
$('menu').innerHTML = Object.entries(ABAS).slice(1).map(([k, t]) => `<li><a href="#${k}"><strong>${t}</strong><span data-s="${k}"></span></a></li>`).join('');
let api, eu = null, D = {}, got = {}, offs = [], aba = 'inicio', proj = null, ref = null, edit = null, pop = null, toastT, beat, vistas = null;

/* ---------- pessoas ---------- */
const zero = () => { D = Object.fromEntries(KINDS.map(k => [k, {}])); got = {}; vistas = null; };
zero();
const nome = id => id === 'dois' ? 'Os dois' : D.pessoas[id]?.nome || (id === eu?.uid ? 'Você' : 'Alguém');
const outro = () => Object.keys(D.pessoas).find(id => id !== eu?.uid);
const list = k => Object.entries(D[k]).map(([id, v]) => ({ ...v, id }));
const done = i => !!i.feito;

/* ---------- gravação ---------- */
async function go(op, ...a) {
  try { await api[op](...a); return true; }
  catch (e) { toast(e?.code === 'permission-denied' ? 'Não salvou: sua conta não tem permissão.' : 'Não salvou. Confira a conexão e tente de novo.'); return false; }
}
function toast(t, label, fn) {
  const el = $('toast'), b = el.querySelector('button'); el.querySelector('span').textContent = t;
  b.textContent = label || 'Fechar'; b.onclick = () => { el.hidden = true; fn?.(); };
  el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 6000);
}
const apagar = async (k, id, t) => { const old = D[k][id]; if (await go('del', k, id)) toast(t, 'Desfazer', () => go('put', k, id, old)); };

/* ---------- entrada ---------- */
const ERR = {
  'auth/invalid-credential': 'E-mail ou senha não conferem.', 'auth/wrong-password': 'E-mail ou senha não conferem.', 'auth/user-not-found': 'E-mail ou senha não conferem.',
  'auth/email-already-in-use': 'Esse e-mail já tem conta. Volte e entre com a senha.', 'auth/weak-password': 'Use uma senha maior, com pelo menos 8 caracteres.', 'auth/password-does-not-meet-requirements': 'Use uma senha mais forte.',
  'auth/invalid-email': 'Esse e-mail parece incompleto.', 'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos ou redefina a senha.',
  'auth/network-request-failed': 'Sem conexão com o servidor. Confira a internet.', 'auth/user-disabled': 'Essa conta está desativada.'
};
const lmsg = t => $('l-msg').textContent = t;
$('fl').addEventListener('submit', async e => {
  e.preventDefault(); if (!api) return lmsg('O login ainda não foi configurado.');
  const em = $('l-email').value.trim(), se = $('l-senha').value; nomeNovo = criando ? $('l-nome').value.trim() : '';
  if (criando && !nomeNovo) { $('l-nome').focus(); return lmsg('Escreva seu nome.'); }
  if (criando && se.length < 8) return lmsg(ERR['auth/weak-password']);
  lmsg(criando ? 'Criando sua conta…' : 'Entrando…');
  try { await api[criando ? 'signup' : 'login'](em, se); $('l-senha').value = ''; lmsg(''); }
  catch (x) { lmsg(ERR[x?.code] || 'Não deu pra entrar. Tente de novo.'); const l = $('login'); l.classList.remove('no'); void l.offsetWidth; l.classList.add('no'); }
});
let criando = false;
$('l-modo').addEventListener('click', () => {
  criando = !criando; $('l-nl').hidden = !criando; $('l-reset').hidden = criando; lmsg('');
  $('l-ok').textContent = criando ? 'Criar conta' : 'Entrar'; $('l-modo').textContent = criando ? 'Já tenho conta' : 'Criar minha conta';
  $('l-senha').autocomplete = criando ? 'new-password' : 'current-password'; $(criando ? 'l-nome' : 'l-email').focus();
});
$('l-reset').addEventListener('click', async () => {
  const e = $('l-email').value.trim(); if (!e) { $('l-email').focus(); return lmsg('Escreva seu e-mail acima e clique de novo.'); }
  if (!api) return lmsg('O login ainda não foi configurado.');
  try { await api.reset(e); } catch (x) { if (x?.code !== 'auth/user-not-found') return lmsg(ERR[x?.code] || 'Não deu pra enviar. Tente de novo.'); }
  lmsg('Se esse e-mail tiver conta, o link pra criar outra senha chega nele.');
});
$('sair').addEventListener('click', () => { location.hash = 'inicio'; api.logout(); });

/* Conta criada não dá acesso: só entra quem tem ficha em "membros", e só o dono cria fichas. */
let membro = null, acesso = [], nomeNovo = '';
function fechar() {
  offs.forEach(f => f()); offs = []; clearInterval(beat); zero(); eu = null; membro = null; setHTML($('pedidos'), '');
  $('app').hidden = true; $('login').hidden = false; $('login').classList.remove('go'); document.title = 'PontoClique'; $('toast').hidden = true; if ($('dlg').open) $('dlg').close(); if ($('conf').open) $('conf').close();
}
function entrou(u) {
  acesso.forEach(f => f()); acesso = []; fechar(); $('fl').hidden = !!u; $('espera').hidden = !u; if (!u) return;
  const diz = t => $('e-txt').textContent = t, falha = () => diz('Não deu pra conferir seu acesso. Confira a internet e recarregue a página.');
  diz('Conferindo seu acesso…'); let pedi = false;
  acesso.push(api.doc('membros', u.uid, m => {
    if (m) { const abrir = !membro; membro = m; if (abrir) painel(u); return; }
    if (membro) { fechar(); $('fl').hidden = true; $('espera').hidden = false; }
    if (pedi) return diz('Seu acesso foi retirado.'); pedi = true;
    acesso.push(api.doc('pedidos', u.uid, p => {
      if (membro) return;
      if (p) return diz(p.recusado ? 'Seu pedido de acesso não foi aceito.' : 'Sua conta foi criada e o pedido foi enviado. Assim que for aceito, o painel abre aqui sozinho.');
      api.put('pedidos', u.uid, { nome: nomeNovo || u.email.split('@')[0].slice(0, 60), email: u.email, criado: Date.now() }).catch(falha);
    }, falha));
  }, falha));
}
$('e-sair').addEventListener('click', () => api.logout());
$('pedidos').addEventListener('click', async e => {
  const id = e.target.closest('.pd')?.dataset.id, p = D.pedidos?.[id]; if (!p) return;
  if (e.target.closest('[data-sim]')) { if (await go('put', 'membros', id, { nome: p.nome, desde: Date.now() }) && await go('patch', 'pedidos', id, { aceito: true })) toast(`${p.nome} já pode entrar.`); }
  else if (e.target.closest('[data-nao]')) { if (await go('patch', 'pedidos', id, { recusado: true })) toast('Pedido recusado.', 'Desfazer', () => go('patch', 'pedidos', id, { recusado: false })); }
});
function painel(u) {
  eu = u;
  $('app').hidden = false; $('login').classList.add('go'); setTimeout(() => { if (eu) $('login').hidden = true; }, 820);
  if (membro.dono) offs.push(api.watch('pedidos', d => {
    D.pedidos = d;
    setHTML($('pedidos'), Object.entries(d).filter(([, p]) => !p.aceito && !p.recusado).map(([id, p]) => `<div class="pd" data-id="${esc(id)}"><p><b>${esc(p.nome)}</b> (${esc(p.email)}) pediu pra entrar. Só aceite se você reconhece esse e-mail.</p><button class="btn" data-sim>Aceitar</button><button class="btn" data-nao>Recusar</button></div>`).join(''));
  }, () => {}));
  const slow = setTimeout(() => aviso('Os dados estão demorando pra chegar. A tela atualiza sozinha quando a conexão voltar.'), 10000);
  for (const k of KINDS) offs.push(api.watch(k, d => {
    D[k] = d; got[k] = 1;
    if (KINDS.every(x => got[x])) { clearTimeout(slow); aviso(''); }
    if (k === 'pessoas' && !d[eu.uid]) membro.nome ? go('put', 'pessoas', eu.uid, { nome: membro.nome, visto: Date.now(), lido: 0 }) : perguntarNome();
    if (k === 'mensagens') chegou();
    render();
  }, e => { clearTimeout(slow); aviso(e?.code === 'permission-denied' ? 'Sua conta entrou, mas ainda não foi liberada pra ver o painel.' : 'Não deu pra carregar os dados. Recarregue a página.'); }));
  const vivo = () => { if (!document.hidden && D.pessoas[eu.uid]) api.patch('pessoas', eu.uid, { visto: Date.now() }).catch(() => {}); };
  beat = setInterval(vivo, 60000); setTimeout(vivo, 3000);
  render();
}
const aviso = t => { $('msg').textContent = t; $('msg').hidden = !t; };
function perguntarNome() {
  if ($('dlg').open) return;
  abrir({ k: 'pessoas', id: eu.uid, titulo: 'Como a gente te chama?', campos: [['nome', 'Seu nome', 'text', 'w', true]], base: { visto: Date.now(), lido: 0 }, fixo: true });
}

/* ---------- mensagens ---------- */
const msgs = () => list('mensagens').sort((a, b) => a.criado - b.criado);
const novas = () => msgs().filter(m => m.de !== eu.uid && m.criado > (D.pessoas[eu.uid]?.lido || 0));
function chegou() {
  const ids = new Set(Object.keys(D.mensagens));
  if (vistas) for (const m of msgs()) if (!vistas.has(m.id) && m.de !== eu.uid && (dispatchEvent(new Event('pc-mensagem')), document.hidden || aba !== 'conversa')) {
    if (window.Notification?.permission === 'granted') try { new Notification(nome(m.de), { body: m.texto, tag: m.id }); } catch {}
    if (!document.hidden) toast(`${nome(m.de)}: ${m.texto.slice(0, 80)}`, 'Ver', () => location.hash = 'conversa');
  }
  chegou.antes = vistas; vistas = ids;
}
let lendo = 0;
function ler() {
  const n = novas(); if (aba !== 'conversa' || document.hidden || !n.length || !D.pessoas[eu.uid]) return;
  const t = n[n.length - 1].criado; if (t <= lendo) return; lendo = t;
  api.patch('pessoas', eu.uid, { lido: t, visto: Date.now() }).catch(() => { lendo = 0; });
}
async function enviar() {
  const el = $('m-texto'), texto = el.value.trim(); if (!texto) return;
  const m = { de: eu.uid, texto, criado: Date.now() }; if (ref) m.ref = ref;
  const r = ref; el.value = ''; alto(); citar(null); fundo = true;
  if (!await go('put', 'mensagens', uid(), m)) { el.value = texto; citar(r); alto(); }
}
const alto = () => { const e = $('m-texto'); e.style.height = 'auto'; e.style.height = e.scrollHeight + 4 + 'px'; };
function citar(r) { ref = r; $('ref').hidden = !r; $('ref').firstElementChild.textContent = r ? 'Sobre: ' + r.t : ''; }
const falar = (k, id, t) => { citar({ k, id, t }); location.hash = 'conversa'; setTimeout(() => $('m-texto').focus(), 60); };
$('fm').addEventListener('submit', e => { e.preventDefault(); enviar(); $('m-texto').focus(); });
$('m-texto').addEventListener('input', alto);
$('m-texto').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); enviar(); } });
$('ref-x').addEventListener('click', () => citar(null));
let fundo = true;
$('chat').addEventListener('scroll', () => { const c = $('chat'); fundo = c.scrollHeight - c.scrollTop - c.clientHeight < 80; });
$('chat').addEventListener('click', e => {
  const m = e.target.closest('.m'); if (!m) return;
  if (e.target.closest('[data-rm]')) apagar('mensagens', m.dataset.id, 'Mensagem apagada.');
  if (e.target.closest('.rf')) { const r = D.mensagens[m.dataset.id].ref; if (!D[r.k]?.[r.id]) return toast('Isso já foi apagado.'); if (r.k === 'projetos') location.hash = 'projeto-' + r.id; else editar(r.k, r.id); }
});

/* ---------- desenho ---------- */
function linha(i, comProj = true) {
  const h = iso(new Date()), p = D.projetos[i.projeto]?.nome, bits = [];
  bits.push(esc(nome(i.quem))); if (comProj && p) bits.push(esc(p));
  if (i.data) bits.push(!done(i) && i.data < h ? `<span class="late">atrasado, era ${br(i.data)}</span>` : (i.data === h ? '<b>hoje</b>' : br(i.data)) + (i.hora ? ' às ' + esc(i.hora) : ''));
  return `<li class="it ${done(i) ? 'done' : ''}" data-id="${esc(i.id)}"><button class="dot ${pop === i.id ? 'pop' : ''}" data-dot aria-pressed="${done(i)}" aria-label="${done(i) ? 'Reabrir' : 'Marcar como pronto'}: ${esc(i.titulo)}"></button>
    <div><button class="open" data-open>${esc(i.titulo)}</button><p class="meta">${bits.join(', ')}</p></div><button class="lk" data-falar>Falar sobre</button></li>`;
}
const ordem = (a, b) => (a.data || '9').localeCompare(b.data || '9') || (a.hora || '').localeCompare(b.hora || '') || a.criado - b.criado;
const faltam = n => n === 1 ? 'Falta 1 coisa' : `Faltam ${n} coisas`;
function opts() {
  const o = outro(), q = `<option value="dois">Os dois</option><option value="${esc(eu.uid)}">${esc(nome(eu.uid))}</option>${o ? `<option value="${esc(o)}">${esc(nome(o))}</option>` : ''}`;
  const p = '<option value="">Sem projeto</option>' + list('projetos').filter(x => x.fase !== 'Terminado').sort((a, b) => a.nome.localeCompare(b.nome)).map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('');
  for (const [c, h] of [['.s-quem', q], ['.s-proj', p]]) document.querySelectorAll(c).forEach(s => { const v = s.value; if (setHTML(s, h) && v) { s.value = v; if (s.selectedIndex < 0) s.selectedIndex = 0; } });
}
function render() {
  if (!eu) return;
  const ae = document.activeElement, fid = ae?.closest?.('[data-id]')?.dataset.id, fs = ae?.matches?.('[data-dot]') ? '[data-dot]' : ae?.matches?.('[data-bora]') ? '[data-bora]' : '[data-open]';
  opts();
  const its = list('itens').sort(ordem), ab = its.filter(i => !done(i)), nv = novas().length, o = outro();
  const n = { conversa: nv, pendentes: ab.filter(i => i.quem === eu.uid || i.quem === 'dois').length };
  for (const a of $('tabs').children) { const k = a.dataset.k; k === aba ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); setHTML(a.lastElementChild, n[k] ? `<b aria-label="${n[k]} ${k === 'conversa' ? 'novas' : 'abertas'}">${n[k]}</b>` : ''); }
  document.title = (nv ? `(${nv}) ` : '') + 'PontoClique';
  const pv = o && D.pessoas[o].visto || 0, on = Date.now() - pv < 130000;
  $('outro').className = on ? 'on' : ''; $('outro').textContent = !o ? 'Falta uma pessoa entrar' : on ? `${nome(o)} está aqui` : `${nome(o)} ${pv ? `visto ${iso(new Date(pv)) === iso(new Date()) ? 'às' : br(iso(new Date(pv))) + ' às'} ${hora(pv)}` : 'ainda não entrou'}`;
  $('eu').textContent = `Você é ${nome(eu.uid)}`; $('avisar').hidden = !window.Notification || Notification.permission !== 'default';
  for (const k in ABAS) $('v-' + k).hidden = k !== aba;

  if (aba === 'inicio') {
    const h = iso(new Date()), hr = new Date().getHours(), eunome = D.pessoas[eu.uid]?.nome || membro?.nome || '';
    $('ini-oi').textContent = (hr < 5 || hr >= 18 ? 'Boa noite' : hr < 12 ? 'Bom dia' : 'Boa tarde') + (eunome ? ', ' + eunome.split(' ')[0] : '');
    const meus = ab.filter(i => i.quem === eu.uid || i.quem === 'dois'), tarde = meus.filter(i => i.data && i.data < h).length, ult = msgs().pop();
    const pj = list('projetos').filter(p => p.fase === 'Andando').length, np = list('projetos').length, id = list('ideias'), falta = id.filter(i => !i.bora?.[eu.uid]).length, prox = ab.find(i => i.data >= h);
    const s = {
      conversa: [got.mensagens, nv ? (nv === 1 ? '1 mensagem nova' : `${nv} mensagens novas`) : ult ? `${ult.de === eu.uid ? 'Você' : nome(ult.de)}: ${ult.texto}` : 'Nenhuma mensagem ainda', nv],
      pendentes: [got.itens, meus.length ? `${faltam(meus.length)} com você${tarde ? `, ${tarde} ${tarde === 1 ? 'atrasada' : 'atrasadas'}` : ''}` : 'Nada pendente com você', tarde],
      projetos: [got.projetos, pj ? `${pj} andando` : np ? 'Nenhum andando agora' : 'Nenhum projeto ainda'],
      ideias: [got.ideias, falta ? `${falta} esperando seu “Bora”` : id.length ? (id.length === 1 ? '1 ideia guardada' : `${id.length} ideias guardadas`) : 'Nenhuma ideia ainda', falta],
      agenda: [got.itens, prox ? `${prox.data === h ? 'Hoje' : br(prox.data)}${prox.hora ? ' às ' + prox.hora : ''}: ${prox.titulo}` : 'Nada marcado', prox?.data === h]
    };
    for (const el of $('menu').querySelectorAll('[data-s]')) { const [ok, t, forte] = s[el.dataset.s]; el.textContent = ok ? t : ''; el.className = forte ? 'f' : ''; }
    $('ini-prox').hidden = !meus.length; setHTML($('ini-itens'), meus.slice(0, 3).map(i => linha(i)).join(''));
  }
  if (aba === 'conversa') {
    let d = ''; const ls = o && D.pessoas[o].lido || 0, ms = msgs(), h = ms.map(m => {
      const k = iso(new Date(m.criado)), sep = k !== d ? `<li class="dia">${k === iso(new Date()) ? 'Hoje' : br(k)}</li>` : ''; d = k; const meu = m.de === eu.uid;
      return `${sep}<li class="m ${meu ? 'eu' : ''} ${chegou.antes && !chegou.antes.has(m.id) ? 'nova' : ''}" data-id="${esc(m.id)}">${m.ref ? `<button class="rf">Sobre: ${esc(m.ref.t)}</button>` : ''}<span class="pre">${esc(m.texto)}</span><small>${meu ? '<button data-rm>Apagar</button>' : ''}<span>${hora(m.criado)}${meu && m.criado <= ls ? ', visto' : ''}</span></small></li>`;
    }).join('') || '<li class="none">Nenhuma mensagem ainda. Escreva a primeira, ou use “Falar sobre” em qualquer tarefa, projeto ou ideia.</li>';
    if (setHTML($('chat'), h) && fundo) $('chat').scrollTop = 1e9;
    ler();
  }
  if (aba === 'pendentes') {
    const g = [[eu.uid, 'Com você'], ['dois', 'Com os dois'], ...(o ? [[o, 'Com ' + nome(o)]] : [])], pr = its.filter(done).sort((a, b) => b.feito - a.feito), aberto = $('pend').querySelector('details')?.open;
    if (setHTML($('pend'), g.map(([q, t]) => { const x = ab.filter(i => i.quem === q); return x.length ? `<div class="grp"><h2>${esc(t)}</h2><ul>${x.map(i => linha(i)).join('')}</ul></div>` : ''; }).join('') + (ab.length ? '' : '<p class="none">Nada pendente. Escreva acima o que falta e escolha com quem fica.</p>') +
      (pr.length ? `<details><summary>${pr.length === 1 ? '1 pronta' : pr.length + ' prontas'}</summary><ul>${pr.slice(0, 40).map(i => linha(i)).join('')}</ul></details>` : '')) && aberto) { const x = $('pend').querySelector('details'); if (x) x.open = true; }
  }
  if (aba === 'projetos') {
    if (proj && !D.projetos[proj] && got.projetos) proj = null;
    const um = proj && D.projetos[proj]; $('pr-lista').hidden = !!um; $('pr-um').hidden = !um;
    if (um) {
      const x = its.filter(i => i.projeto === proj), a = x.filter(i => !done(i));
      $('pr-nome').textContent = um.nome; $('pr-obj').textContent = um.objetivo || ''; $('pr-fase').textContent = `${um.fase || 'Andando'}. ${a.length ? faltam(a.length) + '.' : x.length ? 'Tudo pronto.' : 'Sem tarefas ainda.'}`;
      setHTML($('pr-itens'), [...a, ...x.filter(done)].map(i => linha(i, false)).join(''));
    } else setHTML($('projs'), list('projetos').sort((a, b) => FASES.indexOf(a.fase) - FASES.indexOf(b.fase) || a.nome.localeCompare(b.nome)).map(p => {
      const x = its.filter(i => i.projeto === p.id), a = x.filter(i => !done(i));
      return `<div class="pw"><button class="pj" data-id="${esc(p.id)}" data-open><strong>${esc(p.nome)}</strong><span><span class="tr" aria-hidden="true">${[...x].sort((m, k) => done(k) - done(m)).slice(0, 40).map(i => `<i class="${done(i) ? 'd' : ''}"></i>`).join('')}</span>${p.fase !== 'Andando' ? esc(p.fase) + '. ' : ''}${a.length ? `${faltam(a.length)}. Próxima: ${esc(a[0].titulo)}` : x.length ? 'Tudo pronto' : 'Sem tarefas ainda'}</span></button><button class="lx" data-lixo="${esc(p.id)}" aria-label="Excluir ${esc(p.nome)}" title="Excluir projeto"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg></button></div>`;
    }).join('') || '<p class="none">Nenhum projeto ainda. Crie o primeiro: um cliente, um conteúdo ou algo da própria PontoClique.</p>');
  }
  if (aba === 'ideias') setHTML($('ideias'), list('ideias').sort((a, b) => b.criado - a.criado).map(i => {
    const b = Object.keys(i.bora || {}).filter(u => i.bora[u]), eub = b.includes(eu.uid), both = b.length > 1;
    return `<li class="idea ${both ? 'both' : ''}" data-id="${esc(i.id)}"><button class="open" data-open>${esc(i.titulo)}</button>${i.nota ? `<p class="pre">${esc(i.nota)}</p>` : ''}
      <p class="meta">De ${esc(nome(i.de))}. ${both ? 'Os dois toparam.' : b.length ? esc(nome(b[0])) + ' topou.' : 'Ninguém topou ainda.'}</p>
      <div class="acts">${both ? '<button class="btn" data-virar>Virar projeto</button>' : `<button class="btn" data-bora aria-pressed="${eub}">${eub ? 'Topei' : 'Bora'}</button>`}<button class="lk" data-falar>Falar sobre</button></div></li>`;
  }).join('') || '<li class="none">Nenhuma ideia guardada. Quando os dois clicarem em “Bora”, ela pode virar projeto.</li>');
  if (aba === 'agenda') {
    const h = iso(new Date()), x = its.filter(i => i.data && (i.data >= h || !done(i))), dias = [...new Set(x.map(i => i.data))].sort();
    setHTML($('agenda'), dias.map(k => { const d = dia(k); return `<div class="day ${k === h ? 'today' : ''}"><h2>${br(k)}<small>${k === h ? 'Hoje' : k < h ? 'Atrasado' : d.toLocaleDateString('pt-BR', { weekday: 'long' })}</small></h2><ul>${x.filter(i => i.data === k).map(i => linha(i)).join('')}</ul></div>`; }).join('') || '<p class="none">Nada marcado. Tarefas com dia também aparecem aqui.</p>');
  }
  pop = null;
  if (fid && !document.contains(ae)) document.querySelector(`.v:not([hidden]) [data-id="${CSS.escape(fid)}"] ${fs}`)?.focus({ preventScroll: true });
}

/* ---------- ações ---------- */
const novo = (titulo, quem, x = {}) => go('put', 'itens', uid(), { titulo, quem, projeto: '', data: '', hora: '', nota: '', feito: 0, criado: Date.now(), de: eu.uid, ...x });
const form = (id, f) => $(id).addEventListener('submit', async e => { e.preventDefault(); const t = $(id).querySelector('input'), v = t.value.trim(); if (v && await f(v)) { t.value = ''; t.focus(); } });
form('fp', v => novo(v, $('p-quem').value, { projeto: $('p-proj').value }));
form('fpp', v => novo(v, $('pp-quem').value, { projeto: proj }));
form('fa', v => novo(v, $('a-quem').value, { data: $('a-data').value, hora: $('a-hora').value }));
form('fi', v => go('put', 'ideias', uid(), { titulo: v, nota: '', de: eu.uid, criado: Date.now(), bora: { [eu.uid]: true } }));
document.querySelector('main').addEventListener('click', e => {
  const t = e.target, li = t.closest('.it'), id = li?.dataset.id, i = D.itens[id];
  if (!i) return;
  if (t.closest('[data-dot]')) { if (!done(i)) pop = id; go('patch', 'itens', id, { feito: done(i) ? 0 : Date.now() }); }
  else if (t.closest('[data-open]')) editar('itens', id);
  else if (t.closest('[data-falar]')) falar('itens', id, i.titulo);
});
$('ideias').addEventListener('click', async e => {
  const id = e.target.closest('.idea')?.dataset.id, i = D.ideias[id], t = e.target; if (!i) return;
  if (t.closest('[data-bora]')) go('patch', 'ideias', id, { bora: { ...i.bora, [eu.uid]: !i.bora?.[eu.uid] } });
  else if (t.closest('[data-virar]')) { const p = uid(); if (await go('put', 'projetos', p, { nome: i.titulo, fase: 'Andando', objetivo: i.nota || '', criado: Date.now(), de: eu.uid }) && await go('del', 'ideias', id)) location.hash = 'projeto-' + p; }
  else if (t.closest('[data-falar]')) falar('ideias', id, i.titulo);
  else if (t.closest('[data-open]')) editar('ideias', id);
});
$('projs').addEventListener('click', e => { const lx = e.target.closest('[data-lixo]'); if (lx) return excluirProjeto(lx.dataset.lixo); const id = e.target.closest('.pj')?.dataset.id; if (id) location.hash = 'projeto-' + id; });
$('pr-volta').addEventListener('click', () => location.hash = 'projetos');
$('pr-novo').addEventListener('click', () => editar('projetos', null));
$('pr-edit').addEventListener('click', () => editar('projetos', proj));
$('pr-falar').addEventListener('click', () => falar('projetos', proj, D.projetos[proj].nome));
$('avisar').addEventListener('click', async () => { try { await Notification.requestPermission(); } catch {} render(); });

/* ---------- janela de edição ---------- */
function editar(k, id) {
  const quem = $('p-quem').innerHTML, pr = '<option value="">Sem projeto</option>' + list('projetos').map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('');
  abrir({ k, id, ...{
    itens: { titulo: 'Editar tarefa', campos: [['titulo', 'O que é', 'text', 'w', true], ['quem', 'Quem faz', quem], ['projeto', 'Projeto', pr], ['data', 'Dia', 'date'], ['hora', 'Hora', 'time'], ['nota', 'Anotações', 'area', 'w']] },
    projetos: { titulo: id ? 'Editar projeto' : 'Novo projeto', campos: [['nome', 'Nome', 'text', 'w', true], ['fase', 'Fase', FASES.map(f => `<option>${f}</option>`).join('')], ['objetivo', 'Onde a gente quer chegar', 'area', 'w']], base: { criado: Date.now(), de: eu.uid } },
    ideias: { titulo: 'Editar ideia', campos: [['titulo', 'Ideia', 'text', 'w', true], ['nota', 'Detalhes', 'area', 'w']] }
  }[k] });
}
function abrir(o) {
  edit = o; const v = D[o.k][o.id] || {}; $('dh').textContent = o.titulo;
  $('campos').innerHTML = o.campos.map(([n, l, t, w, r]) => `<label class="${w || ''}">${l}${t === 'area' ? `<textarea name="${n}" rows="4" maxlength="5000"></textarea>` : t.startsWith('<') ? `<select name="${n}">${t}</select>` : `<input name="${n}" type="${t}" maxlength="200" ${r ? 'required' : ''}>`}</label>`).join('');
  for (const [n] of o.campos) { const el = $('fd').elements[n]; if (v[n] != null) el.value = v[n]; if (el.tagName === 'SELECT' && el.selectedIndex < 0) el.selectedIndex = 0; }
  $('fd').querySelector('[data-del]').hidden = !D[o.k][o.id] || o.fixo; $('fd').querySelector('[data-x]').hidden = !!o.fixo; $('dlg').showModal();
}
$('dlg').addEventListener('cancel', e => { if (edit?.fixo) e.preventDefault(); });
$('fd').addEventListener('submit', async e => {
  e.preventDefault(); const o = edit, v = Object.fromEntries([...new FormData($('fd'))].map(([k, x]) => [k, x.trim()])); if (o.campos.some(c => c[4] && !v[c[0]])) return;
  const id = o.id || uid(), novoDoc = !D[o.k][id];
  if (await go('patch', o.k, id, novoDoc ? { ...o.base, ...v } : v)) { $('dlg').close(); if (o.k === 'projetos' && novoDoc) location.hash = 'projeto-' + id; }
});
$('dlg').addEventListener('click', e => {
  if (e.target.closest('[data-x]')) $('dlg').close();
  if (!e.target.closest('[data-del]')) return;
  const { k, id } = edit; $('dlg').close();
  if (k === 'projetos') return excluirProjeto(id);
  apagar(k, id, { itens: 'Tarefa excluída.', projetos: 'Projeto excluído.', ideias: 'Ideia excluída.' }[k]);
});

/* ---------- excluir projeto, com as tarefas dele ---------- */
function excluirProjeto(id) {
  const p = D.projetos[id]; if (!p) return;
  const n = list('itens').filter(i => i.projeto === id).length, c = $('conf');
  $('cf-t').textContent = `Excluir ${p.nome}?`;
  $('cf-p').textContent = (n ? (n === 1 ? 'A tarefa dele também será excluída' : `As ${n} tarefas dele também serão excluídas`) + ', para vocês dois. ' : 'Ele some para vocês dois. ') + 'Logo depois ainda dá para desfazer.';
  c.returnValue = ''; c.onclose = async () => {
    if (c.returnValue !== 'sim' || !D.projetos[id]) return;
    const dados = D.projetos[id], its = Object.entries(D.itens).filter(([, i]) => i.projeto === id), feitos = [];
    const voltar = async () => { if (!await go('put', 'projetos', id, dados)) return; for (const [k, i] of feitos) if (!await go('put', 'itens', k, i)) return; };
    for (const [k, i] of its) { if (!await go('del', 'itens', k)) { for (const [a, b] of feitos) await go('put', 'itens', a, b); return; } feitos.push([k, i]); }
    if (!await go('del', 'projetos', id)) { for (const [a, b] of feitos) await go('put', 'itens', a, b); return; }
    if (location.hash === '#projeto-' + id) location.hash = 'projetos';
    toast(`Projeto ${dados.nome} excluído.`, 'Desfazer', voltar);
  };
  c.showModal();
}
$('pr-excluir').addEventListener('click', () => excluirProjeto(proj));

/* ---------- endereço ---------- */
function rota() {
  const h = location.hash.slice(1); proj = h.startsWith('projeto-') ? h.slice(8) : null; const antes = aba;
  aba = proj ? 'projetos' : ABAS[h] ? h : 'inicio'; if (aba === 'conversa' && antes !== aba) { fundo = true; $('chat')._h = null; }
  render(); $('tabs').querySelector('[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (antes !== aba && aba !== 'conversa') $('v-' + aba).scrollTop = 0;
}
addEventListener('hashchange', rota); document.addEventListener('visibilitychange', () => eu && render()); setInterval(() => eu && render(), 30000);

rota();
try {
  api = await conectar();
  if (!api) lmsg('O login ainda não foi configurado.');
  else { if (api.teste) lmsg('Modo de teste, só neste computador.'); api.onUser(entrou); }
} catch { lmsg('Não deu pra falar com o servidor. Confira a internet e recarregue.'); }
