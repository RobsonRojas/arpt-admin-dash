import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import { GuiaBiofilico, daLista, erroDe, linhas, paraIso } from './GuiaBiofilico';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), defaults: {} } }));

/** add-biophilic-weekly-guide, grupo 5: fila, estoque, comentários denunciados, funil e cômodos. */
beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

const lista = (estoque = { aprovadas: 2, minimo: 3, abaixo_do_minimo: true }) => ({ data: {
  itens: [{ id: 7, numero: 4, estado: 'em_revisao', titulo: 'Luz na sala', comodo: 'Sala / hall', agendada_para: null, publicada_em: null }],
  por_estado: { rascunho_ia: 1, em_revisao: 1, aprovada: 2, publicada: 0, arquivada: 0 }, estoque,
} });

describe('utilitários', () => {
  it('linhas e lista', () => {
    expect(linhas(' a \n\n b\n')).toEqual(['a', 'b']);
    expect(daLista(['a', 'b'])).toBe('a\nb');
    expect(daLista(null)).toBe('');
  });
  it('erro do servidor e data', () => {
    expect(erroDe({ response: { data: { error: 'Espécie bloqueada.' } } }, 'x')).toBe('Espécie bloqueada.');
    expect(erroDe({}, 'padrão')).toBe('padrão');
    expect(paraIso('')).toBeNull();
    expect(paraIso('2026-12-10T08:00')).toMatch(/^2026-12-10T/);
  });
});

describe('GuiaBiofilico', () => {
  it('mostra a fila e o aviso de estoque baixo', async () => {
    api.get.mockResolvedValue(lista());
    render(<GuiaBiofilico />);
    expect(await screen.findByText('Luz na sala')).toBeTruthy();
    expect(screen.getByText(/Estoque baixo/)).toBeTruthy();
    expect(screen.getByText(/mínimo 3/)).toBeTruthy();
  });

  it('sem estoque baixo, não avisa', async () => {
    api.get.mockResolvedValue(lista({ aprovadas: 5, minimo: 3, abaixo_do_minimo: false }));
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    expect(screen.queryByText(/Estoque baixo/)).toBeNull();
  });

  it('filtra por estado pela API', async () => {
    api.get.mockResolvedValue(lista());
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText(/^Aprovada \(2\)/));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/admin/guia/edicoes', { params: { estado: 'aprovada' } }));
  });

  it('geração manual chama a API e mostra erro do provedor', async () => {
    api.get.mockResolvedValue(lista());
    api.post.mockRejectedValue({ response: { data: { error: 'Provedor de IA não configurado' } } });
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Gerar edição agora'));
    expect(await screen.findByText('Provedor de IA não configurado')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith('/admin/guia/edicoes/gerar');
  });

  it('comentários denunciados: oculta pelo endpoint certo', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url.includes('comentarios') ? { data: [{ id: 9, edicao: 4, texto: 'ofensivo', denuncias: 3, oculto: false }] } : lista()));
    api.post.mockResolvedValue({});
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Comentários denunciados'));
    expect(await screen.findByText('ofensivo')).toBeTruthy();
    await userEvent.click(screen.getByText('Ocultar'));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/guia/comentarios/9/ocultar'));
  });

  it('funil e demanda do Avise-me', async () => {
    api.get.mockImplementation((url) => Promise.resolve(url.endsWith('/funil')
      ? { data: { edicoes: [{ numero: 4, visita: 120, clique_proposta: 14, cadastro: 3, compra: 1, compartilhamento: 8 }], avise_me: [{ proposta_id: 1, edicao: 4, tipo_peca: 'Banco baixo', pedidos: 6 }] } }
      : lista()));
    render(<GuiaBiofilico />);
    await screen.findByText('Luz na sala');
    await userEvent.click(screen.getByText('Funil e demanda'));
    expect(await screen.findByText('120')).toBeTruthy();
    expect(screen.getByText('Banco baixo')).toBeTruthy();
  });
});
