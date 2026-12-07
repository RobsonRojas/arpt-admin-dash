import { useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { api } from '../../services/api';
import { BASE, mensagemErro } from '../../utils/wood';

/** Marca "ocorre na Amazônia" (add-amazon-trees-guide): só o administrador, sempre com fonte citável. A IA nunca decide isso. */
export const FONTE_MIN = 3;
export const FONTE_MAX = 500;
export const LOTE_MAX = 500;
export const fonteValida = (t) => t.trim().length >= FONTE_MIN;

/** Uma espécie por linha (ou separada por ponto e vírgula); tira vazios e repetidos sem diferença de caixa. */
export function lerNomes(texto) {
    const vistos = new Set();
    const nomes = [];
    for (const bruto of String(texto ?? '').split(/[\n;]+/)) {
        const n = bruto.trim().replace(/\s+/g, ' ');
        const k = n.toLowerCase();
        if (n.length < 3 || vistos.has(k)) continue;
        vistos.add(k);
        nomes.push(n);
    }
    return nomes;
}

const CampoFonte = ({ valor, onChange, tocou }) => (
    <TextField fullWidth multiline minRows={2} label="Fonte da marcação" value={valor} onChange={(e) => onChange(e.target.value)}
        error={tocou && !fonteValida(valor)} inputProps={{ maxLength: FONTE_MAX }}
        helperText={tocou && !fonteValida(valor) ? `Informe a fonte (mínimo ${FONTE_MIN} caracteres).` : 'Lista, obra ou endereço que sustenta que a espécie ocorre na Amazônia. Aparece na curadoria.'} />
);

export function MarcarAmazoniaDialog({ especie, onClose, onDone }) {
    const [fonte, setFonte] = useState(especie.amazonia_fonte ?? '');
    const [tocou, setTocou] = useState(false);
    const [erro, setErro] = useState(null);
    const [enviando, setEnviando] = useState(false);
    const salvar = async () => {
        setTocou(true);
        if (!fonteValida(fonte)) return;
        setEnviando(true); setErro(null);
        try { await api.put(`${BASE}/species/${especie.id}/amazonia`, { fonte: fonte.trim() }); onDone(); }
        catch (e) { setErro(mensagemErro(e)); setEnviando(false); }
    };
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>{especie.ocorre_amazonia ? 'Alterar a fonte da marcação' : 'Marcar como da Amazônia'}</DialogTitle>
            <DialogContent>
                <Typography variant="body2" sx={{ mb: 2 }}><b>{especie.nome_principal_pt}</b> (<i>{especie.nome_cientifico}</i>)</Typography>
                {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
                <CampoFonte valor={fonte} onChange={setFonte} tocou={tocou} />
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancelar</Button>
                <Button variant="contained" disabled={enviando} onClick={salvar}>{especie.ocorre_amazonia ? 'Salvar fonte' : 'Marcar'}</Button>
            </DialogActions>
        </Dialog>
    );
}

export function DesmarcarAmazoniaDialog({ especie, onClose, onDone }) {
    const [erro, setErro] = useState(null);
    const [enviando, setEnviando] = useState(false);
    const confirmar = async () => {
        setEnviando(true); setErro(null);
        try { await api.delete(`${BASE}/species/${especie.id}/amazonia`); onDone(); }
        catch (e) { setErro(mensagemErro(e)); setEnviando(false); }
    };
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle>Desmarcar da Amazônia</DialogTitle>
            <DialogContent>
                {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
                <Typography variant="body2">
                    Desmarcar <b>{especie.nome_principal_pt}</b> tira do ar, agora, as edições aprovadas ou publicadas do guia de árvores da Amazônia sobre ela. Elas voltam para revisão. A espécie e o guia biofílico não mudam.
                </Typography>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancelar</Button>
                <Button variant="contained" color="error" disabled={enviando} onClick={confirmar}>Desmarcar</Button>
            </DialogActions>
        </Dialog>
    );
}

/** Lote por lista de nomes científicos: confere primeiro (nada é gravado) e só marca depois da confirmação. */
export function LoteAmazoniaDialog({ onClose, onDone }) {
    const [texto, setTexto] = useState('');
    const [fonte, setFonte] = useState('');
    const [tocou, setTocou] = useState(false);
    const [previa, setPrevia] = useState(null);
    const [erro, setErro] = useState(null);
    const [ocupado, setOcupado] = useState(false);
    const [feito, setFeito] = useState(null);
    const nomes = lerNomes(texto);
    // Mudou a lista ou a fonte depois de conferir: a prévia não vale mais para o que será gravado.
    const mudar = (set) => (v) => { set(v); setPrevia(null); };

    const conferir = async () => {
        setTocou(true);
        if (!fonteValida(fonte) || nomes.length === 0) return;
        if (nomes.length > LOTE_MAX) return setErro(`No máximo ${LOTE_MAX} espécies por vez.`);
        setOcupado(true); setErro(null);
        try { setPrevia((await api.post(`${BASE}/species/amazonia/lote/previa`, { nomes, fonte: fonte.trim() })).data); }
        catch (e) { setErro(mensagemErro(e)); }
        setOcupado(false);
    };
    const aplicar = async () => {
        setOcupado(true); setErro(null);
        try { setFeito((await api.post(`${BASE}/species/amazonia/lote`, { nomes, fonte: fonte.trim(), confirmar: true })).data); }
        catch (e) { setErro(mensagemErro(e)); }
        setOcupado(false);
    };

    if (feito) {
        return (
            <Dialog open onClose={onDone} fullWidth maxWidth="sm">
                <DialogTitle>Marcação concluída</DialogTitle>
                <DialogContent>
                    <Alert severity="success" sx={{ mb: 2 }}>{feito.marcadas} espécie(s) marcada(s) como da Amazônia.</Alert>
                    {feito.ja_marcadas > 0 && <Typography variant="body2">{feito.ja_marcadas} já estava(m) marcada(s); a fonte delas foi mantida.</Typography>}
                    {feito.nao_encontrados?.length > 0 && <Typography variant="body2" color="warning.main">{feito.nao_encontrados.length} nome(s) não encontrado(s) no cadastro e ignorado(s).</Typography>}
                </DialogContent>
                <DialogActions><Button variant="contained" onClick={onDone}>Fechar</Button></DialogActions>
            </Dialog>
        );
    }
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth="md">
            <DialogTitle>Marcar espécies da Amazônia em lote</DialogTitle>
            <DialogContent>
                <Typography variant="body2" sx={{ mb: 2 }}>Cole os nomes científicos, um por linha. Nada é gravado até você conferir o resumo e confirmar.</Typography>
                {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
                <TextField fullWidth multiline minRows={6} maxRows={14} label="Nomes científicos" placeholder={'Bertholletia excelsa\nDipteryx odorata'} value={texto} onChange={(e) => mudar(setTexto)(e.target.value)}
                    error={tocou && nomes.length === 0} helperText={tocou && nomes.length === 0 ? 'Informe ao menos um nome.' : `${nomes.length} nome(s) na lista (máximo ${LOTE_MAX}).`} sx={{ mb: 2 }} />
                <CampoFonte valor={fonte} onChange={mudar(setFonte)} tocou={tocou} />
                {ocupado && <CircularProgress size={22} sx={{ mt: 2 }} />}
                {previa && (
                    <Box sx={{ mt: 2 }} data-testid="previa-lote">
                        <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ mb: 1 }}>
                            <Chip color="success" label={`${previa.a_marcar.length} a marcar`} />
                            <Chip label={`${previa.ja_marcadas.length} já marcada(s)`} />
                            <Chip color={previa.nao_encontrados.length ? 'warning' : 'default'} label={`${previa.nao_encontrados.length} não encontrado(s)`} />
                            {previa.repetidos.length > 0 && <Chip label={`${previa.repetidos.length} repetido(s)`} />}
                        </Stack>
                        {previa.nao_encontrados.length > 0 && (
                            <Alert severity="warning" sx={{ mb: 1 }}>Não existem no cadastro (serão ignorados): {previa.nao_encontrados.join('; ')}</Alert>
                        )}
                        {previa.a_marcar.some((e) => !e.ativo || e.situacao === 'BLOQUEADA') && (
                            <Alert severity="info" sx={{ mb: 1 }}>
                                Algumas espécies estão inativas ou bloqueadas e serão marcadas, mas o guia não as usa enquanto estiverem assim: {previa.a_marcar.filter((e) => !e.ativo || e.situacao === 'BLOQUEADA').map((e) => e.nome_cientifico).join('; ')}
                            </Alert>
                        )}
                        {previa.a_marcar.length > 0 && (
                            <Typography variant="body2" color="text.secondary">Serão marcadas: {previa.a_marcar.slice(0, 12).map((e) => e.nome_cientifico).join('; ')}{previa.a_marcar.length > 12 ? ` e mais ${previa.a_marcar.length - 12}` : ''}.</Typography>
                        )}
                    </Box>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancelar</Button>
                {!previa && <Button variant="contained" disabled={ocupado} onClick={conferir}>Conferir lista</Button>}
                {previa && <Button variant="contained" disabled={ocupado || previa.a_marcar.length === 0} onClick={aplicar}>{previa.a_marcar.length === 0 ? 'Nada a marcar' : `Confirmar: marcar ${previa.a_marcar.length}`}</Button>}
            </DialogActions>
        </Dialog>
    );
}
