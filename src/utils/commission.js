import { parseBrNumber } from './numbers';

/** Comissão da plataforma própria por produto. O servidor valida de novo; aqui evita salvar o produto pela metade. */
export const JUSTIFICATIVA_MIN = 10;
export const JUSTIFICATIVA_MAX = 1000;
export const COMISSAO_VAZIA = { propria: false, percentual: '', justificativa: '', original: null };

export const pct = (v) => `${String(v).replace('.', ',')}%`;

export function comissaoDoServidor(efetiva) {
    if (efetiva?.origem !== 'PRODUTO') return COMISSAO_VAZIA;
    const original = { percentual: efetiva.percent, justificativa: efetiva.justificativa };
    return { propria: true, percentual: String(efetiva.percent).replace('.', ','), justificativa: efetiva.justificativa, original };
}

/** O que fazer ao salvar: nada, definir (`put`) ou voltar à global (`delete`); ou o erro de preenchimento. */
export function acaoDaComissao(form) {
    if (!form.propria) return form.original ? { acao: 'delete' } : { acao: null };
    const parsed = parseBrNumber(form.percentual, { min: 0, mensagemCampo: 'a comissão do produto' });
    if (parsed.error) return { error: parsed.error };
    if (parsed.value > 100 || Math.abs(parsed.value * 100 - Math.round(parsed.value * 100)) > 1e-6) {
        return { error: 'A comissão do produto deve ficar entre 0 e 100, com até duas casas.' };
    }
    const justificativa = form.justificativa.trim();
    if (justificativa.length < JUSTIFICATIVA_MIN || justificativa.length > JUSTIFICATIVA_MAX) {
        return { error: `Informe a justificativa da comissão, com ${JUSTIFICATIVA_MIN} a ${JUSTIFICATIVA_MAX} caracteres.` };
    }
    if (form.original && form.original.percentual === parsed.value && form.original.justificativa === justificativa) return { acao: null };
    return { acao: 'put', body: { percentual: parsed.value, justificativa } };
}
