import React from 'react';
import { Alert, Box, FormControlLabel, Switch, TextField, Typography } from '@mui/material';
import { acaoDaComissao, JUSTIFICATIVA_MAX, JUSTIFICATIVA_MIN, pct } from '../utils/commission';

/** Comissão da ARPT neste produto, no cadastro e na edição. `value` e `onChange` são o formulário da comissão. */
export function ProductCommissionSection({ value, onChange, global, historico = [], error }) {
    const muda = !!acaoDaComissao(value).acao;
    return (
        <Box display="flex" flexDirection="column" gap={1.5} data-testid="product-commission">
            <Typography variant="subtitle2" color="text.secondary">Comissão da ARPT neste produto</Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <Typography variant="body2">
                Comissão global vigente: <strong>{global == null ? '—' : pct(global)}</strong>. A comissão própria substitui a global neste produto; a do dropshipper não muda.
            </Typography>
            <FormControlLabel
                control={<Switch checked={value.propria} disabled={!!error} onChange={(e) => onChange({ ...value, propria: e.target.checked })} />}
                label="Usar comissão própria neste produto"
            />
            {value.propria && (
                <>
                    <TextField label="Comissão própria (%)" value={value.percentual} required inputProps={{ inputMode: 'decimal' }}
                        onChange={(e) => onChange({ ...value, percentual: e.target.value })} />
                    <TextField label="Justificativa da comissão" value={value.justificativa} required multiline rows={3}
                        inputProps={{ maxLength: JUSTIFICATIVA_MAX }} onChange={(e) => onChange({ ...value, justificativa: e.target.value })}
                        helperText={`O produtor lê este texto. Mínimo de ${JUSTIFICATIVA_MIN} caracteres.`} />
                </>
            )}
            {muda && <Alert severity="info">Ao salvar, o produtor deste produto é avisado por e-mail e no app Manejar.</Alert>}
            {historico.length > 0 && (
                <Box>
                    <Typography variant="caption" color="text.secondary">Histórico</Typography>
                    {historico.map((v) => (
                        <Typography key={v.id} variant="caption" display="block">
                            {new Date(v.created_at).toLocaleString('pt-BR')} · {v.percentual === null ? 'voltou à global' : pct(v.percentual)} · {v.criado_por}
                            {v.justificativa ? ` · ${v.justificativa}` : ''}
                        </Typography>
                    ))}
                </Box>
            )}
        </Box>
    );
}
