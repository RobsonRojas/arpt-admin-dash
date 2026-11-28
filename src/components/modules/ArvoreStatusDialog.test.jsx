import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ArvoreStatusDialog } from './ArvoreStatusDialog';
import TreeRow from './TreeRow';
import { filtrarPorStatus, montarDados, pendencias, valoresIniciais } from '../../utils/arvoreStatus';

/** editar-arvore-inventario-com-status (3.5): fluxo de manejo, fluxo de caída, estado final, erros 422/409 e filtro. */

const campo = (nome, rotulo, tipo = 'texto', extra = {}) => ({ nome, rotulo, tipo, obrigatorio: true, ...extra });
const LIBERACAO = [
    campo('autex_numero', 'Número da AUTEX ou da licença de operação'),
    campo('data_emissao', 'Data de emissão', 'data'),
    campo('validade', 'Validade (deve estar vigente)', 'data'),
    campo('unidade_trabalho', 'Unidade de trabalho / talhão'),
    campo('responsavel_tecnico_confirmou', 'O responsável técnico confirma a liberação', 'confirmacao'),
];
const manejo = (extra = {}) => ({
    id: 5, number: 12, status: 'INVENTARIADA', tipo: 'MANEJO',
    proximos_status: [
        { para: 'LIBERADA_CORTE', rotulo: 'Liberada para corte', campos: LIBERACAO, motivo_obrigatorio: false, motivo_minimo: null },
        { para: 'CANCELADA', rotulo: 'Cancelada', campos: [], motivo_obrigatorio: true, motivo_minimo: 10 },
    ], ...extra,
});
const caida = () => ({
    id: 6, number: 3, status: 'INVENTARIADA', tipo: 'CAIDA',
    proximos_status: [
        { para: 'REQUERIMENTO_ENVIADO', rotulo: 'Requerimento enviado', motivo_obrigatorio: false, motivo_minimo: null, campos: [
            campo('orgao', 'Órgão ambiental'), campo('protocolo_numero', 'Número do protocolo'), campo('data_pedido', 'Data do pedido', 'data'),
        ] },
        { para: 'CANCELADA', rotulo: 'Cancelada', campos: [], motivo_obrigatorio: true, motivo_minimo: 10 },
    ],
});

let props;
const montar = (detalhe, extra = {}) => {
    props = {
        open: true, treeId: detalhe.id, onClose: vi.fn(), onChanged: vi.fn(),
        carregar: vi.fn(async () => ({ ok: true, status: 200, data: detalhe })),
        historico: vi.fn(async () => ({ ok: true, status: 200, data: { data: [] } })),
        mudar: vi.fn(async () => ({ ok: true, status: 200, data: { status: 'LIBERADA_CORTE' } })),
        ...extra,
    };
    return render(<ArvoreStatusDialog {...props} />);
};
const escolher = async (rotulo) => {
    await userEvent.click(await screen.findByRole('combobox', { name: /Novo status/ }));
    await userEvent.click(await screen.findByRole('option', { name: rotulo }));
};
const digitar = async (rotulo, texto) => userEvent.type(screen.getByLabelText(rotulo), texto);
const data = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe('fluxo de manejo', () => {
    it('mostra o status atual e só os próximos do tipo; pede os dados da liberação e envia `de`, `para` e `dados`', async () => {
        montar(manejo());
        expect(await screen.findByText('Inventariada')).toBeTruthy();
        await userEvent.click(screen.getByRole('combobox', { name: /Novo status/ }));
        const opcoes = screen.getAllByRole('option').map((o) => o.textContent);
        expect(opcoes).toEqual(['Liberada para corte', 'Cancelada']);
        await userEvent.click(screen.getByRole('option', { name: 'Liberada para corte' }));

        await digitar(/Número da AUTEX/, 'AUTEX-1/2026');
        data(/Data de emissão/, '2026-11-01');
        data(/Validade/, '2027-11-01');
        await digitar(/Unidade de trabalho/, 'UT-04');
        await userEvent.click(screen.getByRole('checkbox', { name: /responsável técnico confirma/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));

        await waitFor(() => expect(props.mudar).toHaveBeenCalledTimes(1));
        expect(props.mudar).toHaveBeenCalledWith(5, {
            de: 'INVENTARIADA', para: 'LIBERADA_CORTE', motivo: undefined,
            dados: { autex_numero: 'AUTEX-1/2026', data_emissao: '2026-11-01', validade: '2027-11-01', unidade_trabalho: 'UT-04', responsavel_tecnico_confirmou: true },
        });
        await waitFor(() => expect(props.onChanged).toHaveBeenCalled());
        expect(props.onClose).toHaveBeenCalled();
    });

    it('marca o que falta e não envia enquanto houver pendência', async () => {
        montar(manejo());
        await escolher('Liberada para corte');
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));
        expect(props.mudar).not.toHaveBeenCalled();
        expect((await screen.findAllByText('Obrigatório')).length).toBeGreaterThanOrEqual(4);
    });

    it('cancelar exige o motivo com o mínimo de caracteres', async () => {
        montar(manejo());
        await escolher('Cancelada');
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));
        expect(props.mudar).not.toHaveBeenCalled();
        expect(await screen.findByText(/Informe ao menos 10 caracteres/)).toBeTruthy();
        await userEvent.type(screen.getByLabelText(/Motivo/), 'Árvore fora do plano');
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));
        await waitFor(() => expect(props.mudar).toHaveBeenCalledWith(5, expect.objectContaining({ para: 'CANCELADA', motivo: 'Árvore fora do plano' })));
    });
});

describe('fluxo de árvore caída', () => {
    it('o único destino adiante é "Requerimento enviado", que pede órgão, protocolo e data', async () => {
        montar(caida());
        await userEvent.click(await screen.findByRole('combobox', { name: /Novo status/ }));
        expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Requerimento enviado', 'Cancelada']);
        await userEvent.click(screen.getByRole('option', { name: 'Requerimento enviado' }));
        expect(screen.getByLabelText(/Órgão ambiental/)).toBeTruthy();
        expect(screen.getByLabelText(/Número do protocolo/)).toBeTruthy();
        expect(screen.getByLabelText(/Data do pedido/)).toBeTruthy();
        expect(screen.getByText('Árvore caída')).toBeTruthy();
    });

    it('pré-preenche o órgão emissor da licença com o órgão do requerimento do histórico', async () => {
        const historico = [{ id: 1, para: 'REQUERIMENTO_ENVIADO', dados: { orgao: 'Ipaam' } }];
        expect(valoresIniciais([campo('orgao_emissor', 'Órgão emissor')], historico).orgao_emissor).toBe('Ipaam');
    });
});

describe('estado final e histórico', () => {
    it('status final: sem formulário nem botão de salvar, e o histórico continua legível', async () => {
        const final = { id: 5, number: 12, status: 'EXPEDIDA', tipo: 'MANEJO', proximos_status: [] };
        montar(final, {
            historico: vi.fn(async () => ({ ok: true, status: 200, data: { data: [
                { id: 2, de: 'ABATIDA', para: 'EXPEDIDA', de_rotulo: 'Abatida', para_rotulo: 'Expedida', user_id: 'adm-1', motivo: null, dados: { dof_numero: 'DOF-9' }, created_at: '2026-11-20T12:00:00Z' },
            ] } })),
        });
        expect(await screen.findByText(/status final/i)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Salvar status' })).toBeNull();
        expect(screen.queryByRole('combobox', { name: /Novo status/ })).toBeNull();
        const tabela = await screen.findByRole('table', { name: 'Histórico de status' });
        expect(within(tabela).getByText(/Abatida → Expedida/)).toBeTruthy();
        expect(within(tabela).getByText(/dof numero: DOF-9/)).toBeTruthy();
    });
});

describe('recusas do servidor', () => {
    it('422: mostra as mensagens, marca o campo e mantém o que foi digitado', async () => {
        const mudar = vi.fn(async () => ({
            ok: false, status: 422,
            data: { code: 'INVALID_STATUS_DATA', message: 'Dados do passo ausentes ou inválidos.', campos: [{ campo: 'validade', mensagem: 'Validade: a autorização não está vigente.' }, { campo: 'dap', mensagem: 'DAP da árvore (30.0 cm) abaixo do mínimo de 50 cm para corte.' }] },
        }));
        montar(manejo(), { mudar });
        await escolher('Liberada para corte');
        await digitar(/Número da AUTEX/, 'AUTEX-1');
        data(/Data de emissão/, '2025-01-01');
        data(/Validade/, '2025-06-01');
        await digitar(/Unidade de trabalho/, 'UT-9');
        await userEvent.click(screen.getByRole('checkbox', { name: /responsável técnico confirma/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));

        expect((await screen.findAllByText(/a autorização não está vigente/)).length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText(/abaixo do mínimo de 50 cm/)).toBeTruthy();
        expect(screen.getByLabelText(/Número da AUTEX/).value).toBe('AUTEX-1');
        expect(screen.getByLabelText(/Unidade de trabalho/).value).toBe('UT-9');
        expect(props.onClose).not.toHaveBeenCalled();
        expect(props.onChanged).not.toHaveBeenCalled();
    });

    it('409: avisa que a tela está velha e "Atualizar" recarrega o status', async () => {
        const mudar = vi.fn(async () => ({ ok: false, status: 409, data: { code: 'STATUS_CHANGED', message: 'O status desta árvore mudou.', status_atual: 'LIBERADA_CORTE' } }));
        const carregar = vi.fn()
            .mockResolvedValueOnce({ ok: true, status: 200, data: manejo() })
            .mockResolvedValue({ ok: true, status: 200, data: manejo({ status: 'LIBERADA_CORTE', proximos_status: [{ para: 'ABATIDA', rotulo: 'Abatida', campos: [], motivo_obrigatorio: false, motivo_minimo: null }] }) });
        montar(manejo(), { mudar, carregar });
        await escolher('Cancelada');
        await userEvent.type(screen.getByLabelText(/Motivo/), 'Cancelamento por teste');
        await userEvent.click(screen.getByRole('button', { name: 'Salvar status' }));
        expect(await screen.findByText(/O status desta árvore mudou/)).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
        expect(await screen.findByText('Liberada para corte')).toBeTruthy();
        expect(carregar).toHaveBeenCalledTimes(2);
    });
});

describe('lista: chip, ação e filtro', () => {
    const linha = (tree, onUpdateStatus = vi.fn()) => render(
        <table><tbody><TreeRow tree={tree} onOpenPhotos={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} onGenerateDocument={vi.fn()} onGenerateOfficialDocument={vi.fn()} onViewHistory={vi.fn()} onUpdateStatus={onUpdateStatus} /></tbody></table>,
    );

    it('mostra o chip em português e a ação "Atualizar status" chama o diálogo', async () => {
        const onUpdateStatus = vi.fn();
        linha({ id: 5, specieName: 'Cupiúba', status: 'LICENCIADA', classification: 'Árvore Caída' }, onUpdateStatus);
        expect(screen.getByText('Licenciada')).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Atualizar status' }));
        expect(onUpdateStatus).toHaveBeenCalledWith(expect.objectContaining({ id: 5 }));
    });

    it('árvore sem status conta como Inventariada; em status final a ação fica desabilitada', () => {
        linha({ id: 1, specieName: 'A' });
        expect(screen.getByText('Inventariada')).toBeTruthy();
        cleanup();
        linha({ id: 2, specieName: 'B', status: 'EXPEDIDA' });
        expect(screen.getByRole('button', { name: 'Atualizar status' }).disabled).toBe(true);
    });

    it('filtro por status lista só as árvores com o status escolhido', () => {
        const arvores = [{ id: 1, status: 'LICENCIADA' }, { id: 2, status: 'INVENTARIADA' }, { id: 3 }, { id: 4, status: 'LICENCIADA' }];
        expect(filtrarPorStatus(arvores, 'LICENCIADA').map((t) => t.id)).toEqual([1, 4]);
        expect(filtrarPorStatus(arvores, 'INVENTARIADA').map((t) => t.id)).toEqual([2, 3]);
        expect(filtrarPorStatus(arvores, '').length).toBe(4);
    });
});

describe('regras da tela', () => {
    it('pendências e corpo dos dados', () => {
        expect(pendencias(LIBERACAO, valoresIniciais(LIBERACAO))).toMatchObject({ autex_numero: 'Obrigatório', responsavel_tecnico_confirmou: 'Obrigatório' });
        const cheios = { autex_numero: ' A-1 ', data_emissao: '2026-01-02', validade: '2027-01-02', unidade_trabalho: 'UT', responsavel_tecnico_confirmou: true };
        expect(pendencias(LIBERACAO, cheios)).toEqual({});
        expect(montarDados(LIBERACAO, cheios).autex_numero).toBe('A-1');
        expect(montarDados([campo('volume_real_m3', 'Volume', 'numero')], { volume_real_m3: '4,25' })).toEqual({ volume_real_m3: 4.25 });
    });
});
