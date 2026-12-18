import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../../../services/api';
import { PanelProvider } from '../PanelContext';
import { translate } from '../i18n';

vi.mock('../../../services/api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn() } }));
vi.mock('../LangContext', () => ({ useLang: () => ({ lang: 'pt', t: (k, p) => translate('pt', k, p), err: () => 'erro' }) }));
import TemplateTexts from './TemplateTexts';

const conteudo = (rodape, sub) => ({
  blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Origem', subtitulo: sub, exemplo: true }, { id: 'sobre', tipo: 'texto', html: '<h2>De onde vem</h2><p>Descreva.</p>', exemplo: true }],
  menu: [], rodape: { texto: rodape }, seo: { titulo: 'Loja', descricao: 'Desc' },
});
const ORIG = conteudo('Rodapé do template', 'Conte aqui');
const reload = vi.fn(async () => undefined);
const notify = vi.fn();
const ASSOC = { template: 'sala', layout: 'classico', paleta: 'floresta', estilo: 'moderno', escopo: 'tudo', aplicado_em: '2026-12-08T12:00:00.000Z' };
const abrir = (rascunho, extra = {}, props = {}) => render(
  <PanelProvider value={{ store: { id: 9 }, config: { rascunho, template_associado: ASSOC, ...extra }, reload, notify }}><TemplateTexts {...props} /></PanelProvider>,
);

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: { disponivel: true, textos: ORIG } });
  api.put.mockResolvedValue({ data: {} });
});
afterEach(cleanup);

describe('editor de textos', () => {
  it('troca um texto, salva só no rascunho com HTML escapado e mostra o contador', async () => {
    abrir({ idiomas: ['pt'], ...conteudo('Meu rodapé', 'Conte aqui') });
    expect(await screen.findByTestId('texts-example-count')).toHaveTextContent('2 bloco(s)');
    expect(screen.getByTestId('example-blocos:hero:subtitulo')).toBeInTheDocument();
    await userEvent.clear(screen.getByTestId('text-blocos:sobre:corpo'));
    await userEvent.type(screen.getByTestId('text-blocos:sobre:corpo'), 'a <b> b');
    await userEvent.click(screen.getByTestId('save-texts'));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [url, corpo] = api.put.mock.calls[0];
    expect(url).toBe('/api/v1/dropshipping/stores/9/storefront/draft');
    expect(corpo.blocos[1].html).toBe('<h2>De onde vem</h2><p>a &lt;b&gt; b</p>');
    expect(corpo.traducoes).toBeUndefined();
    expect(reload).toHaveBeenCalled();
  });

  it('conteúdo novo, com texto pronto e sem marca: nenhum selo de exemplo e aviso de que está pronto', async () => {
    const pronto = { blocos: [{ id: 'hero', tipo: 'hero', titulo: 'Produtos', subtitulo: 'Conheça a nossa seleção.' }], menu: [], rodape: { texto: 'Obrigado.' } };
    api.get.mockResolvedValue({ data: { disponivel: true, textos: pronto } });
    abrir({ idiomas: ['pt'], ...pronto });
    expect(await screen.findByTestId('texts-example-count')).toHaveTextContent('prontos para uso');
    expect(screen.queryByTestId('example-blocos:hero:subtitulo')).not.toBeInTheDocument();
  });

  it('restaura um campo ao texto original do template', async () => {
    abrir({ idiomas: ['pt'], ...conteudo('Meu rodapé', 'Conte aqui') });
    expect(api.get).toHaveBeenCalledWith('/api/v1/dropshipping/stores/9/storefront/template/texts', { params: { idioma: 'pt' } });
    await userEvent.click(await screen.findByTestId('restore-rodape::texto'));
    expect(screen.getByTestId('text-rodape::texto')).toHaveValue('Rodapé do template');
  });

  it('loja bilíngue: edita só a aba do idioma e grava em traducoes', async () => {
    abrir({ idiomas: ['pt', 'en'], idioma_padrao: 'pt', ...conteudo('PT', 'x'), traducoes: { en: conteudo('EN', 'y') } });
    await userEvent.click(await screen.findByTestId('texts-lang-en'));
    await waitFor(() => expect(screen.getByTestId('text-rodape::texto')).toHaveValue('EN'));
    await userEvent.type(screen.getByTestId('text-rodape::texto'), '!');
    await userEvent.click(screen.getByTestId('save-texts'));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const corpo = api.put.mock.calls[0][1];
    expect(corpo.traducoes.en.rodape.texto).toBe('EN!');
    expect(corpo.rodape).toBeUndefined();
  });

  it('sem template: edita mas não oferece restaurar', async () => {
    abrir({ idiomas: ['pt'], ...conteudo('R', 'S') }, { template_associado: null });
    expect(await screen.findByTestId('text-rodape::texto')).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
    expect(screen.queryByTestId('restore-all')).not.toBeInTheDocument();
  });

  it('somente leitura: vê os textos e a marca, sem campos editáveis nem salvar', async () => {
    abrir({ idiomas: ['pt'], ...conteudo('R', 'S') }, {}, { readOnly: true });
    expect(await screen.findByTestId('text-rodape::texto')).toBeDisabled();
    expect(screen.getByTestId('example-blocos:hero:subtitulo')).toBeInTheDocument();
    expect(screen.queryByTestId('save-texts')).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});
