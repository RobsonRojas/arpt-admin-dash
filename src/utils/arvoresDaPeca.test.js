import { describe, expect, it } from 'vitest';
import { arvoresDaPeca, rotuloArvores } from './arvoresDaPeca';

describe('árvores de origem da peça no admin', () => {
    it('várias árvores: lista todas e rotula no plural', () => {
        const p = { id_arvore: 1, arvore_numero: 12, arvores: [{ id: 1, number: 12 }, { id: 2, number: 40 }, { id: 3, number: 77 }] };
        expect(arvoresDaPeca(p)).toHaveLength(3);
        expect(rotuloArvores(p)).toBe('Árvores #12, #40, #77');
    });
    it('uma árvore no retrato: singular', () => {
        expect(rotuloArvores({ arvores: [{ id: 1, number: 12 }] })).toBe('Árvore #12');
    });
    it('peça antiga sem `arvores`: cai na árvore única dos campos arvore_*', () => {
        const p = { id_arvore: 5, arvore_numero: 9, arvore_especie: 'Mogno', arvore_dap: 70, arvore_altura: 25 };
        expect(arvoresDaPeca(p)).toEqual([expect.objectContaining({ id: 5, number: 9, specieName: 'Mogno', dap: 70, height: 25 })]);
        expect(rotuloArvores(p)).toBe('Árvore #9');
    });
    it('sem árvore alguma: traço', () => {
        expect(arvoresDaPeca({})).toEqual([]);
        expect(rotuloArvores({})).toBe('—');
        expect(rotuloArvores(null)).toBe('—');
    });
});
