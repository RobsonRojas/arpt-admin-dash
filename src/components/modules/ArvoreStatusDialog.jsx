import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel,
    FormHelperText, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import {
    COR_DO_STATUS, ehStatusFinal, errosPorCampo, montarDados, pendencias, rotuloDoStatus, statusDaArvore, valoresIniciais,
} from '../../utils/arvoreStatus';

/**
 * editar-arvore-inventario-com-status (3.2). Atualiza o status de uma árvore do inventário.
 * O servidor é a fonte da regra: `proximos_status` traz, para o tipo da árvore, cada destino e os campos que ele exige.
 * Em recusa (409/422) o formulário continua aberto com o que foi digitado.
 *
 * Props: `treeId`, `open`, `onClose`, `onChanged(arvore)` e as três chamadas do AdminContext
 * (`carregar` = getTreeDetail, `historico` = getTreeStatusHistory, `mudar` = changeTreeStatus), todas devolvendo `{ ok, status, data }`.
 */
export const ArvoreStatusDialog = ({ treeId, open, onClose, onChanged, carregar, historico: buscarHistorico, mudar }) => {
    const [detalhe, setDetalhe] = useState(null);
    const [historico, setHistorico] = useState([]);
    const [carregando, setCarregando] = useState(false);
    const [erroDeCarga, setErroDeCarga] = useState('');
    const [para, setPara] = useState('');
    const [valores, setValores] = useState({});
    const [motivo, setMotivo] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [aviso, setAviso] = useState(null); // { tipo: 'error' | 'warning', mensagem, lista? }
    const [errosServidor, setErrosServidor] = useState({});
    const [tentou, setTentou] = useState(false);

    const recarregar = useCallback(async () => {
        setCarregando(true);
        setErroDeCarga('');
        const [d, h] = await Promise.all([carregar(treeId), buscarHistorico(treeId)]);
        if (d.ok) setDetalhe(d.data); else setErroDeCarga(d.data?.message || 'Não foi possível carregar a árvore.');
        setHistorico(h.ok ? (h.data?.data || []) : []);
        setCarregando(false);
        return { detalhe: d.ok ? d.data : null, historico: h.ok ? (h.data?.data || []) : [] };
    }, [carregar, buscarHistorico, treeId]);

    useEffect(() => {
        if (!open || !treeId) return;
        setPara(''); setValores({}); setMotivo(''); setAviso(null); setErrosServidor({}); setTentou(false);
        recarregar();
    }, [open, treeId, recarregar]);

    const atual = detalhe ? statusDaArvore(detalhe) : '';
    const destinos = detalhe?.proximos_status || [];
    const passo = useMemo(() => destinos.find((d) => d.para === para) || null, [destinos, para]);
    const faltas = useMemo(
        () => (passo ? pendencias(passo.campos, valores, motivo, passo.motivo_obrigatorio ? passo.motivo_minimo : null) : {}),
        [passo, valores, motivo],
    );

    const escolher = (novo) => {
        setPara(novo);
        setAviso(null); setErrosServidor({}); setTentou(false); setMotivo('');
        const p = destinos.find((d) => d.para === novo);
        setValores(p ? valoresIniciais(p.campos, historico) : {});
    };

    const enviar = async () => {
        setTentou(true);
        if (!passo || Object.keys(faltas).length > 0) return;
        setEnviando(true);
        setAviso(null); setErrosServidor({});
        const r = await mudar(treeId, { de: atual, para: passo.para, motivo: motivo.trim() || undefined, dados: montarDados(passo.campos, valores) });
        setEnviando(false);
        if (r.ok) {
            if (onChanged) onChanged({ ...detalhe, ...r.data, status: r.data.status });
            if (onClose) onClose();
            return;
        }
        const corpo = r.data || {};
        if (r.status === 409) setAviso({ tipo: 'warning', mensagem: corpo.message || 'O status desta árvore mudou. Atualize a tela e tente de novo.', recarregar: true });
        else if (r.status === 422 && Array.isArray(corpo.campos)) {
            setErrosServidor(errosPorCampo(corpo));
            setAviso({ tipo: 'error', mensagem: corpo.message || 'Dados do passo ausentes ou inválidos.', lista: corpo.campos.map((c) => c.mensagem) });
        } else setAviso({ tipo: 'error', mensagem: corpo.message || 'Não foi possível atualizar o status.' });
    };

    const atualizarTela = async () => {
        const r = await recarregar();
        setAviso(null);
        const p = (r.detalhe?.proximos_status || []).find((d) => d.para === para);
        if (!p) { setPara(''); setValores({}); } // o destino escolhido já não vale para o novo status: o digitado em campos iguais fica ao escolher outro
    };

    const erroDoCampo = (nome) => errosServidor[nome] || (tentou ? faltas[nome] : undefined);

    const campo = (c) => {
        const erro = erroDoCampo(c.nome);
        const comum = { fullWidth: true, size: 'small', required: c.obrigatorio, error: !!erro, helperText: erro || c.ajuda };
        const mudarValor = (v) => setValores((s) => ({ ...s, [c.nome]: v }));
        if (c.tipo === 'confirmacao') {
            return (
                <Box key={c.nome}>
                    <FormControlLabel control={<Checkbox checked={valores[c.nome] === true} onChange={(e) => mudarValor(e.target.checked)} />} label={c.rotulo} />
                    {erro && <FormHelperText error>{erro}</FormHelperText>}
                </Box>
            );
        }
        if (c.tipo === 'escolha') {
            return (
                <TextField key={c.nome} {...comum} select label={c.rotulo} value={valores[c.nome] ?? ''} onChange={(e) => mudarValor(e.target.value)}>
                    {(c.opcoes || []).map((o) => <MenuItem key={o.valor} value={o.valor}>{o.rotulo}</MenuItem>)}
                </TextField>
            );
        }
        if (c.tipo === 'data') {
            return <TextField key={c.nome} {...comum} type="date" label={c.rotulo} value={valores[c.nome] ?? ''} InputLabelProps={{ shrink: true }} onChange={(e) => mudarValor(e.target.value)} />;
        }
        if (c.tipo === 'numero') {
            return <TextField key={c.nome} {...comum} type="number" label={c.rotulo} value={valores[c.nome] ?? ''} inputProps={{ step: '0.01', min: 0 }} onChange={(e) => mudarValor(e.target.value)} />;
        }
        return <TextField key={c.nome} {...comum} label={c.rotulo} value={valores[c.nome] ?? ''} onChange={(e) => mudarValor(e.target.value)} />;
    };

    const resumoDosDados = (d) => Object.entries(d || {}).filter(([k]) => k !== 'confirmacao').map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v === true ? 'sim' : v}`).join(' · ');

    return (
        <Dialog open={!!open} onClose={enviando ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="arvore-status-titulo">
            <DialogTitle id="arvore-status-titulo">Atualizar status da árvore{detalhe?.number ? ` nº ${detalhe.number}` : ''}</DialogTitle>
            <DialogContent dividers>
                {carregando && !detalhe && <Box display="flex" justifyContent="center" py={4}><CircularProgress size={28} /></Box>}
                {erroDeCarga && <Alert severity="error">{erroDeCarga}</Alert>}
                {detalhe && (
                    <Box display="flex" flexDirection="column" gap={2}>
                        <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                            <Typography variant="body2">Status atual:</Typography>
                            <Chip label={rotuloDoStatus(atual)} color={COR_DO_STATUS[atual] || 'default'} size="small" />
                            <Typography variant="caption" color="text.secondary">{detalhe.tipo === 'CAIDA' ? 'Árvore caída' : 'Árvore de manejo'}</Typography>
                        </Box>

                        {aviso && (
                            <Alert severity={aviso.tipo} action={aviso.recarregar ? <Button color="inherit" size="small" onClick={atualizarTela}>Atualizar</Button> : undefined}>
                                {aviso.mensagem}
                                {aviso.lista && <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{aviso.lista.map((m, i) => <li key={i}>{m}</li>)}</ul>}
                            </Alert>
                        )}

                        {ehStatusFinal(atual) || destinos.length === 0 ? (
                            <Alert severity="info">Esta árvore está em um status final ({rotuloDoStatus(atual)}). Não há próximos passos.</Alert>
                        ) : (
                            <>
                                <TextField select size="small" fullWidth label="Novo status" value={destinos.some((d) => d.para === para) ? para : ''} onChange={(e) => escolher(e.target.value)}>
                                    {destinos.map((d) => <MenuItem key={d.para} value={d.para}>{d.rotulo}</MenuItem>)}
                                </TextField>
                                {passo && (
                                    <Box display="flex" flexDirection="column" gap={2}>
                                        {passo.campos.map(campo)}
                                        <TextField
                                            size="small" fullWidth multiline minRows={2} label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
                                            required={passo.motivo_obrigatorio} error={!!erroDoCampo('motivo')}
                                            helperText={erroDoCampo('motivo') || (passo.motivo_obrigatorio ? `Ao menos ${passo.motivo_minimo} caracteres` : 'Opcional')}
                                        />
                                    </Box>
                                )}
                            </>
                        )}

                        <Divider />
                        <Typography variant="subtitle2">Histórico de status</Typography>
                        {historico.length === 0 ? (
                            <Typography variant="body2" color="text.secondary">Nenhuma mudança registrada.</Typography>
                        ) : (
                            <Table size="small" aria-label="Histórico de status">
                                <TableHead><TableRow><TableCell>Quando</TableCell><TableCell>Mudança</TableCell><TableCell>Por</TableCell><TableCell>Detalhes</TableCell></TableRow></TableHead>
                                <TableBody>
                                    {historico.map((h) => (
                                        <TableRow key={h.id}>
                                            <TableCell>{new Date(h.created_at).toLocaleString('pt-BR')}</TableCell>
                                            <TableCell>{h.de_rotulo || rotuloDoStatus(h.de)} → {h.para_rotulo || rotuloDoStatus(h.para)}</TableCell>
                                            <TableCell>{h.user_id || '-'}</TableCell>
                                            <TableCell>{[h.motivo, resumoDosDados(h.dados)].filter(Boolean).join(' — ') || '-'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </Box>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={enviando}>Fechar</Button>
                {detalhe && !ehStatusFinal(atual) && destinos.length > 0 && (
                    <Button variant="contained" onClick={enviar} disabled={!passo || enviando}>
                        {enviando ? 'Salvando…' : 'Salvar status'}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    );
};

export default ArvoreStatusDialog;
