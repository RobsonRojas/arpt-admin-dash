/**
 * editar-arvore-inventario-com-status (3.x). Rótulos, cores e regras só de apresentação do status da árvore.
 * A regra de negócio (transições e dados exigidos) vive no servidor e chega pronta em `proximos_status` (GET /arvores/:id).
 */

export const ROTULO_DO_STATUS = {
    INVENTARIADA: 'Inventariada',
    LIBERADA_CORTE: 'Liberada para corte',
    ABATIDA: 'Abatida',
    REQUERIMENTO_ENVIADO: 'Requerimento enviado',
    VISTORIADA: 'Vistoriada',
    LICENCIADA: 'Licenciada',
    COLETADA: 'Coletada',
    EXPEDIDA: 'Expedida',
    INDEFERIDA: 'Indeferida',
    CANCELADA: 'Cancelada',
    PERDIDA: 'Perdida',
};

export const COR_DO_STATUS = {
    INVENTARIADA: 'default',
    LIBERADA_CORTE: 'info',
    ABATIDA: 'warning',
    REQUERIMENTO_ENVIADO: 'info',
    VISTORIADA: 'info',
    LICENCIADA: 'primary',
    COLETADA: 'warning',
    EXPEDIDA: 'success',
    INDEFERIDA: 'error',
    CANCELADA: 'default',
    PERDIDA: 'error',
};

/** Sem próximo passo no servidor. */
export const STATUS_FINAIS = ['EXPEDIDA', 'CANCELADA', 'PERDIDA'];

export const LISTA_DE_STATUS = Object.keys(ROTULO_DO_STATUS);

/** Árvores antigas ou de resposta sem o campo contam como INVENTARIADA (é o padrão do servidor). */
export const statusDaArvore = (arvore) => arvore?.status || 'INVENTARIADA';
export const rotuloDoStatus = (status) => ROTULO_DO_STATUS[status] || status;
export const ehStatusFinal = (status) => STATUS_FINAIS.includes(status);

/** Filtro da lista: só as árvores com o status pedido; sem status, todas. */
export const filtrarPorStatus = (arvores = [], status = '') => (status ? arvores.filter((t) => statusDaArvore(t) === status) : arvores);

/** Valores iniciais dos campos de uma transição: confirmação desmarcada, o resto vazio, com o que já se sabe pelo histórico. */
export function valoresIniciais(campos = [], historico = []) {
    const v = {};
    for (const c of campos) v[c.nome] = c.tipo === 'confirmacao' ? false : '';
    // O órgão que emite a licença costuma ser o mesmo do requerimento já registrado (o mais recente primeiro no histórico).
    const requerimento = historico.find((h) => h.para === 'REQUERIMENTO_ENVIADO');
    if ('orgao_emissor' in v && requerimento?.dados?.orgao) v.orgao_emissor = requerimento.dados.orgao;
    return v;
}

/** O que falta preencher (para marcar na tela antes de enviar). O servidor valida de novo e é quem decide. */
export function pendencias(campos = [], valores = {}, motivo = '', motivoMinimo = null) {
    const p = {};
    for (const c of campos) {
        if (!c.obrigatorio) continue;
        const v = valores[c.nome];
        if (c.tipo === 'confirmacao' ? v !== true : v === undefined || v === null || String(v).trim() === '') p[c.nome] = 'Obrigatório';
    }
    if (motivoMinimo !== null && String(motivo || '').trim().length < motivoMinimo) p.motivo = `Informe ao menos ${motivoMinimo} caracteres`;
    return p;
}

/** Corpo de `dados` para o POST: só o que foi preenchido; a confirmação vai como true e o resto como digitado. */
export function montarDados(campos = [], valores = {}) {
    const dados = {};
    for (const c of campos) {
        const v = valores[c.nome];
        if (c.tipo === 'confirmacao') { if (v === true) dados[c.nome] = true; continue; }
        if (v === undefined || v === null || String(v).trim() === '') continue;
        dados[c.nome] = c.tipo === 'numero' ? Number(String(v).replace(',', '.')) : String(v).trim();
    }
    return dados;
}

/** Mensagem do servidor por campo, a partir do corpo 422 `{ campos: [{ campo, mensagem }] }`. */
export function errosPorCampo(corpo) {
    const m = {};
    for (const c of corpo?.campos || []) m[c.campo] = c.mensagem;
    return m;
}
