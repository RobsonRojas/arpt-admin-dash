import { Box, Chip, Typography } from '@mui/material';

const NIVEIS = { PROIBIDA: ['madeira proibida', 'error'], REGRA_ESPECIAL: ['regra especial', 'warning'], PERGUNTE: ['madeira em dúvida', 'info'] };

/** Risco de coleta da madeira (nivel-de-risco-no-catalogo-de-especies). Sem risco não mostra nada: ausência de regra não é "liberada". */
export function RiscoChip({ nivel, sx }) {
    if (!NIVEIS[nivel]) return null;
    return <Chip size="small" color={NIVEIS[nivel][1]} label={NIVEIS[nivel][0]} sx={sx} />;
}

/** Aviso ao produtor e, só no painel, as normas (com as notas de conferência) e os links das fontes. */
export function RiscoDetalhe({ risco }) {
    if (!risco) return null;
    const normas = [...new Set(risco.regras.filter((r) => r.norma).map((r) => (r.uf ? `${r.norma} (${r.uf})` : r.norma)))];
    const fontes = [...new Map(risco.regras.map((r) => [r.fonte_url, r])).values()];
    return (
        <Box sx={{ my: 0.5 }}>
            <RiscoChip nivel={risco.nivel} sx={{ mr: 1 }} />
            <Typography variant="caption">
                {risco.aviso_pt}{fontes.map((r) => <span key={r.fonte_url}> <a href={r.fonte_url} target="_blank" rel="noreferrer">fonte ({r.conferida_em})</a></span>)}
            </Typography>
            {normas.length > 0 && <Typography variant="caption" display="block" color="text.secondary">Normas: {normas.join('; ')}</Typography>}
        </Box>
    );
}
