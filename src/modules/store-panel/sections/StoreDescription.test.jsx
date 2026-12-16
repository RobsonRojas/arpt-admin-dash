import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../../../services/api';
import { PanelProvider } from '../PanelContext';
import { translate } from '../i18n';

vi.mock('../../../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
const idioma = vi.hoisted(() => ({ lang: 'pt' }));
vi.mock('../LangContext', () => ({ useLang: () => ({ lang: idioma.lang, t: (k, p) => translate(idioma.lang, k, p), err: (e) => translate(idioma.lang, `api_${e?.response?.data?.code ?? 'GENERIC'}`) }) }));
import StoreDescription from './StoreDescription';

/** textos-da-loja-gerados-por-ia, 5.1 a 5.4: descrição, geração, revisão e aceite no painel da loja. */
const B = '/api/v1/dropshipping/stores/9';
const situacao = (o = {}) => ({ disponivel: true, desligado: false, sem_chave: false, tem_descricao: true, descricao_versao: 2, restantes_hora: 3, esgotado: false, libera_em: null, ...o });
const proposta = (o = {}) => ({
  proposta_id: 'abcdefghijklmnop1', descricao_versao: 2, idiomas: ['pt'],
  conteudo: { pt: { blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Móveis rústicos' }], sobre: 'Loja da Amazônia.', paginas: {}, menu: [], rodape: { texto: 'Com carinho.' }, seo: { titulo: 'Móveis', descricao: 'Da Amazônia.' }, textos: { cart: 'Carrinho', products: 'Produtos' } } },
  pre_sugestoes: [{ alvo: 'rotulo', chave: 'cart', idioma: 'pt', valor: 'Carrinho', motivo: null, aplicavel: true }], ...o,
});
const reload = vi.fn(async () => undefined);
let desc; let sit; let prop;
const abrir = (rascunho = { idiomas: ['pt'], textos: { pt: { products: 'Meus produtos' } } }, props = {}) => render(
  <PanelProvider value={{ store: { id: 9 }, config: { rascunho }, reload }}><StoreDescription {...props} /></PanelProvider>,
);

beforeEach(() => {
  vi.clearAllMocks(); idioma.lang = 'pt';
  desc = { descricao: 'Loja de móveis rústicos', versao: 2 }; sit = situacao(); prop = null;
  api.get.mockImplementation((url) => {
    if (url === `${B}/description`) return Promise.resolve({ data: desc });
    if (url === `${B}/storefront/ai/texts-from-description`) return Promise.resolve({ data: sit });
    if (url === `${B}/storefront/ai/texts-from-description/proposal`) return Promise.resolve({ data: prop });
    return Promise.reject(new Error(url));
  });
});
afterEach(cleanup);

describe('descrição da loja no painel da loja', () => {
  it('carrega a descrição e a versão; salva com base_versao', async () => {
    api.put.mockResolvedValue({ data: { descricao: 'Loja nova', versao: 3 } });
    abrir();
    const campo = await screen.findByTestId('desc-field');
    await waitFor(() => expect(campo).toHaveValue('Loja de móveis rústicos'));
    expect(screen.getByTestId('desc-version')).toHaveTextContent('Versão 2');
    await userEvent.clear(campo); await userEvent.type(campo, 'Loja nova');
    await userEvent.click(screen.getByTestId('desc-save'));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith(`${B}/description`, { descricao: 'Loja nova', base_versao: 2 }));
    await waitFor(() => expect(screen.getByTestId('desc-version')).toHaveTextContent('Versão 3'));
  });

  it('409 mostra o valor atual do servidor antes de reaplicar a edição', async () => {
    api.put.mockRejectedValue({ response: { status: 409, data: { code: 'DESCRIPTION_VERSION_CONFLICT', versao: 5, descricao: 'Veio do outro painel' } } });
    abrir();
    const campo = await screen.findByTestId('desc-field');
    await waitFor(() => expect(campo).toHaveValue('Loja de móveis rústicos'));
    await userEvent.type(campo, '!');
    await userEvent.click(screen.getByTestId('desc-save'));
    await waitFor(() => expect(campo).toHaveValue('Veio do outro painel'));
    expect(screen.getByTestId('desc-version')).toHaveTextContent('Versão 5');
    expect(screen.getByTestId('desc-notice')).toHaveTextContent('alterada em outro lugar');
  });

  it('IA desligada: avisa, não gera; sem descrição e descrição não salva também bloqueiam', async () => {
    sit = situacao({ disponivel: false, desligado: true });
    abrir();
    expect(await screen.findByTestId('desc-blocked')).toHaveTextContent('desligada');
    expect(screen.getByTestId('desc-generate')).toBeDisabled();
    cleanup();
    sit = situacao();
    desc = { descricao: '', versao: null }; api.get.mockImplementation((u) => Promise.resolve({ data: u.endsWith('/description') ? desc : u.endsWith('/proposal') ? null : sit }));
    abrir();
    expect(await screen.findByTestId('desc-blocked')).toHaveTextContent('Descreva a loja primeiro');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('gera, marca pré-sugestões de IA, preserva texto do dono e só aplica após confirmar', async () => {
    api.post.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/generate') ? proposta() : { aplicados: 2 } }));
    abrir();
    await waitFor(() => expect(screen.getByTestId('desc-generate')).toBeEnabled());
    await userEvent.click(screen.getByTestId('desc-generate'));
    expect(await screen.findByTestId('desc-proposal')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith(`${B}/storefront/ai/texts-from-description/generate`, { idiomas: ['pt'] });
    expect(screen.getByTestId('desc-ai-pt:rotulo:cart')).toBeInTheDocument();
    expect(screen.getByTestId('desc-accept-pt:rotulo:products')).not.toBeChecked();
    expect(screen.getByTestId('desc-current-pt:rotulo:products')).toHaveTextContent('Meus produtos');
    for (const id of ['pt:sobre', 'pt:rodape', 'pt:rotulo:cart']) await userEvent.click(screen.getByTestId(`desc-accept-${id}`));
    await userEvent.click(screen.getByTestId('desc-apply'));
    expect(api.post).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByTestId('desc-confirm'));
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    const [url, corpo] = api.post.mock.calls[1];
    expect(url).toBe(`${B}/storefront/ai/texts-from-description/accept`);
    expect(corpo.itens.filter((i) => i.aceitar).map((i) => i.alvo).sort()).toEqual(['blocos', 'seo']);
    await waitFor(() => expect(reload).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('desc-proposal')).not.toBeInTheDocument());
  });

  it('descartar fecha a proposta sem chamar o aceite nem recarregar o rascunho', async () => {
    prop = proposta();
    abrir();
    await userEvent.click(await screen.findByTestId('desc-discard'));
    expect(screen.queryByTestId('desc-proposal')).not.toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled();
  });

  it('proposta feita no outro painel aparece aqui; descrição que mudou bloqueia o aceite', async () => {
    prop = { ...proposta(), descricao_versao: 1, descricao_versao_atual: 2 };
    abrir();
    expect(await screen.findByTestId('desc-outdated')).toBeInTheDocument();
    expect(screen.getByTestId('desc-apply')).toBeDisabled();
    expect(screen.getByTestId('desc-accept-pt:blocos')).toBeDisabled();
  });

  it('limite (429) mostra o horário e 422 mostra falha, sem perder a descrição', async () => {
    api.post.mockRejectedValueOnce({ response: { status: 429, data: { code: 'AI_LIMIT_REACHED', retry_at: '2030-01-01T15:00:00Z' } } })
      .mockRejectedValueOnce({ response: { status: 422, data: { code: 'AI_PROPOSAL_INVALID' } } });
    abrir();
    await waitFor(() => expect(screen.getByTestId('desc-generate')).toBeEnabled());
    await userEvent.click(screen.getByTestId('desc-generate'));
    await waitFor(() => expect(screen.getByTestId('desc-notice')).toHaveTextContent('Limite de gerações atingido. Libera em'));
    await userEvent.click(screen.getByTestId('desc-generate'));
    await waitFor(() => expect(screen.getByTestId('desc-notice')).toHaveTextContent('textos válidos'));
    expect(screen.getByTestId('desc-field')).toHaveValue('Loja de móveis rústicos');
  });

  it('somente leitura esconde salvar, gerar e aplicar (o servidor continua decidindo)', async () => {
    prop = proposta();
    abrir(undefined, { readOnly: true });
    expect(await screen.findByTestId('desc-proposal')).toBeInTheDocument();
    expect(screen.queryByTestId('desc-save')).not.toBeInTheDocument();
    expect(screen.queryByTestId('desc-generate')).not.toBeInTheDocument();
    expect(screen.queryByTestId('desc-apply')).not.toBeInTheDocument();
    expect(screen.getByTestId('desc-field')).toBeDisabled();
  });

  it('em inglês, textos em inglês e pedido com os dois idiomas da loja', async () => {
    idioma.lang = 'en';
    api.post.mockResolvedValue({ data: proposta({ idiomas: ['pt', 'en'], conteudo: { pt: proposta().conteudo.pt, en: proposta().conteudo.pt } }) });
    abrir({ idiomas: ['pt', 'en'] });
    expect(await screen.findByRole('heading', { name: 'Store description' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('desc-generate')).toBeEnabled());
    await userEvent.click(screen.getByTestId('desc-generate'));
    expect(await screen.findByTestId('desc-proposal')).toHaveTextContent('AI proposal');
    expect(api.post).toHaveBeenCalledWith(`${B}/storefront/ai/texts-from-description/generate`, { idiomas: ['pt', 'en'] });
    await userEvent.click(screen.getByTestId('desc-view-en'));
    expect(screen.getByTestId('desc-item-en:blocos')).toBeInTheDocument();
  });
});
