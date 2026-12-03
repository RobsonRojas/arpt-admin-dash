import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import { Customs, dinheiro, erroDe } from './Customs';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), put: vi.fn(), delete: vi.fn(), defaults: {} } }));

/** add-international-taxes-and-customs, 4.3 e 4.4: restrições, produtos sem dados e declaração do pedido. */
beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

describe('Customs', () => {
  it('formata valores e erros do servidor', () => {
    expect(dinheiro(12345)).toContain('123,45');
    expect(erroDe({ response: { data: { detalhes: [{ mensagem: 'Código HS inválido.' }] } } }, 'x')).toBe('Código HS inválido.');
    expect(erroDe({}, 'padrão')).toBe('padrão');
  });

  it('lista países bloqueados e salva uma nova restrição', async () => {
    api.get.mockResolvedValue({ data: { itens: [{ pais: 'KP', motivo: 'Sanção', ativo: true }] } });
    api.put.mockResolvedValue({ data: {} });
    render(<Customs />);
    expect(await screen.findByText('KP')).toBeTruthy();
    await userEvent.type(screen.getByLabelText('País (ISO)'), 'ir');
    await userEvent.click(screen.getByRole('button', { name: 'Restringir' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/v1/admin/aduana/restricoes/paises', { pais: 'ir', motivo: '', ativo: true }));
  });

  it('mostra a declaração gravada no pedido', async () => {
    api.get.mockImplementation(async (url) => (url.includes('/declaracao')
      ? { data: { id: 9, pais_destino: 'US', modelo_tributos: 'DAP', aviso_tributos_versao: 'v1', aviso_tributos_aceito_em: '2026-12-01T10:00:00Z', declaracao_aduaneira: { moeda: 'BRL', valor_declarado_cents: 9000, itens: [{ produto_id: 3, hs_code: '442199', pais_origem: 'BR', descricao: 'Wooden piece', quantidade: 1, valor_declarado_cents: 9000 }] } } }
      : { data: { itens: [] } }));
    render(<Customs />);
    await userEvent.click(screen.getByRole('tab', { name: 'Declaração do pedido' }));
    await userEvent.type(screen.getByLabelText('Número do pedido da loja'), '9');
    await userEvent.click(screen.getByRole('button', { name: 'Consultar' }));
    expect(await screen.findByText('Wooden piece')).toBeTruthy();
    expect(screen.getByText('442199')).toBeTruthy();
  });
});
