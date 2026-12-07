import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../../services/api';
import { WoodSpecies } from './WoodSpecies';
import { lerNomes } from './AmazoniaDialogs';

vi.mock('../../services/api', () => ({ api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));

beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

const URL = '/api/v1/admin/wood/species';
const especies = [
    { id: 1, nome_principal_pt: 'Castanheira', nome_cientifico: 'Bertholletia excelsa', ativo: true, situacao: 'PERMITIDA', nomes_populares: ['Castanha'], ocorre_amazonia: true, amazonia_fonte: 'Flora do Brasil 2020' },
    { id: 2, nome_principal_pt: 'Cumaru', nome_cientifico: 'Dipteryx odorata', ativo: true, situacao: 'PERMITIDA', nomes_populares: ['Cumaru'], ocorre_amazonia: false, amazonia_fonte: null },
];
const sobe = () => api.get.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/requests') ? { pedidos: [] } : { especies, total: 2, ativas: 2, amazonia: 1 } }));

describe('leitura da lista de nomes', () => {
    it('uma espécie por linha ou por ponto e vírgula, sem vazios nem repetidos (ignora caixa)', () => {
        expect(lerNomes('Bertholletia excelsa\n\n  dipteryx   odorata ;Bertholletia EXCELSA\nab')).toEqual(['Bertholletia excelsa', 'dipteryx odorata']);
        expect(lerNomes('')).toEqual([]);
    });
});

describe('Marcação da Amazônia na lista de espécies (6.1)', () => {
    it('mostra a marca e a fonte, e o total da Amazônia', async () => {
        sobe();
        render(<WoodSpecies />);
        const cel = await screen.findByTestId('amazonia-1');
        expect(cel).toHaveTextContent('da Amazônia');
        expect(cel).toHaveTextContent('Flora do Brasil 2020');
        expect(screen.getByTestId('amazonia-2')).toHaveTextContent('não marcada');
        expect(await screen.findByText(/1 da Amazônia/)).toBeInTheDocument();
    });

    it('o filtro pede só as espécies da Amazônia ao servidor', async () => {
        sobe();
        render(<WoodSpecies />);
        await screen.findByTestId('amazonia-1');
        await userEvent.click(screen.getByRole('combobox', { name: 'Amazônia' }));
        await userEvent.click(await screen.findByRole('option', { name: 'Da Amazônia' }));
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(URL, { params: expect.objectContaining({ amazonia: 'true' }) }));
    });

    it('marcar exige a fonte: sem ela nada é enviado; com ela, PUT com a fonte', async () => {
        sobe(); api.put.mockResolvedValue({ data: {} });
        render(<WoodSpecies />);
        await userEvent.click(await screen.findByRole('button', { name: 'Marcar Cumaru como da Amazônia' }));
        await userEvent.click(screen.getByRole('button', { name: 'Marcar' }));
        await screen.findByText(/Informe a fonte/);
        expect(api.put).not.toHaveBeenCalled();
        await userEvent.type(screen.getByLabelText('Fonte da marcação'), 'Flora do Brasil 2020');
        await userEvent.click(screen.getByRole('button', { name: 'Marcar' }));
        await waitFor(() => expect(api.put).toHaveBeenCalledWith(`${URL}/2/amazonia`, { fonte: 'Flora do Brasil 2020' }));
    });

    it('desmarcar avisa que as edições saem do ar e só então chama DELETE', async () => {
        sobe(); api.delete.mockResolvedValue({ data: {} });
        render(<WoodSpecies />);
        await userEvent.click(await screen.findByRole('button', { name: 'Desmarcar Castanheira da Amazônia' }));
        expect(await screen.findByText(/voltam para revisão/)).toBeInTheDocument();
        expect(api.delete).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('button', { name: 'Desmarcar' }));
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith(`${URL}/1/amazonia`));
    });

    it('lote: confere primeiro (nada gravado), mostra os não encontrados e só grava depois de confirmar', async () => {
        sobe();
        api.post.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/previa')
            ? { total_informado: 3, a_marcar: [{ id: 2, nome_cientifico: 'Dipteryx odorata', nome_principal_pt: 'Cumaru', ativo: true, situacao: 'PERMITIDA' }], ja_marcadas: [{ id: 1, nome_cientifico: 'Bertholletia excelsa', fonte_atual: 'x' }], nao_encontrados: ['Arvore inexistente'], repetidos: [] }
            : { marcadas: 1, ja_marcadas: 1, nao_encontrados: ['Arvore inexistente'], repetidos: [] } }));
        render(<WoodSpecies />);
        await userEvent.click(await screen.findByRole('button', { name: 'Marcar da Amazônia em lote' }));
        await userEvent.type(screen.getByLabelText('Nomes científicos'), 'Dipteryx odorata{enter}Bertholletia excelsa{enter}Arvore inexistente');
        await userEvent.type(screen.getByLabelText('Fonte da marcação'), 'Flora do Brasil 2020');
        await userEvent.click(screen.getByRole('button', { name: 'Conferir lista' }));
        const previa = await screen.findByTestId('previa-lote');
        expect(within(previa).getByText('1 a marcar')).toBeInTheDocument();
        expect(within(previa).getByText('1 não encontrado(s)')).toBeInTheDocument();
        expect(previa).toHaveTextContent('Arvore inexistente');
        expect(api.post).toHaveBeenCalledTimes(1); // só a prévia
        expect(api.post).toHaveBeenCalledWith(`${URL}/amazonia/lote/previa`, { nomes: ['Dipteryx odorata', 'Bertholletia excelsa', 'Arvore inexistente'], fonte: 'Flora do Brasil 2020' });
        await userEvent.click(screen.getByRole('button', { name: 'Confirmar: marcar 1' }));
        await waitFor(() => expect(api.post).toHaveBeenLastCalledWith(`${URL}/amazonia/lote`, { nomes: ['Dipteryx odorata', 'Bertholletia excelsa', 'Arvore inexistente'], fonte: 'Flora do Brasil 2020', confirmar: true }));
        expect(await screen.findByText(/1 espécie\(s\) marcada\(s\)/)).toBeInTheDocument();
    });

    it('lote: mudar a lista depois de conferir descarta a prévia (não grava o que não foi conferido)', async () => {
        sobe();
        api.post.mockResolvedValue({ data: { total_informado: 1, a_marcar: [{ id: 2, nome_cientifico: 'Dipteryx odorata', nome_principal_pt: 'Cumaru', ativo: true, situacao: 'PERMITIDA' }], ja_marcadas: [], nao_encontrados: [], repetidos: [] } });
        render(<WoodSpecies />);
        await userEvent.click(await screen.findByRole('button', { name: 'Marcar da Amazônia em lote' }));
        await userEvent.type(screen.getByLabelText('Nomes científicos'), 'Dipteryx odorata');
        await userEvent.type(screen.getByLabelText('Fonte da marcação'), 'Flora do Brasil');
        await userEvent.click(screen.getByRole('button', { name: 'Conferir lista' }));
        await screen.findByTestId('previa-lote');
        await userEvent.type(screen.getByLabelText('Nomes científicos'), '{enter}Outra especie');
        expect(screen.queryByTestId('previa-lote')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Confirmar: marcar/ })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Conferir lista' })).toBeInTheDocument();
    });
});
