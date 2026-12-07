import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import { GuiaBiofilico, corpoDoLocale, rotuloOrigem } from './GuiaBiofilico';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }));

/** add-amazon-trees-guide, 6.2 e 6.3: a tela do guia atende os dois tipos; fonte da marcação e alertas de afirmação sem base na curadoria. */
beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

const filaBio = { data: { itens: [{ id: 7, numero: 4, estado: 'em_revisao', titulo: 'Luz na sala', comodo: 'Sala / hall' }], por_estado: {}, estoque: { aprovadas: 5, minimo: 3, abaixo_do_minimo: false } } };
const filaArv = { data: { itens: [{ id: 21, numero: 1, estado: 'em_revisao', titulo: 'Castanheira', comodo: null, especie: 'Castanheira' }], por_estado: {}, estoque: { aprovadas: 0, minimo: 3, abaixo_do_minimo: true } } };

const edicaoArvore = (alertas = []) => ({ data: {
    edicao: { id: 21, numero: 1, guia: 'arvores_amazonia', estado: 'em_revisao', trilha: null, comodo_id: null, historico_estados: [], ai_generation_meta: {} },
    pt: { titulo: 'Castanheira', subtitulo: 'Gigante', corpo: '## Aparência\n\nTexto.', dicas: [], checklist: [], seo_titulo: 's', seo_descricao: 'd' },
    en: null,
    especies: [{ id: 42, nome_principal_pt: 'Castanheira', nome_cientifico: 'Bertholletia excelsa', ativo: true, situacao: 'PERMITIDA', ocorre_amazonia: true, amazonia_fonte: 'Flora do Brasil 2020' }],
    propostas: [], alertas, especies_impedidas: [],
} });

const roteia = (extra = {}) => api.get.mockImplementation((url, cfg) => {
    if (url === '/admin/guia/edicoes') return Promise.resolve(cfg?.params?.guia === 'arvores_amazonia' ? filaArv : filaBio);
    if (url === '/admin/guia/edicoes/21') return Promise.resolve(extra.edicao ?? edicaoArvore());
    if (url === '/admin/guia/comodos') return Promise.resolve({ data: [] });
    if (url === '/admin/guia/tarefas/ativa') return Promise.resolve({ data: { tarefa: null } });
    return Promise.resolve({ data: { especies: [] } });
});
const abrirArvores = async () => { render(<GuiaBiofilico />); await userEvent.click(await screen.findByRole('tab', { name: 'Árvores da Amazônia' })); };

describe('corpo do conteúdo por tipo de guia', () => {
    const x = { titulo: 't', subtitulo: 's', corpo: 'c', dicas: 'a\nb', checklist: 'x\ny\nz', seo_titulo: 'st', seo_descricao: 'sd' };
    it('árvores não envia dicas nem checklist (a API recusa lista vazia); biofílico segue igual', () => {
        expect(corpoDoLocale(x, true)).toEqual({ titulo: 't', subtitulo: 's', corpo: 'c', seo_titulo: 'st', seo_descricao: 'sd' });
        expect(corpoDoLocale(x, false)).toEqual({ titulo: 't', subtitulo: 's', corpo: 'c', dicas: ['a', 'b'], checklist: ['x', 'y', 'z'], seo_titulo: 'st', seo_descricao: 'sd' });
    });
});

describe('seletor de guia (6.2)', () => {
    it('começa no guia biofílico, com as abas dele', async () => {
        roteia();
        render(<GuiaBiofilico />);
        expect(await screen.findByText('Luz na sala')).toBeTruthy();
        for (const aba of ['Comentários denunciados', 'Funil e demanda', 'Cômodos']) expect(screen.getByRole('tab', { name: aba })).toBeTruthy();
    });

    it('trocar para árvores pede a fila do guia certo, mostra a espécie e some com as abas do biofílico', async () => {
        roteia();
        await abrirArvores();
        // título e espécie da edição: o nome aparece nas duas colunas
        expect((await screen.findAllByText('Castanheira', { selector: 'td' }))).toHaveLength(2);
        expect(api.get).toHaveBeenCalledWith('/admin/guia/edicoes', { params: { guia: 'arvores_amazonia' } });
        expect(screen.getByRole('columnheader', { name: 'Espécie' })).toBeTruthy();
        for (const aba of ['Comentários denunciados', 'Funil e demanda', 'Cômodos']) expect(screen.queryByRole('tab', { name: aba })).toBeNull();
        expect(screen.getByRole('heading', { name: 'Guia de árvores da Amazônia' })).toBeTruthy();
    });

    it('gerar sem escolher: servidor sorteia (corpo vazio, tipo na URL)', async () => {
        roteia();
        api.post.mockResolvedValue({ data: { tarefa: { id: 5 } } });
        api.get.mockImplementation((url, cfg) => {
            if (url === '/admin/guia/tarefas/5') return Promise.resolve({ data: { estado: 'concluida', resultado: { edicaoId: 21 } } });
            if (url === '/admin/guia/edicoes') return Promise.resolve(filaArv);
            if (url === '/admin/guia/edicoes/21') return Promise.resolve(edicaoArvore());
            return Promise.resolve({ data: cfg ? { tarefa: null, especies: [], ...[] } : {} });
        });
        render(<GuiaBiofilico />);
        await userEvent.click(await screen.findByRole('tab', { name: 'Árvores da Amazônia' }));
        await userEvent.click(await screen.findByRole('button', { name: 'Gerar edição (espécie sorteada)' }));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/gerar', {}, { params: { guia: 'arvores_amazonia' } }));
    });
});

describe('editor do guia de árvores (6.2 e 6.3)', () => {
    const abrirEdicao = async () => { roteia(); await abrirArvores(); await userEvent.click(await screen.findByRole('button', { name: 'Abrir' })); };

    it('mostra a fonte da marcação da espécie e não mostra dicas, checklist, cômodo nem propostas', async () => {
        await abrirEdicao();
        const fonte = await screen.findByTestId('fonte-da-marcacao');
        expect(fonte).toHaveTextContent('Castanheira está marcada como da Amazônia');
        expect(fonte).toHaveTextContent('Flora do Brasil 2020');
        expect(screen.queryByLabelText(/Dicas/)).toBeNull();
        expect(screen.queryByLabelText(/Checklist/)).toBeNull();
        expect(screen.getByRole('tab', { name: /Propostas \(não se aplica\)/ })).toBeDisabled();
        await userEvent.click(screen.getByRole('tab', { name: 'Espécie' }));
        expect(await screen.findByRole('combobox', { name: 'Espécie da edição (uma)' })).toBeTruthy();
        expect(screen.queryByLabelText('Cômodo')).toBeNull();
        expect(screen.queryByLabelText('Trilha (opcional)')).toBeNull();
    });

    it('fonte ausente aparece como "sem fonte registrada"', async () => {
        roteia({ edicao: { data: { ...edicaoArvore().data, especies: [{ ...edicaoArvore().data.especies[0], amazonia_fonte: null }] } } });
        await abrirArvores(); await userEvent.click(await screen.findByRole('button', { name: 'Abrir' }));
        expect(await screen.findByText('sem fonte registrada')).toBeTruthy();
    });

    it('alertas de afirmação sem base ficam à parte, sem bloquear; aprovar pede confirmação e só envia se confirmada', async () => {
        roteia({ edicao: edicaoArvore([
            { tipo: 'afirmacao_sem_base', onde: 'corpo (pt)', detalhe: 'família botânica sem base no cadastro: "Lecythidaceae". Confira numa fonte ou remova.', bloqueante: false },
            { tipo: 'afirmacao_sem_base', onde: 'corpo (pt)', detalhe: 'medida ou idade sem base no cadastro: "50 metros". Confira numa fonte ou remova.', bloqueante: false },
        ]) });
        api.post.mockResolvedValue({ data: edicaoArvore().data });
        await abrirArvores(); await userEvent.click(await screen.findByRole('button', { name: 'Abrir' }));
        const caixa = await screen.findByTestId('alertas-sem-base');
        expect(caixa).toHaveTextContent('Afirmações sem base no cadastro (2)');
        expect(within(caixa).getByText(/Lecythidaceae/)).toBeTruthy();
        expect(screen.queryByText('Bloqueiam a aprovação:')).toBeNull();
        const aprovar = screen.getByRole('button', { name: 'Aprovar' });
        expect(aprovar).not.toBeDisabled();

        const conf = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
        await userEvent.click(aprovar);
        expect(conf).toHaveBeenCalledWith(expect.stringContaining('2 afirmação'));
        expect(api.post).not.toHaveBeenCalled();

        conf.mockReturnValueOnce(true);
        await userEvent.click(aprovar);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/21/aprovar', { agendada_para: null }));
        conf.mockRestore();
    });

    it('sem alerta de afirmação, aprovar não pergunta nada', async () => {
        await abrirEdicao();
        api.post.mockResolvedValue({ data: edicaoArvore().data });
        const conf = vi.spyOn(window, 'confirm');
        await userEvent.click(await screen.findByRole('button', { name: 'Aprovar' }));
        expect(conf).not.toHaveBeenCalled();
        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/21/aprovar', { agendada_para: null }));
        conf.mockRestore();
    });

    it('salvar não envia dicas, checklist, trilha nem cômodo', async () => {
        await abrirEdicao();
        api.patch.mockResolvedValue({ data: edicaoArvore().data });
        await userEvent.click(await screen.findByRole('button', { name: 'Salvar alterações' }));
        await waitFor(() => expect(api.patch).toHaveBeenCalled());
        const corpo = api.patch.mock.calls[0][1];
        expect(corpo.especie_ids).toEqual([42]);
        expect(corpo).not.toHaveProperty('trilha');
        expect(corpo).not.toHaveProperty('comodo_id');
        expect(corpo.pt).not.toHaveProperty('dicas');
        expect(corpo.pt).not.toHaveProperty('checklist');
    });
});

describe('funil do guia de árvores por edição e origem (8.6)', () => {
    const funilArv = { data: {
        edicoes: [{ numero: 1, visita: 15, clique_proposta: 3, cadastro: 1, compra: 0, compartilhamento: 2 }],
        origens: [
            { edicao: 1, origem: 'direta', visita: 10, clique_proposta: 2, cadastro: 1, compra: 0, compartilhamento: 2 },
            { edicao: 1, origem: 'guia-0123456789abcdef', visita: 5, clique_proposta: 1, cadastro: 0, compra: 0, compartilhamento: 0 },
            { edicao: 1, origem: 'camp-12', visita: 0, clique_proposta: 0, cadastro: 0, compra: 0, compartilhamento: 0 },
        ],
        avise_me: [],
    } };
    const roteiaFunil = () => api.get.mockImplementation((url, cfg) => {
        if (url === '/admin/guia/funil') return Promise.resolve(cfg?.params?.guia === 'arvores_amazonia' ? funilArv : { data: { edicoes: [], avise_me: [] } });
        if (url === '/admin/guia/edicoes') return Promise.resolve(filaArv);
        if (url === '/admin/guia/tarefas/ativa') return Promise.resolve({ data: { tarefa: null } });
        return Promise.resolve({ data: {} });
    });

    it('rótulo da origem: loja abreviada, campanha, e-mail e direta', () => {
        expect(rotuloOrigem('direta')).toBe('Direta (sem origem)');
        expect(rotuloOrigem(null)).toBe('Direta (sem origem)');
        expect(rotuloOrigem('guia-0123456789abcdef')).toBe('Loja 012345…');
        expect(rotuloOrigem('guia-email')).toBe('E-mail do guia');
        expect(rotuloOrigem('camp-12')).toBe('Campanha 12');
    });

    it('árvores: aba Funil mostra os números por edição e por origem, sem a demanda do Avise-me', async () => {
        roteiaFunil();
        await abrirArvores();
        await userEvent.click(await screen.findByRole('tab', { name: 'Funil' }));
        expect(await screen.findByText('Por edição e origem')).toBeTruthy();
        expect(api.get).toHaveBeenCalledWith('/admin/guia/funil', { params: { guia: 'arvores_amazonia' } });
        const tabela = screen.getByRole('table', { name: 'Funil por edição e origem' });
        expect(within(tabela).getByText('Direta (sem origem)')).toBeTruthy();
        expect(within(tabela).getByText('Loja 012345…')).toBeTruthy();
        expect(within(tabela).getByText('Campanha 12')).toBeTruthy();
        for (const col of ['Visitas', 'Compartilhamentos', 'Cliques em produto', 'Cadastros', 'Compras']) expect(within(tabela).getByRole('columnheader', { name: col })).toBeTruthy();
        expect(screen.queryByText(/Avise-me/)).toBeNull();
        expect(screen.queryByRole('tab', { name: 'Comentários denunciados' })).toBeNull();
    });

    it('biofílico: o funil é pedido como sempre (sem parâmetro) e mantém o Avise-me', async () => {
        roteiaFunil();
        render(<GuiaBiofilico />);
        await userEvent.click(await screen.findByRole('tab', { name: 'Funil e demanda' }));
        await screen.findByText(/Avise-me/);
        expect(api.get).toHaveBeenCalledWith('/admin/guia/funil');
        expect(api.get).not.toHaveBeenCalledWith('/admin/guia/funil', expect.anything());
    });
});
