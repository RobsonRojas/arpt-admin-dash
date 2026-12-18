// Editor de textos do template (personalizar-textos-do-template-da-loja): funções puras. O servidor sanitiza e valida de novo.
// Um "campo" é um texto editável em texto puro. A chave é um caminho estável: `<local>:<bloco>:<campo>`, com local = `blocos`,
// `paginas.<slug>`, `menu`, `rodape`, `seo`.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** HTML simples que o editor representa: `<h2>título</h2><p>corpo</p>`, só o parágrafo ou só o título. Outro HTML é "avançado" (null). */
export function parseSimpleHtml(html) {
  const s = String(html ?? '').trim();
  let m = /^<h2>([^<]*)<\/h2><p>([^<]*)<\/p>$/.exec(s);
  if (m) return { titulo: unesc(m[1]), corpo: unesc(m[2]) };
  m = /^<p>([^<]*)<\/p>$/.exec(s);
  if (m) return { titulo: '', corpo: unesc(m[1]) };
  m = /^<h2>([^<]*)<\/h2>$/.exec(s);
  if (m) return { titulo: unesc(m[1]), corpo: '' };
  return null;
}
export const buildSimpleHtml = ({ titulo, corpo }) => `${titulo ? `<h2>${esc(titulo)}</h2>` : ''}<p>${esc(corpo ?? '')}</p>`;

const clone = (x) => JSON.parse(JSON.stringify(x ?? null));
const TEXT_FIELDS = {
  hero: ['titulo', 'subtitulo', 'botao_texto'],
  produtos_destaque: ['titulo'],
  contato: ['texto'],
  newsletter: ['titulo', 'texto'],
};

/**
 * Percorre o conteúdo e chama `visit` com cada campo: `{ key, secao, bloco, campo, tipo, kind, value, exemplo, advanced, set }`.
 * `set` altera o próprio conteúdo recebido (clone antes, se precisar preservar).
 */
function walk(content, visit) {
  const emit = (o) => visit({ advanced: false, exemplo: false, kind: 'text', ...o });
  const blocos = (local, secao, list) => (list ?? []).forEach((b) => {
    const base = { secao, bloco: `${local}:${b.id}`, tipo: b.tipo, exemplo: !!b.exemplo, blockRef: b };
    const field = (campo, kind = 'text') => emit({ ...base, key: `${local}:${b.id}:${campo}`, campo, kind, value: b[campo] ?? '', set: (v) => { b[campo] = v; } });
    for (const campo of TEXT_FIELDS[b.tipo] ?? []) if (b[campo] !== undefined) field(campo, campo === 'texto' ? 'long' : 'text');
    if (b.tipo === 'texto') {
      const p = parseSimpleHtml(b.html);
      if (!p) { emit({ ...base, key: `${local}:${b.id}:html`, campo: 'html', value: b.html ?? '', advanced: true }); return; }
      const setPart = (parte) => (v) => { b.html = buildSimpleHtml({ ...parseSimpleHtml(b.html), [parte]: v }); };
      emit({ ...base, key: `${local}:${b.id}:titulo`, campo: 'titulo', value: p.titulo, set: setPart('titulo') });
      emit({ ...base, key: `${local}:${b.id}:corpo`, campo: 'corpo', kind: 'long', value: p.corpo, set: setPart('corpo') });
    }
    if (b.tipo === 'faq' || b.tipo === 'depoimentos') {
      (b.itens ?? []).forEach((it, i) => {
        const campos = b.tipo === 'faq' ? [['pergunta', 'text'], ['resposta', 'long']] : [['nome', 'text'], ['texto', 'long']];
        for (const [campo, kind] of campos) {
          if (campo === 'resposta') {
            const p = parseSimpleHtml(it[campo]) ?? (/[<>]/.test(it[campo] ?? '') ? null : { corpo: it[campo] ?? '' });
            if (!p || p.titulo) { emit({ ...base, key: `${local}:${b.id}:itens.${i}.${campo}`, campo, value: it[campo] ?? '', advanced: true }); continue; }
            emit({ ...base, key: `${local}:${b.id}:itens.${i}.${campo}`, campo, kind, value: p.corpo, set: (v) => { it[campo] = `<p>${esc(v)}</p>`; } });
          } else emit({ ...base, key: `${local}:${b.id}:itens.${i}.${campo}`, campo, kind, value: it[campo] ?? '', set: (v) => { it[campo] = v; } });
        }
      });
    }
  });
  blocos('blocos', 'inicio', content?.blocos);
  for (const [slug, p] of Object.entries(content?.paginas ?? {})) {
    if (p?.titulo !== undefined) emit({ key: `paginas.${slug}::titulo`, secao: `pagina:${slug}`, bloco: `paginas.${slug}`, campo: 'titulo', value: p.titulo, set: (v) => { p.titulo = v; } });
    blocos(`paginas.${slug}`, `pagina:${slug}`, p?.blocos);
  }
  (content?.menu ?? []).forEach((m, i) => emit({ key: `menu:${i}:rotulo`, secao: 'menu', bloco: `menu:${i}`, campo: 'rotulo', value: m.rotulo ?? '', set: (v) => { m.rotulo = v; } }));
  if (content?.rodape?.texto !== undefined) emit({ key: 'rodape::texto', secao: 'rodape', bloco: 'rodape', campo: 'texto', kind: 'long', value: content.rodape.texto, set: (v) => { content.rodape.texto = v; } });
  for (const campo of ['titulo', 'descricao']) {
    if (content?.seo?.[campo] !== undefined) emit({ key: `seo::${campo}`, secao: 'seo', bloco: 'seo', campo, kind: campo === 'descricao' ? 'long' : 'text', value: content.seo[campo], set: (v) => { content.seo[campo] = v; } });
  }
}

/** Campos do conteúdo, sem as referências internas. */
export function flatten(content) {
  const out = [];
  walk(content, ({ set: _s, blockRef: _b, ...f }) => out.push(f));
  return out;
}

/** Agrupa os campos por seção, na ordem em que aparecem. */
export function groupBySection(fields) {
  const m = new Map();
  fields.forEach((f) => m.set(f.secao, [...(m.get(f.secao) ?? []), f]));
  return [...m.entries()].map(([secao, campos]) => ({ secao, campos }));
}

/** Conteúdo novo com os valores editados (`{ chave: texto }`). Campos avançados e chaves desconhecidas são ignorados. */
export function applyValues(content, edits) {
  const next = clone(content) ?? {};
  walk(next, (f) => { if (!f.advanced && f.set && Object.prototype.hasOwnProperty.call(edits, f.key)) f.set(edits[f.key]); });
  return next;
}

/** Quantidade de blocos ainda com a marca de texto de exemplo. */
export function exampleCount(content) {
  const blocos = new Set();
  walk(content, (f) => { if (f.exemplo) blocos.add(f.bloco); });
  return blocos.size;
}

/**
 * Restaura os campos `keys` (ou todos) ao texto do conteúdo original. O bloco cujos campos ficam todos iguais ao original passa a ter
 * a marca de exemplo do original: os templates atuais têm texto pronto e não levam a marca, então restaurar um bloco de uma loja
 * antiga (que ainda tinha a marca) a remove.
 */
export function restore(content, original, keys) {
  const orig = new Map(flatten(original).map((f) => [f.key, f]));
  const edits = {};
  for (const f of flatten(content)) {
    const o = orig.get(f.key);
    if (!f.advanced && o && !o.advanced && (!keys || keys.includes(f.key))) edits[f.key] = o.value;
  }
  const next = applyValues(content, edits);
  const origMarcado = new Set(flatten(original).filter((f) => f.exemplo).map((f) => f.bloco));
  const iguais = new Map();
  walk(next, (f) => {
    const o = orig.get(f.key);
    iguais.set(f.bloco, (iguais.get(f.bloco) ?? true) && !!o && o.value === f.value);
    if (f.blockRef) iguais.set(`${f.bloco}#ref`, f.blockRef);
  });
  for (const [bloco, ok] of iguais) {
    if (bloco.endsWith('#ref')) continue;
    const ref = iguais.get(`${bloco}#ref`);
    if (ok && ref) {
      if (origMarcado.has(bloco)) ref.exemplo = true;
      else delete ref.exemplo;
    }
  }
  return next;
}

/** Idiomas da loja e o padrão, como o servidor os entende. */
export function languagesOf(config) {
  const idiomas = Array.isArray(config?.idiomas) && config.idiomas.length ? config.idiomas : ['pt'];
  return { idiomas, padrao: config?.idioma_padrao ?? idiomas[0] };
}

const SECOES = ['blocos', 'paginas', 'menu', 'rodape', 'seo'];
/** Conteúdo de um idioma do rascunho: o base (idioma padrão) ou `traducoes.<idioma>`. */
export function contentOf(config, idioma) {
  const { padrao } = languagesOf(config);
  if (idioma !== padrao) return config?.traducoes?.[idioma] ?? {};
  return Object.fromEntries(SECOES.filter((s) => config?.[s] !== undefined).map((s) => [s, config[s]]));
}

/** Corpo do PUT do rascunho que grava o conteúdo editado de um idioma. */
export function draftPatch(config, idioma, content) {
  const { padrao } = languagesOf(config);
  if (idioma === padrao) return Object.fromEntries(SECOES.filter((s) => content?.[s] !== undefined).map((s) => [s, content[s]]));
  return { traducoes: { ...(config?.traducoes ?? {}), [idioma]: content } };
}
