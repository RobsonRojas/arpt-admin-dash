import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ProductCommissionSection } from './ProductCommissionSection';
import { acaoDaComissao, comissaoDoServidor, COMISSAO_VAZIA } from '../utils/commission';

afterEach(cleanup);

const propria = comissaoDoServidor({ origem: 'PRODUTO', percent: 8, justificativa: 'Acordo com o produtor.' });

describe('comissão própria do produto', () => {
    it('exige justificativa e percentual válido', () => {
        expect(acaoDaComissao({ ...COMISSAO_VAZIA, propria: true, percentual: '8', justificativa: '  curta ' }).error).toMatch(/justificativa/);
        expect(acaoDaComissao({ ...COMISSAO_VAZIA, propria: true, percentual: '101', justificativa: 'Motivo suficiente.' }).error).toBeTruthy();
        expect(acaoDaComissao({ ...COMISSAO_VAZIA, propria: true, percentual: '', justificativa: 'Motivo suficiente.' }).error).toBeTruthy();
    });

    it('define, não repete sem mudança e remove', () => {
        expect(acaoDaComissao({ ...COMISSAO_VAZIA, propria: true, percentual: '7,5', justificativa: 'Motivo suficiente.' }))
            .toEqual({ acao: 'put', body: { percentual: 7.5, justificativa: 'Motivo suficiente.' } });
        expect(acaoDaComissao(propria)).toEqual({ acao: null });
        expect(acaoDaComissao({ ...propria, propria: false })).toEqual({ acao: 'delete' });
        expect(acaoDaComissao(COMISSAO_VAZIA)).toEqual({ acao: null });
    });

    it('mostra a global e só avisa do e-mail quando algo vai mudar', () => {
        const { rerender } = render(<ProductCommissionSection value={propria} onChange={() => {}} global={15} />);
        expect(screen.getByText('15%')).toBeTruthy();
        expect(screen.queryByText(/é avisado por e-mail/)).toBeNull();
        rerender(<ProductCommissionSection value={{ ...propria, percentual: '10' }} onChange={() => {}} global={15} />);
        expect(screen.getByText(/é avisado por e-mail/)).toBeTruthy();
    });
});
