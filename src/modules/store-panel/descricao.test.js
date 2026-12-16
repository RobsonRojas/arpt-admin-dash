import { describe, expect, it } from 'vitest';
import { acceptTextsBody, descriptionValid, groupItems, initialSelection, proposalOutdated, reviewItems } from './descricao';

const proposta = (extra = {}) => ({
  proposta_id: 'abcdefghijklmnop1', descricao_versao: 3, idiomas: ['pt'],
  conteudo: { pt: { blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Móveis rústicos' }], sobre: 'Loja da Amazônia.', paginas: {}, menu: [{ rotulo: 'Sobre' }], rodape: { texto: 'Com carinho.' }, seo: { titulo: 'Móveis', descricao: 'Da Amazônia.' }, textos: { cart: 'Carrinho', products: 'Produtos' } } },
  pre_sugestoes: [{ alvo: 'rotulo', chave: 'cart', idioma: 'pt', valor: 'Carrinho', motivo: null, aplicavel: true }, { alvo: 'aviso_cookies', idioma: 'pt', valor: 'Usamos cookies.', motivo: null, aplicavel: true }],
  ...extra,
});

describe('descrição da loja (puro)', () => {
  it('valida 3 a 1000 caracteres', () => {
    expect(descriptionValid('ab')).toBe(false); expect(descriptionValid(' abc ')).toBe(true); expect(descriptionValid('x'.repeat(1001))).toBe(false);
  });

  it('lista seções e pré-sugestões; texto do dono fica desmarcado e visível ao lado', () => {
    const itens = reviewItems(proposta(), { idiomas: ['pt'], textos: { pt: { products: 'Meus produtos' } }, rodape: { texto: 'Antigo' } });
    const por = (id) => itens.find((i) => i.id === id);
    expect(por('pt:rodape').atual).toBe('Antigo');
    expect(por('pt:rotulo:cart')).toMatchObject({ preSugestao: true, aplicavel: true });
    expect(por('pt:rotulo:products')).toMatchObject({ preSugestao: true, aplicavel: false, atual: 'Meus produtos' });
    expect(por('pt:aviso_cookies').preSugestao).toBe(true);
    expect(initialSelection(itens)).not.toContain('pt:rotulo:products');
    expect(initialSelection(itens)).toContain('pt:rotulo:cart');
  });

  it('o corpo do aceite leva todos os itens e marca só os escolhidos; nada marcado não envia', () => {
    const itens = reviewItems(proposta(), { idiomas: ['pt'] });
    expect(acceptTextsBody('abcdefghijklmnop1', itens, [])).toBeNull();
    const c = acceptTextsBody('abcdefghijklmnop1', itens, ['pt:blocos', 'pt:seo']);
    expect(c.itens.filter((i) => i.aceitar).map((i) => i.alvo)).toEqual(['blocos', 'seo']);
    expect(c.itens.find((i) => i.alvo === 'rotulo')).toMatchObject({ chave: 'cart', aceitar: false });
    expect(c.itens.find((i) => i.alvo === 'blocos')).not.toHaveProperty('chave');
  });

  it('detecta descrição alterada depois da geração', () => {
    expect(proposalOutdated(proposta(), 3)).toBe(false);
    expect(proposalOutdated(proposta(), 4)).toBe(true);
    expect(proposalOutdated(proposta({ descricao_versao_atual: 5 }), null)).toBe(true);
    expect(proposalOutdated(null, 4)).toBe(false);
  });

  it('lê o idioma não padrão do rascunho em traducoes e agrupa na ordem das seções', () => {
    const p = proposta({ idiomas: ['pt', 'en'], conteudo: { pt: proposta().conteudo.pt, en: proposta().conteudo.pt } });
    const draft = { idiomas: ['pt', 'en'], idioma_padrao: 'pt', traducoes: { en: { rodape: { texto: 'Old footer' } } } };
    const itens = reviewItems(p, draft);
    expect(itens.find((i) => i.id === 'en:rodape').atual).toBe('Old footer');
    expect(groupItems(itens, 'en').map((g) => g.alvo)).toEqual(['blocos', 'sobre', 'menu', 'rodape', 'seo', 'rotulo']);
  });
});
