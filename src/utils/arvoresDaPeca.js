/**
 * Árvores de origem de uma peça física no painel admin (simplificar-vinculo-etiqueta-com-produto-no-lote).
 * A API devolve `arvores` (todas as gravadas no vínculo) e os campos da árvore principal (`arvore_*`, `id_arvore`).
 * Peça antiga, sem `arvores`, cai na árvore única.
 */
export function arvoresDaPeca(piece) {
    if (Array.isArray(piece?.arvores) && piece.arvores.length) return piece.arvores;
    if (!piece) return [];
    if (piece.arvore_numero != null || piece.arvore_especie || piece.id_arvore) {
        return [{
            id: piece.id_arvore, number: piece.arvore_numero, specieName: piece.arvore_especie, popularName: piece.arvore_nome_popular,
            dap: piece.arvore_dap, height: piece.arvore_altura, latitude: piece.arvore_latitude, longitude: piece.arvore_longitude,
        }];
    }
    return [];
}

/** Coluna "Árvore Origem" da lista: "Árvore #12" ou "Árvores #12, #40, #77". */
export function rotuloArvores(piece) {
    const lista = arvoresDaPeca(piece);
    if (!lista.length) return '—';
    const nums = lista.map((a) => `#${a.number ?? a.id}`);
    return `${lista.length > 1 ? 'Árvores' : 'Árvore'} ${nums.join(', ')}`;
}
