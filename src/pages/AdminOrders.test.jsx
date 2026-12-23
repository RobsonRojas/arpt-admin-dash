import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { api } from '../services/api';
import AdminOrders from './AdminOrders';

vi.mock('../services/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

/** automate-delivery-confirmation-and-lost-shipments: a aba "Enviados sem confirmação" (lista, lote, extravio) e o botão de reabrir repasse. */
const A = '/api/v1/admin';
const ENVIADO = (id, extra = {}) => ({ id, pedido_id: 100 + id, status: 'ENVIADO', enviado_em: '2026-10-01T12:00:00Z', dias_enviado: 20, rastreio_codigo: `BR${id}`, transportadora: 'Correios', rastreio_status: null, alerta_envio_atrasado_em: null, loja_nome: 'Loja A', ...extra });
let shipped; let payouts;

beforeEach(() => {
    vi.clearAllMocks();
    shipped = [ENVIADO(1), ENVIADO(2, { alerta_envio_atrasado_em: '2026-10-20T00:00:00Z' }), ENVIADO(3, { status: 'EXTRAVIADO' })];
    payouts = { totais: {}, repasses: [], debitos_abertos: [], total_debitos: 0 };
    api.get.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/orders/shipped') ? shipped : url.endsWith('/payouts') ? payouts : [] }));
    api.post.mockResolvedValue({ data: {} });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const abrirAba = async (nome) => { render(<AdminOrders />); await userEvent.click(await screen.findByRole('tab', { name: nome })); };
const linha = (id) => document.querySelector(`[data-shipped-row="${id}"]`);

describe('aba de enviados sem confirmação', () => {
    it('mostra a contagem na aba, os dias, o rastreio e o destaque de cada caso; extraviado não tem caixa de seleção', async () => {
        await abrirAba(/Enviados sem confirmação/);
        expect(screen.getByRole('tab', { name: 'Enviados sem confirmação (3)' })).toBeTruthy();
        expect(within(linha(1)).getByText('há 20 dias')).toBeTruthy();
        expect(within(linha(1)).getByText('BR1')).toBeTruthy();
        expect(linha(1).querySelector('[data-shipped-attention]')).toBeNull();
        expect(linha(2).querySelector('[data-shipped-attention="warning"]')?.textContent).toMatch(/muito tempo/);
        expect(linha(3).querySelector('[data-shipped-attention="error"]')?.textContent).toMatch(/Extraviado/);
        expect(within(linha(3)).queryByRole('checkbox')).toBeNull();
        expect(within(linha(1)).getByRole('checkbox')).toBeTruthy();
    });

    it('lote: o botão só vale com seleção; "selecionar todos" marca só os enviados; envia os ids e mostra o resultado', async () => {
        api.post.mockResolvedValueOnce({ data: { resultados: [{ id: 1, resultado: 'ENTREGUE' }, { id: 2, resultado: 'ENTREGUE' }] } });
        await abrirAba(/Enviados sem confirmação/);
        const lote = document.querySelector('[data-confirm-batch]');
        expect(lote.disabled).toBe(true);
        await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todos os enviados' }));
        expect(lote.textContent).toMatch(/\(2\)/); // o extraviado não entra
        await userEvent.click(lote);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/deliver-batch`, { ids: [1, 2] }));
        await waitFor(() => expect(screen.getByText('2 entregas confirmadas.')).toBeTruthy());
    });

    it('recusa parcial é erro visível, com o motivo de cada uma, e não sucesso', async () => {
        api.post.mockResolvedValueOnce({ data: { resultados: [{ id: 1, resultado: 'ENTREGUE' }, { id: 2, resultado: 'RECUSADO', motivo: 'Sub-pedido ENTREGUE não aceita novas transições.' }] } });
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todos os enviados' }));
        await userEvent.click(document.querySelector('[data-confirm-batch]'));
        const alerta = await screen.findByText(/1 recusada: #2/);
        expect(alerta.closest('[role="alert"]')).toBeTruthy();
    });

    it('sem confirmar na janela do navegador, nada é enviado', async () => {
        window.confirm.mockReturnValue(false);
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(within(linha(1)).getByRole('checkbox'));
        await userEvent.click(document.querySelector('[data-confirm-batch]'));
        expect(api.post).not.toHaveBeenCalled();
    });

    it('marcar extraviado exige o motivo (mínimo 3 letras) e o envia ao servidor', async () => {
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(within(linha(1)).getByRole('button', { name: 'Marcar extraviado' }));
        const dialogo = await screen.findByRole('dialog');
        const confirmar = within(dialogo).getByRole('button', { name: 'Marcar extraviado' });
        expect(confirmar.disabled).toBe(true);
        await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'ab');
        expect(confirmar.disabled).toBe(true);
        await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'c perdido');
        await userEvent.click(confirmar);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/1/lost`, { motivo: 'abc perdido' }));
    });

    it('extraviado: "encontrado" confirma a entrega e "cancelar" reembolsa, cada um com o aviso do que acontece', async () => {
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(within(linha(3)).getByRole('button', { name: 'Encontrado (entregue)' }));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/3/deliver`));
        await userEvent.click(within(linha(3)).getByRole('button', { name: 'Cancelar e reembolsar' }));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/3/cancel`, { motivo: 'Extravio confirmado' }));
        expect(window.confirm.mock.calls.at(-1)[0]).toMatch(/reembolsado integralmente.*estoque NÃO volta/);
    });

    it('extraviado com responsabilidade dividida: o servidor pede o prejuízo, a tela o pergunta (zero vale) e reenvia o cancelamento', async () => {
        shipped = [ENVIADO(3, { status: 'EXTRAVIADO', valor_total: 100, valor_frete: 20 })];
        api.post.mockImplementation((url, corpo) => (url.endsWith('/cancel') && corpo?.custo_extravio === undefined
            ? Promise.reject({ response: { data: { code: 'EXTRAVIO_CUSTO_OBRIGATORIO', error: 'Informe o prejuízo.' } } })
            : Promise.resolve({ data: {} })));
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(within(linha(3)).getByRole('button', { name: 'Cancelar e reembolsar' }));
        const dialogo = await screen.findByRole('dialog');
        expect(within(dialogo).getByText(/dividido meio a meio/)).toBeTruthy();
        await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar e reembolsar' }));
        expect(within(dialogo).getByText(/Informe o prejuízo/)).toBeTruthy(); // vazio não envia
        await userEvent.type(within(dialogo).getByLabelText('Prejuízo do extravio (R$)'), '500');
        await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar e reembolsar' }));
        expect(within(dialogo).getByText(/não pode passar do total pago/)).toBeTruthy(); // teto: R$ 120,00
        await userEvent.clear(within(dialogo).getByLabelText('Prejuízo do extravio (R$)'));
        await userEvent.type(within(dialogo).getByLabelText('Prejuízo do extravio (R$)'), '0');
        await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar e reembolsar' }));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/3/cancel`, { motivo: 'Extravio confirmado', custo_extravio: 0 }));
    });

    it('outro erro ao cancelar o extraviado aparece como erro, sem abrir o diálogo do prejuízo', async () => {
        api.post.mockRejectedValue({ response: { data: { code: 'CANCEL_NOT_ALLOWED', error: 'Não pode cancelar.' } } });
        await abrirAba(/Enviados sem confirmação/);
        await userEvent.click(within(linha(3)).getByRole('button', { name: 'Cancelar e reembolsar' }));
        expect(await screen.findByText('Não pode cancelar.')).toBeTruthy();
        expect(screen.queryByText(/Prejuízo do extravio/)).toBeNull();
    });

    it('lista vazia e falha só da consulta de enviados não derrubam a tela', async () => {
        shipped = [];
        await abrirAba(/Enviados sem confirmação/);
        expect(screen.getByText('Nenhum enviado sem confirmação')).toBeTruthy();
        cleanup();
        api.get.mockImplementation((url) => (url.endsWith('/orders/shipped') ? Promise.reject(new Error('404')) : Promise.resolve({ data: url.endsWith('/payouts') ? payouts : [] })));
        await abrirAba(/Enviados sem confirmação/);
        expect(screen.getByText('Nenhum enviado sem confirmação')).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('repasse que falhou', () => {
    it('o botão Reabrir só existe no repasse em FALHA, mostra as tentativas e o erro, e chama a rota depois de confirmar', async () => {
        payouts = { totais: {}, debitos_abertos: [], total_debitos: 0, repasses: [
            { id: 7, subpedido_id: 1, beneficiario_tipo: 'PRODUTOR', status: 'FALHA', valor: 200, tentativas: 8, ultimo_erro: 'stripe fora do ar', liberar_apos: null, liberado_em: null },
            { id: 8, subpedido_id: 1, beneficiario_tipo: 'DROPSHIPPER', status: 'LIBERADO', valor: 310, tentativas: 0, ultimo_erro: null, liberado_em: '2026-10-30T00:00:00Z' },
        ] };
        await abrirAba(/Comissões e repasses/);
        expect(document.querySelector('[data-payout-reopen="8"]')).toBeNull();
        expect(document.querySelector('[data-payout-error]')?.textContent).toBe('8 tentativas: stripe fora do ar');
        await userEvent.click(document.querySelector('[data-payout-reopen="7"]'));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/payouts/7/reopen`));
        expect(window.confirm.mock.calls.at(-1)[0]).toMatch(/Reabrir o repasse #7/);
    });
});

describe('repasse imediato', () => {
    const PEDIDO = (id, status) => ({ id, pedido_id: id, status, loja_nome: 'Loja A', valor_total: 5, created_at: '2026-10-01T12:00:00Z' });
    const comPedidos = (pedidos) => api.get.mockImplementation((url) => Promise.resolve({ data: url.endsWith('/admin/orders') ? pedidos : url.endsWith('/payouts') ? payouts : [] }));
    const botao = (id) => document.querySelector(`[data-payout-now="${id}"]`);

    it('só aparece em pedido entregue com algo por pagar; confirma, chama a rota e mostra o resultado', async () => {
        payouts.repasses = [{ id: 1, subpedido_id: 2, beneficiario_tipo: 'PRODUTOR', status: 'LIBERADO', valor: 3 }];
        comPedidos([PEDIDO(1, 'ENTREGUE'), PEDIDO(2, 'ENTREGUE'), PEDIDO(3, 'ENVIADO')]);
        api.post.mockResolvedValueOnce({ data: { repasses: [{ beneficiario_tipo: 'PRODUTOR', valor: 3, status: 'LIBERADO' }] } });
        render(<AdminOrders />);
        await waitFor(() => expect(botao(1)).toBeTruthy());
        expect(botao(2)).toBeNull();
        expect(botao(3)).toBeNull();
        await userEvent.click(botao(1));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith(`${A}/orders/1/payout-now`));
        expect(window.confirm.mock.calls.at(-1)[0]).toMatch(/sem esperar o prazo de arrependimento/);
        expect(await screen.findByText(/Produtor .*3,00/)).toBeTruthy();
    });

    it('sem confirmação, nada é enviado', async () => {
        window.confirm.mockReturnValue(false);
        comPedidos([PEDIDO(1, 'ENTREGUE')]);
        render(<AdminOrders />);
        await waitFor(() => expect(botao(1)).toBeTruthy());
        await userEvent.click(botao(1));
        expect(api.post).not.toHaveBeenCalled();
    });
});
