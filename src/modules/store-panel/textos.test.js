import { describe, expect, it } from 'vitest';
import { applyValues, contentOf, draftPatch, exampleCount, flatten, groupBySection, parseSimpleHtml, restore } from './textos';

const orig = () => ({
  blocos: [
    { id: 'hero', tipo: 'hero', titulo: 'Origem', subtitulo: 'Conte aqui', botao_texto: 'Ver', exemplo: true },
    { id: 'sobre', tipo: 'texto', html: '<h2>De onde vem</h2><p>Descreva aqui.</p>', exemplo: true },
    { id: 'rico', tipo: 'texto', html: '<ul><li>a</li></ul>' },
    { id: 'faq', tipo: 'faq', itens: [{ pergunta: 'P?', resposta: '<p>R</p>' }] },
  ],
  paginas: { sobre: { titulo: 'Sobre', blocos: [{ id: 'c', tipo: 'contato', texto: 'Fale', exemplo: true }] } },
  menu: [{ rotulo: 'Início', link: '/' }],
  rodape: { texto: 'Rodapé' },
  seo: { titulo: 'Loja', descricao: 'Desc' },
});

describe('textos', () => {
  it('bloco de texto vira título e parágrafo; HTML avançado fica só leitura', () => {
    const f = flatten(orig());
    expect(f.find((x) => x.key === 'blocos:sobre:titulo').value).toBe('De onde vem');
    expect(f.find((x) => x.key === 'blocos:sobre:corpo').value).toBe('Descreva aqui.');
    expect(f.find((x) => x.key === 'blocos:rico:html').advanced).toBe(true);
    expect(parseSimpleHtml('<p>a <a href="x">b</a></p>')).toBeNull();
  });
  it('agrupa por seção', () => {
    expect(groupBySection(flatten(orig())).map((g) => g.secao)).toEqual(['inicio', 'pagina:sobre', 'menu', 'rodape', 'seo']);
  });
  it('editar escapa o texto e preserva o resto (round-trip sem perda)', () => {
    const c = orig();
    expect(applyValues(c, {})).toEqual(c);
    const n = applyValues(c, { 'blocos:sobre:corpo': 'a <script> & b', 'rodape::texto': 'Novo', 'blocos:rico:html': 'x' });
    expect(n.blocos[1].html).toBe('<h2>De onde vem</h2><p>a &lt;script&gt; &amp; b</p>');
    expect(n.rodape.texto).toBe('Novo');
    expect(n.blocos[2]).toEqual(c.blocos[2]);
    expect(c.rodape.texto).toBe('Rodapé');
    expect(flatten(n).find((x) => x.key === 'blocos:sobre:corpo').value).toBe('a <script> & b');
  });
  it('conta blocos de exemplo e restaura campo, remarcando quando o bloco volta ao original', () => {
    const o = orig();
    expect(exampleCount(o)).toBe(3);
    const editado = applyValues(o, { 'blocos:hero:titulo': 'Meu' });
    editado.blocos[0].exemplo = undefined;
    const r = restore(editado, o, ['blocos:hero:titulo']);
    expect(r.blocos[0]).toMatchObject({ titulo: 'Origem', exemplo: true });
    const parcial = restore(applyValues(o, { 'blocos:hero:titulo': 'A', 'blocos:hero:subtitulo': 'B' }), o, ['blocos:hero:titulo']);
    expect(parcial.blocos[0].subtitulo).toBe('B');
  });
  it('idiomas: base no padrão, traducoes nos outros', () => {
    const cfg = { idiomas: ['pt', 'en'], idioma_padrao: 'pt', ...orig(), traducoes: { en: { rodape: { texto: 'Foot' } } } };
    expect(contentOf(cfg, 'en')).toEqual({ rodape: { texto: 'Foot' } });
    expect(Object.keys(contentOf(cfg, 'pt'))).toContain('blocos');
    const en = applyValues(contentOf(cfg, 'en'), { 'rodape::texto': 'X' });
    expect(draftPatch(cfg, 'en', en).traducoes.en.rodape.texto).toBe('X');
    expect(draftPatch(cfg, 'pt', contentOf(cfg, 'pt')).traducoes).toBeUndefined();
  });

  it('restaurar um bloco de loja antiga (com a marca) para o texto pronto do template remove a marca', () => {
    const antigo = { blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Produtos', subtitulo: 'Escreva aqui uma frase.', exemplo: true }], menu: [] };
    const pronto = { blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Produtos', subtitulo: 'Conheça a nossa seleção.' }], menu: [] };
    const r = restore(antigo, pronto, null);
    expect(r.blocos[0].subtitulo).toBe('Conheça a nossa seleção.');
    expect(r.blocos[0].exemplo).toBeUndefined();
    expect(exampleCount(r)).toBe(0);
  });
});
