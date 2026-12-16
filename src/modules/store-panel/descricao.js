// Descrição da loja e textos gerados a partir dela (textos-da-loja-gerados-por-ia): funções puras do painel.
// O servidor valida, sanitiza e grava de novo. Mesmo modelo de itens do Painel do Vendedor(a) no manejo-app.

export const DESCRIPTION_MIN = 3;
export const DESCRIPTION_MAX = 1000;
export const SECTION_ORDER = ['blocos', 'sobre', 'paginas', 'menu', 'rodape', 'seo', 'rotulo', 'aviso_cookies'];

export const descriptionValid = (s) => { const n = String(s ?? '').trim().length; return n >= DESCRIPTION_MIN && n <= DESCRIPTION_MAX; };

/** A descrição mudou depois da geração: o aceite fica bloqueado até gerar de novo. */
export function proposalOutdated(proposal, currentVersion) {
  if (!proposal) return false;
  const atual = currentVersion ?? proposal.descricao_versao_atual ?? null;
  return atual !== null && atual !== undefined && atual !== proposal.descricao_versao;
}

const clean = (s) => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const cut = (s, n = 160) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function draftContent(draft, lang) {
  const padrao = draft?.idioma_padrao ?? (Array.isArray(draft?.idiomas) && draft.idiomas.length ? draft.idiomas[0] : 'pt');
  return lang === padrao ? (draft ?? {}) : (draft?.traducoes?.[lang] ?? {});
}

function summary(alvo, c) {
  switch (alvo) {
    case 'blocos': return cut((c?.blocos ?? []).map((b) => clean(b?.titulo ?? b?.html ?? b?.id)).filter(Boolean).join(' · '));
    case 'sobre': return cut(clean(c?.sobre));
    case 'paginas': return cut(Object.values(c?.paginas ?? {}).map((p) => clean(p?.titulo)).filter(Boolean).join(' · '));
    case 'menu': return cut((c?.menu ?? []).map((m) => clean(m?.rotulo)).filter(Boolean).join(' · '));
    case 'rodape': return cut(clean(c?.rodape?.texto));
    case 'seo': return cut([clean(c?.seo?.titulo), clean(c?.seo?.descricao)].filter(Boolean).join(' — '));
    default: return '';
  }
}

const aboutCurrent = (c) => { const b = (c?.blocos ?? []).find((x) => x?.id === 'sobre-a-loja'); return b ? cut(clean(b.html)) : ''; };

/** Itens revisáveis da proposta, por idioma e seção, com o texto atual do rascunho ao lado. */
export function reviewItems(proposal, draft) {
  const items = [];
  const padrao = draft?.idioma_padrao ?? 'pt';
  for (const lang of proposal?.idiomas ?? []) {
    const novo = proposal.conteudo?.[lang];
    if (!novo) continue;
    const atualC = draftContent(draft, lang);
    for (const alvo of ['blocos', 'sobre', 'paginas', 'menu', 'rodape', 'seo']) {
      const proposto = alvo === 'sobre' ? cut(clean(novo.sobre)) : summary(alvo, novo);
      if (!proposto) continue;
      items.push({ id: `${lang}:${alvo}`, alvo, idioma: lang, proposto, atual: alvo === 'sobre' ? aboutCurrent(atualC) : summary(alvo, atualC), preSugestao: false, aplicavel: true });
    }
    const rotulosAtuais = draft?.textos?.[lang] ?? {};
    for (const [chave, valor] of Object.entries(novo.textos ?? {})) {
      if (!valor) continue;
      const pre = (proposal.pre_sugestoes ?? []).find((s) => s.alvo === 'rotulo' && s.idioma === lang && s.chave === chave);
      const atual = String(rotulosAtuais[chave] ?? '');
      items.push({ id: `${lang}:rotulo:${chave}`, alvo: 'rotulo', chave, idioma: lang, proposto: valor, atual, preSugestao: true, aplicavel: pre ? pre.aplicavel : !atual.trim() });
    }
    const cookie = (proposal.pre_sugestoes ?? []).find((s) => s.alvo === 'aviso_cookies' && s.idioma === lang);
    if (cookie) {
      const atual = lang === padrao ? draft?.tracking?.aviso_cookies : draft?.traducoes?.[lang]?.tracking?.aviso_cookies;
      items.push({ id: `${lang}:aviso_cookies`, alvo: 'aviso_cookies', idioma: lang, proposto: cookie.valor, atual: String(atual ?? ''), preSugestao: true, aplicavel: cookie.aplicavel });
    }
  }
  return items;
}

/** Marcados de saída: tudo o que entra sem sobrescrever texto do dono. Campo já escrito fica desmarcado. */
export const initialSelection = (items) => items.filter((i) => i.aplicavel).map((i) => i.id);

/** Corpo do aceite com todos os itens, `aceitar` só nos marcados. `null` se nada foi marcado. */
export function acceptTextsBody(proposalId, items, selected) {
  const sel = new Set(selected);
  if (!proposalId || !items.some((i) => sel.has(i.id))) return null;
  return { proposta_id: proposalId, itens: items.map((i) => ({ alvo: i.alvo, ...(i.chave ? { chave: i.chave } : {}), idioma: i.idioma, aceitar: sel.has(i.id) })) };
}

export const groupItems = (items, lang) => SECTION_ORDER
  .map((alvo) => ({ alvo, itens: items.filter((i) => i.idioma === lang && i.alvo === alvo) }))
  .filter((g) => g.itens.length > 0);
