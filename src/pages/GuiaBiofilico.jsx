import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Switch, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Typography, FormControlLabel,
} from '@mui/material';
import { api } from '../services/api';

/** add-biophilic-weekly-guide, grupo 5: curadoria das edições, comentários denunciados, funil e cômodos. */
export const BASE = '/admin/guia';
export const ESTADOS = ['rascunho_ia', 'em_revisao', 'aprovada', 'publicada', 'arquivada'];
export const ROTULO_ESTADO = { rascunho_ia: 'Rascunho da IA', em_revisao: 'Em revisão', aprovada: 'Aprovada', publicada: 'Publicada', arquivada: 'Arquivada' };
export const erroDe = (err, padrao) => {
  const d = err?.response?.data;
  return d?.error || d?.message || (err?.daTarefa ? err.message : null) || padrao;
};

/** corrigir-geracao-do-guia-biofilico-com-timeout: a IA roda em segundo plano; o painel consulta o estado da tarefa a cada 3 s, com limite. */
export const INTERVALO_TAREFA_MS = 3000;
export const LIMITE_TAREFA_MS = 6 * 60 * 1000;
export async function aguardarTarefa(id, { intervalo = INTERVALO_TAREFA_MS, limite = LIMITE_TAREFA_MS, continuar = () => true } = {}) {
  const inicio = Date.now();
  const falha = (msg) => Object.assign(new Error(msg), { daTarefa: true });
  while (continuar()) {
    try {
      const t = (await api.get(`${BASE}/tarefas/${id}`)).data;
      if (t.estado === 'concluida') return t;
      if (t.estado === 'falhou') throw falha(t.erro || 'A geração falhou.');
    } catch (e) {
      if (e?.daTarefa || e?.response?.status === 404) throw e; // erro de rede numa consulta não derruba o acompanhamento
    }
    if (Date.now() - inicio > limite) throw falha('A geração está demorando mais que o normal. Reabra esta tela em instantes: se terminou, o resultado já está na lista.');
    await new Promise((r) => setTimeout(r, intervalo));
  }
  return null;
}
/** add-amazon-trees-guide: a mesma tela atende os dois guias. Sem `guia`, é o biofílico, e as chamadas dele não mudam. */
export const GUIAS = { biofilico: 'Guia de design biofílico', arvores_amazonia: 'Árvores da Amazônia' };
export const ehArvores = (guia) => guia === 'arvores_amazonia';
const paramGuia = (guia) => (ehArvores(guia) ? { guia } : {});
/** Conteúdo de um idioma como a API aceita: o guia de árvores não tem dicas nem checklist (a API recusa lista vazia). */
export const corpoDoLocale = (x, arvores) => (arvores
  ? { titulo: x.titulo, subtitulo: x.subtitulo, corpo: x.corpo, seo_titulo: x.seo_titulo, seo_descricao: x.seo_descricao }
  : { titulo: x.titulo, subtitulo: x.subtitulo, corpo: x.corpo, dicas: linhas(x.dicas), checklist: linhas(x.checklist), seo_titulo: x.seo_titulo, seo_descricao: x.seo_descricao });
const quando = (v) => (v ? new Date(v).toLocaleString('pt-BR') : '—');
/** Uma linha por item: o texto do editor vira lista (linhas em branco somem) e volta. */
export const linhas = (txt) => String(txt ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
export const daLista = (l) => (Array.isArray(l) ? l.join('\n') : '');
/** `datetime-local` → ISO (ou null). */
export const paraIso = (v) => (v ? new Date(v).toISOString() : null);

function Estoque({ estoque }) {
  if (!estoque) return null;
  return (
    <Alert severity={estoque.abaixo_do_minimo ? 'warning' : 'success'} sx={{ mb: 2 }}>
      Edições aprovadas à frente: <strong>{estoque.aprovadas}</strong> (mínimo {estoque.minimo}).
      {estoque.abaixo_do_minimo && ' Estoque baixo: aprove mais edições.'}
    </Alert>
  );
}

function SeletorEspecies({ valor, onChange, nomesIniciais, arvores = false }) {
  const [opcoes, setOpcoes] = useState([]);
  const [busca, setBusca] = useState('');
  useEffect(() => {
    if (busca.trim().length < 2) return undefined;
    const t = setTimeout(async () => {
      try { setOpcoes((await api.get('/api/v1/admin/wood/species', { params: { q: busca, ativo: 'true', por_pagina: 20, ...(arvores ? { amazonia: 'true' } : {}) } })).data.especies.filter((e) => e.situacao !== 'BLOQUEADA')); } catch { setOpcoes([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [busca]);
  const todas = useMemo(() => { const m = new Map(); [...nomesIniciais, ...opcoes].forEach((e) => m.set(e.id, e)); return [...m.values()]; }, [nomesIniciais, opcoes]);
  return (
    <Autocomplete multiple options={todas} value={todas.filter((e) => valor.includes(e.id))} getOptionLabel={(e) => `${e.nome_principal_pt} (${e.nome_cientifico})`}
      isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={(x) => x} onInputChange={(_, v) => setBusca(v)}
      onChange={(_, v) => onChange((arvores ? v.slice(-1) : v.slice(0, 4)).map((e) => e.id))}
      renderInput={(p) => <TextField {...p} label={arvores ? 'Espécie da edição (uma)' : 'Espécies da edição (até 4)'} size="small" helperText={arvores ? 'Só aparecem espécies marcadas como da Amazônia, ativas e não bloqueadas.' : 'Busque pelo nome. Espécie bloqueada não aparece.'} />} />
  );
}

function Proposta({ p, onSalvar, onRegenerar, onRemover, desabilitado }) {
  const [f, setF] = useState({ tipo_peca: p.tipo_peca, argumento_pt: p.argumento_pt, argumento_en: p.argumento_en ?? '', produto_id: p.produto_id ?? '' });
  useEffect(() => { setF({ tipo_peca: p.tipo_peca, argumento_pt: p.argumento_pt, argumento_en: p.argumento_en ?? '', produto_id: p.produto_id ?? '' }); }, [p]);
  const cta = p.cta_preview;
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1}>
        <TextField size="small" label="Tipo de peça" value={f.tipo_peca} onChange={(e) => setF({ ...f, tipo_peca: e.target.value })} inputProps={{ maxLength: 80 }} />
        <TextField size="small" label="Argumento (PT)" value={f.argumento_pt} multiline minRows={2} onChange={(e) => setF({ ...f, argumento_pt: e.target.value })} />
        <TextField size="small" label="Argumento (EN)" value={f.argumento_en} multiline minRows={2} onChange={(e) => setF({ ...f, argumento_en: e.target.value })} />
        <Stack direction="row" spacing={1} alignItems="center">
          <TextField size="small" type="number" label="ID do produto no catálogo" value={f.produto_id} onChange={(e) => setF({ ...f, produto_id: e.target.value })} sx={{ width: 220 }} />
          {p.produto_sugerido_id && !p.produto_confirmado && <Chip size="small" color="info" label={`IA sugeriu o produto ${p.produto_sugerido_id}`} onClick={() => setF({ ...f, produto_id: p.produto_sugerido_id })} />}
          {p.produto_confirmado ? <Chip size="small" color="success" label="Vínculo confirmado" /> : <Chip size="small" label="Sem vínculo (inspiração)" />}
        </Stack>
        <Typography variant="caption" color="text.secondary">
          Prévia do botão de compra (Brasil): {cta?.comprar ? `aparece${cta.preco ? ` — R$ ${Number(cta.preco.valor).toFixed(2)}` : ''}` : `não aparece${cta?.motivo ? ` (${cta.motivo})` : ''}`}.
          O vínculo só vale depois de salvo aqui; a venda é decidida pelo servidor a cada leitura.
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button size="small" variant="contained" disabled={desabilitado}
            onClick={() => onSalvar(p.id, { tipo_peca: f.tipo_peca, argumento_pt: f.argumento_pt, argumento_en: f.argumento_en || null, produto_id: f.produto_id === '' ? null : Number(f.produto_id) })}>Salvar proposta</Button>
          <Button size="small" disabled={desabilitado} onClick={() => onRegenerar(p.id)}>Regenerar com IA</Button>
          <Button size="small" color="error" disabled={desabilitado} onClick={() => onRemover(p.id)}>Remover</Button>
        </Stack>
      </Stack>
    </Paper>
  );
}

/** corrigir-estilo-e-gerar-imagens-no-guia-biofilico, 3.3: fotos registradas das espécies da edição, com crédito e a recusa da que estiver errada. */
export const ROTULO_QUALIDADE = { campo: 'foto de campo', exsicata: 'herbário (não aparece no guia)' };
export function FotosDasEspecies({ especies, onRecusar, desabilitado }) {
  const comFoto = especies.filter((e) => e.foto);
  return (
    <Box data-testid="fotos-das-especies">
      <Typography variant="subtitle2">Fotos das espécies</Typography>
      {comFoto.length === 0 && <Typography variant="body2" color="text.secondary">Nenhuma espécie desta edição tem foto registrada. Elas aparecem na página só quando há foto de campo com licença aberta.</Typography>}
      <Stack spacing={1} sx={{ mt: 1 }}>
        {comFoto.map((e) => (
          <Stack key={e.id} direction="row" spacing={2} alignItems="center">
            <img src={e.foto.url} alt={`${e.nome_principal_pt} (${e.nome_cientifico})`} loading="lazy" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 4 }} />
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2"><strong>{e.nome_principal_pt}</strong> <em>{e.nome_cientifico}</em></Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Foto: {e.foto.autor ? `${e.foto.autor} · ` : ''}{e.foto.licenca} · {ROTULO_QUALIDADE[e.foto.qualidade] ?? 'sem classe'}
                {e.foto.fonte_url && <> · <a href={e.foto.fonte_url} target="_blank" rel="noopener noreferrer">origem</a></>}
              </Typography>
              <Chip size="small" color={e.foto.aparece_no_guia ? 'success' : 'default'} label={e.foto.aparece_no_guia ? 'Aparece na página' : 'Não aparece na página'} />
            </Box>
            <Button size="small" color="error" variant="outlined" disabled={desabilitado} onClick={() => onRecusar(e)}>Recusar foto</Button>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

/** corrigir-estilo-e-gerar-imagens-no-guia-biofilico, 5.4: ilustrações por IA da edição (capa e ambientação), geradas só quando o curador pede. */
export const ROTULO_PAPEL = { capa: 'Capa', ambiente: 'Ambientação' };
export function BlocoImagens({ imagens, ocupado, aviso, onGerar, onRemover }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2 }} data-testid="bloco-imagens">
      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 1 }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>Imagens</Typography>
        <Button size="small" variant="outlined" disabled={ocupado} onClick={onGerar}>{ocupado ? 'Gerando imagens…' : 'Gerar imagens'}</Button>
      </Stack>
      {aviso && <Alert severity="warning" sx={{ mb: 1 }} data-testid="aviso-imagens">{aviso}</Alert>}
      {imagens.length === 0 && <Typography variant="body2" color="text.secondary">Sem ilustrações. A IA só gera imagens quando você clica em "Gerar imagens".</Typography>}
      <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap>
        {imagens.map((i) => (
          <Box key={i.papel} sx={{ width: 200 }}>
            <img src={i.url} alt={`${ROTULO_PAPEL[i.papel] ?? i.papel} da edição`} loading="lazy" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 4 }} />
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Typography variant="caption">{ROTULO_PAPEL[i.papel] ?? i.papel} · ilustração por IA</Typography>
              <Button size="small" color="error" disabled={ocupado} onClick={() => onRemover(i)}>Remover</Button>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}

function Previa({ d }) {
  const pt = d.pt;
  if (!pt) return <Typography>Sem versão PT.</Typography>;
  return (
    <Box>
      <Alert severity="info" sx={{ mb: 2 }}>Prévia do conteúdo da página pública (PT). O visual final é o da página; o botão de compra é decidido pelo servidor na hora da leitura.</Alert>
      <Typography variant="h5">{pt.titulo}</Typography>
      <Typography color="text.secondary">{pt.subtitulo}</Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap', my: 2 }}>{pt.corpo}</Typography>
      <Typography variant="subtitle2">{ehArvores(d.edicao.guia) ? 'Espécie' : 'Madeiras'}</Typography>
      <Typography sx={{ mb: 1 }}>{d.especies.map((e) => `${e.nome_principal_pt} (${e.nome_cientifico})`).join(', ') || '—'}</Typography>
      {ehArvores(d.edicao.guia) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Nome científico, situação, produtos e árvores manejadas vêm do cadastro a cada leitura; a foto só aparece se estiver conferida e com licença.</Typography>}
      {!ehArvores(d.edicao.guia) && <>
      <Typography variant="subtitle2">Dicas</Typography>
      <ul>{(pt.dicas || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
      <Typography variant="subtitle2">Checklist</Typography>
      <ul>{(pt.checklist || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
      <Typography variant="subtitle2">Propostas</Typography>
      {d.propostas.map((p) => (
        <Box key={p.id} sx={{ mb: 1 }}><strong>{p.tipo_peca}</strong> — {p.argumento_pt} <Chip size="small" label={p.cta_preview?.comprar ? 'Com botão de compra' : 'Inspiração'} /></Box>
      ))}
      </>}
    </Box>
  );
}

function Editor({ id, onFechar, onMudou }) {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [aba, setAba] = useState(0);
  const [pt, setPt] = useState({});
  const [en, setEn] = useState({});
  const [meta, setMeta] = useState({ trilha: '', comodo_id: '', especie_ids: [] });
  const [comodos, setComodos] = useState([]);
  const [agenda, setAgenda] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [progresso, setProgresso] = useState('');
  const [gerandoImagens, setGerandoImagens] = useState(false);
  const [avisoImagens, setAvisoImagens] = useState('');

  const aplicar = useCallback((dados) => {
    setD(dados);
    const l = (t) => (t ? { titulo: t.titulo, subtitulo: t.subtitulo ?? '', corpo: t.corpo, dicas: daLista(t.dicas), checklist: daLista(t.checklist), seo_titulo: t.seo_titulo ?? '', seo_descricao: t.seo_descricao ?? '' } : {});
    setPt(l(dados.pt)); setEn({ ...l(dados.en), aprovada: !!dados.en?.aprovada });
    setMeta({ trilha: dados.edicao.trilha ?? '', comodo_id: dados.edicao.comodo_id ?? '', especie_ids: dados.especies.map((e) => e.id) });
    setAgenda(dados.edicao.agendada_para ? new Date(new Date(dados.edicao.agendada_para).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
  }, []);
  const carregar = useCallback(async () => {
    try { aplicar((await api.get(`${BASE}/edicoes/${id}`)).data); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar a edição.')); }
  }, [id, aplicar]);
  useEffect(() => { carregar(); api.get(`${BASE}/comodos`).then((r) => setComodos(r.data)).catch(() => {}); }, [carregar]);

  const rodar = async (fn, msg) => {
    setOcupado(true); setErro(''); setOk('');
    try {
      const r = await fn();
      if (r?.data?.tarefa) { setProgresso('A IA está trabalhando… (pode levar até 1 minuto)'); await aguardarTarefa(r.data.tarefa.id); await carregar(); }
      else if (r?.data?.edicao) aplicar(r.data); else await carregar();
      if (msg) setOk(msg); onMudou();
    } catch (e) { setErro(erroDe(e, 'Não foi possível concluir.')); } finally { setOcupado(false); setProgresso(''); }
  };
  /** Ao abrir a edição, retoma uma tradução que ainda esteja rodando (o curador pode ter saído da tela). */
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const t = (await api.get(`${BASE}/tarefas/ativa`, { params: { tipo: 'traduzir', alvo_id: id } })).data?.tarefa;
        if (!t || !vivo) return;
        setOcupado(true); setProgresso('Tradução em andamento… (pode levar até 1 minuto)');
        await aguardarTarefa(t.id, { continuar: () => vivo });
        if (vivo) { await carregar(); setOk('Tradução gerada. Revise e aprove.'); onMudou(); }
      } catch (e) { if (vivo) setErro(erroDe(e, 'A tradução falhou.')); } finally { if (vivo) { setOcupado(false); setProgresso(''); } }
    })();
    return () => { vivo = false; };
  }, [id]);
  const arvores = ehArvores(d?.edicao.guia);
  /** "Gerar imagens": tarefa em segundo plano; o aviso de falha da ilustração vem do resultado da tarefa (o texto da edição nunca é afetado). */
  const gerarImagens = async () => {
    setGerandoImagens(true); setErro(''); setOk(''); setAvisoImagens('');
    try {
      const r = await api.post(`${BASE}/edicoes/${id}/imagens/gerar`);
      const t = await aguardarTarefa(r.data.tarefa.id);
      const res = t?.resultado?.imagens;
      if (res?.motivo) setAvisoImagens(res.motivo);
      else if (res && res.gerou === 0 && res.falhou === 0) setOk('A edição já tem as ilustrações.');
      await carregar(); onMudou();
    } catch (e) { setErro(erroDe(e, 'Não foi possível gerar as imagens.')); } finally { setGerandoImagens(false); }
  };
  const removerImagem = (img) => {
    if (!window.confirm(`Remover a imagem de ${ROTULO_PAPEL[img.papel] ?? img.papel}? O arquivo é apagado.`)) return;
    rodar(() => api.delete(`${BASE}/edicoes/${id}/imagens/${img.papel}`), 'Imagem removida.');
  };
  const corpoLocale = (x) => corpoDoLocale(x, arvores);
  const salvar = () => rodar(() => api.patch(`${BASE}/edicoes/${id}`, {
    ...(arvores ? {} : { trilha: meta.trilha || null, comodo_id: meta.comodo_id === '' ? null : Number(meta.comodo_id) }), especie_ids: meta.especie_ids,
    pt: corpoLocale(pt), ...(d?.en ? { en: { ...corpoLocale(en), aprovada: en.aprovada } } : {}),
  }), 'Salvo.');
  const estado = d?.edicao.estado;
  const bloqueantes = (d?.alertas || []).filter((a) => a.bloqueante);
  const semBase = (d?.alertas || []).filter((a) => a.tipo === 'afirmacao_sem_base');
  const outrosAlertas = (d?.alertas || []).filter((a) => a.tipo !== 'afirmacao_sem_base');
  const desabilitado = ocupado || estado === 'arquivada';

  const campo = (estadoLocal, set, k, rotulo, extra = {}) => <TextField size="small" label={rotulo} value={estadoLocal[k] ?? ''} onChange={(e) => set({ ...estadoLocal, [k]: e.target.value })} fullWidth {...extra} />;
  const bloco = (x, set) => (
    <Stack spacing={1.5} sx={{ mt: 1 }}>
      {campo(x, set, 'titulo', 'Título', { inputProps: { maxLength: 200 } })}
      {campo(x, set, 'subtitulo', 'Subtítulo', { inputProps: { maxLength: 300 } })}
      {campo(x, set, 'corpo', 'Texto (Markdown simples)', { multiline: true, minRows: 8 })}
      {!arvores && campo(x, set, 'dicas', 'Dicas (uma por linha)', { multiline: true, minRows: 3 })}
      {!arvores && campo(x, set, 'checklist', 'Checklist (um item por linha, de 3 a 12)', { multiline: true, minRows: 4 })}
      {campo(x, set, 'seo_titulo', 'Título para busca (SEO)', { inputProps: { maxLength: 120 } })}
      {campo(x, set, 'seo_descricao', 'Descrição para busca (SEO)', { inputProps: { maxLength: 300 } })}
    </Stack>
  );

  return (
    <Dialog open onClose={onFechar} fullWidth maxWidth="lg">
      <DialogTitle>{d ? `Edição ${d.edicao.numero} — ${ROTULO_ESTADO[estado]}` : 'Edição'}</DialogTitle>
      <DialogContent dividers>
        {!d && !erro && <CircularProgress />}
        {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
        {progresso && <Alert severity="info" icon={<CircularProgress size={18} />} sx={{ mb: 2 }}>{progresso}</Alert>}
        {ok && <Alert severity="success" sx={{ mb: 2 }}>{ok}</Alert>}
        {d && (
          <>
            {d.especies_impedidas.length > 0 && <Alert severity="error" sx={{ mb: 2 }}>{arvores ? 'A espécie desta edição está bloqueada, inativa ou deixou de ser marcada como da Amazônia. Troque a espécie para aprovar ou publicar.' : 'Há espécie bloqueada ou inativa nesta edição. Troque a espécie para aprovar ou publicar.'}</Alert>}
            {arvores && d.especies.length > 0 && (
              <Alert severity="info" sx={{ mb: 2 }} data-testid="fonte-da-marcacao">
                {d.especies.map((e) => <div key={e.id}><strong>{e.nome_principal_pt}</strong> está marcada como da Amazônia. Fonte: {e.amazonia_fonte ? e.amazonia_fonte : <em>sem fonte registrada</em>}.</div>)}
              </Alert>
            )}
            {outrosAlertas.length > 0 && (
              <Alert severity={bloqueantes.length ? 'error' : 'warning'} sx={{ mb: 2 }}>
                <strong>{bloqueantes.length ? 'Bloqueiam a aprovação:' : 'Atenção:'}</strong>
                <ul style={{ margin: 0 }}>{outrosAlertas.map((a, i) => <li key={i}>{a.bloqueante ? '⛔ ' : ''}{a.onde}: {a.detalhe}</li>)}</ul>
              </Alert>
            )}
            {semBase.length > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }} data-testid="alertas-sem-base">
                <strong>Afirmações sem base no cadastro ({semBase.length}):</strong> confira cada uma numa fonte ou remova do texto. Ao aprovar você confirma que revisou.
                <ul style={{ margin: 0 }}>{semBase.map((a, i) => <li key={i}>{a.onde}: {a.detalhe}</li>)}</ul>
              </Alert>
            )}
            {!arvores && <BlocoImagens imagens={d.imagens || []} ocupado={ocupado || gerandoImagens} aviso={avisoImagens} onGerar={gerarImagens} onRemover={removerImagem} />}
            <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 1 }}>
              <Tab label="Português" /><Tab label="English" /><Tab label={arvores ? 'Espécie' : 'Espécies e cômodo'} /><Tab label={arvores ? 'Propostas (não se aplica)' : `Propostas (${d.propostas.length})`} disabled={arvores} /><Tab label="Prévia" /><Tab label="Histórico" />
            </Tabs>
            {aba === 0 && bloco(pt, setPt)}
            {aba === 1 && (d.en ? (
              <>
                <FormControlLabel sx={{ mt: 1 }} control={<Switch checked={!!en.aprovada} onChange={(e) => setEn({ ...en, aprovada: e.target.checked })} />} label="Versão EN aprovada (só então ela é publicada)" />
                {bloco(en, setEn)}
              </>
            ) : (
              <Box sx={{ mt: 2 }}><Typography sx={{ mb: 1 }}>Não há versão em inglês. Sem ela, a edição é publicada só em português.</Typography>
                <Button variant="outlined" disabled={desabilitado} onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/traduzir`), 'Tradução gerada. Revise e aprove.')}>Gerar EN com IA</Button></Box>
            ))}
            {aba === 1 && d.en && <Button sx={{ mt: 1 }} disabled={desabilitado} onClick={() => { if (window.confirm('O texto em inglês atual (inclusive o que você editou) será substituído pela nova tradução. Continuar?')) rodar(() => api.post(`${BASE}/edicoes/${id}/traduzir`), 'Tradução refeita. Revise e aprove.'); }}>Refazer EN com IA (substitui o texto atual)</Button>}
            {aba === 2 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                <SeletorEspecies arvores={arvores} valor={meta.especie_ids} onChange={(v) => setMeta({ ...meta, especie_ids: v })} nomesIniciais={d.especies} />
                {!arvores && <FotosDasEspecies especies={d.especies} desabilitado={desabilitado} onRecusar={(e) => { if (window.confirm(`Recusar a foto de ${e.nome_principal_pt}? Ela não será registrada de novo pela pesquisa de fotos.`)) rodar(() => api.post(`${BASE}/especies/${e.id}/foto/recusar`), 'Foto recusada.'); }} />}
                {!arvores && <>
                <TextField select SelectProps={{ native: true }} size="small" label="Cômodo" value={meta.comodo_id} onChange={(e) => setMeta({ ...meta, comodo_id: e.target.value })}>
                  <option value="">—</option>{comodos.filter((c) => c.ativo || c.id === meta.comodo_id).map((c) => <option key={c.id} value={c.id}>{c.nome_pt}{c.ativo ? '' : ' (inativo)'}</option>)}
                </TextField>
                <TextField size="small" label="Trilha (opcional)" value={meta.trilha} onChange={(e) => setMeta({ ...meta, trilha: e.target.value })} inputProps={{ maxLength: 80 }} />
                </>}
              </Stack>
            )}
            {aba === 3 && (
              <Stack spacing={2} sx={{ mt: 1 }}>
                {d.propostas.map((p) => (
                  <Proposta key={p.id} p={p} desabilitado={desabilitado}
                    onSalvar={(pid, corpo) => rodar(() => api.patch(`${BASE}/edicoes/${id}/propostas/${pid}`, corpo), 'Proposta salva.')}
                    onRegenerar={(pid) => rodar(() => api.post(`${BASE}/edicoes/${id}/propostas/${pid}/regenerar`), 'Proposta regenerada. Confirme o vínculo, se houver.')}
                    onRemover={(pid) => rodar(() => api.delete(`${BASE}/edicoes/${id}/propostas/${pid}`), 'Proposta removida.')} />
                ))}
                <Button variant="outlined" disabled={desabilitado || !meta.especie_ids.length}
                  onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/propostas`, { tipo_peca: 'Nova peça', argumento_pt: 'Descreva como a peça se integra ao ambiente.', especie_ids: meta.especie_ids }), 'Proposta criada.')}>Adicionar proposta</Button>
              </Stack>
            )}
            {aba === 4 && <Previa d={d} />}
            {aba === 5 && (
              <Box sx={{ mt: 1 }}>
                <Typography variant="subtitle2">Mudanças de estado (autor e horário)</Typography>
                <ul>{(d.edicao.historico_estados || []).map((h, i) => <li key={i}>{quando(h.em)} — {h.de ?? 'início'} → {h.para} (por {h.por})</li>)}</ul>
                <Typography variant="subtitle2" sx={{ mt: 2 }}>Metadados da IA</Typography>
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{JSON.stringify(d.edicao.ai_generation_meta, null, 2)}</pre>
              </Box>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1, justifyContent: 'space-between', px: 3 }}>
        <Box>
          <Button onClick={onFechar}>Fechar</Button>
          <Button variant="contained" disabled={!d || desabilitado || aba > 3} onClick={salvar}>Salvar alterações</Button>
        </Box>
        {d && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {estado === 'rascunho_ia' && <Button disabled={ocupado} onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/revisao`), 'Enviada para revisão.')}>Enviar para revisão</Button>}
            {estado === 'em_revisao' && (
              <>
                <TextField size="small" type="datetime-local" label="Publicar em (opcional)" InputLabelProps={{ shrink: true }} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
                <Button color="success" variant="contained" disabled={ocupado || bloqueantes.length > 0} onClick={() => { if (semBase.length > 0 && !window.confirm(`Há ${semBase.length} afirmação(ões) sem base no cadastro (família, conservação, medida ou ocorrência). Você conferiu cada uma numa fonte ou removeu do texto? Aprovar confirma isso.`)) return; rodar(() => api.post(`${BASE}/edicoes/${id}/aprovar`, { agendada_para: paraIso(agenda) }), 'Aprovada.'); }}>Aprovar</Button>
              </>
            )}
            {estado === 'aprovada' && (
              <>
                <TextField size="small" type="datetime-local" label="Publicar em" InputLabelProps={{ shrink: true }} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
                <Button disabled={ocupado} onClick={() => rodar(() => api.put(`${BASE}/edicoes/${id}/agendamento`, { agendada_para: paraIso(agenda) }), 'Agendamento salvo.')}>Salvar agendamento</Button>
                <Button color="success" variant="contained" disabled={ocupado} onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/publicar`), 'Publicada.')}>Publicar agora</Button>
              </>
            )}
            {['aprovada', 'publicada', 'arquivada'].includes(estado) && <Button disabled={ocupado} onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/revisao`), 'Voltou para revisão.')}>{estado === 'publicada' ? 'Tirar do ar (voltar à revisão)' : 'Voltar para revisão'}</Button>}
            {estado !== 'arquivada' && <Button color="error" disabled={ocupado} onClick={() => rodar(() => api.post(`${BASE}/edicoes/${id}/arquivar`), 'Arquivada.')}>Arquivar</Button>}
          </Stack>
        )}
      </DialogActions>
    </Dialog>
  );
}

function Fila({ guia = 'biofilico' }) {
  const [dados, setDados] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [erro, setErro] = useState('');
  const [aberta, setAberta] = useState(null);
  const [gerando, setGerando] = useState(false);
  const [especieEscolhida, setEspecieEscolhida] = useState(null);
  const arvores = ehArvores(guia);
  const carregar = useCallback(async () => {
    try { setDados((await api.get(`${BASE}/edicoes`, { params: { ...(filtro ? { estado: filtro } : {}), ...paramGuia(guia) } })).data); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar as edições.')); }
  }, [filtro, guia]);
  useEffect(() => { carregar(); }, [carregar]);
  const [avisoImagens, setAvisoImagens] = useState('');
  const acompanhar = async (id, continuar) => {
    setGerando(true); setErro('');
    try { const t = await aguardarTarefa(id, { continuar }); if (t) { setAvisoImagens(t.resultado?.imagens?.motivo || ''); await carregar(); setAberta(t.resultado?.edicaoId ?? null); } } catch (e) { setErro(erroDe(e, 'A geração falhou.')); } finally { if (continuar()) setGerando(false); }
  };
  const gerar = async () => {
    setGerando(true); setErro('');
    try {
      // Biofílico: a chamada é a de sempre. Árvores: tipo de guia na URL e, se o curador escolheu, a espécie no corpo (senão o servidor sorteia).
      const r = arvores ? await api.post(`${BASE}/edicoes/gerar`, especieEscolhida ? { especie_id: especieEscolhida } : {}, { params: { guia } }) : await api.post(`${BASE}/edicoes/gerar`);
      await acompanhar(r.data.tarefa.id, () => true);
    } catch (e) { setErro(erroDe(e, 'A geração falhou.')); setGerando(false); }
  };
  /** Ao abrir a tela, retoma a geração que ainda esteja rodando. */
  useEffect(() => {
    let vivo = true;
    api.get(`${BASE}/tarefas/ativa`, { params: { tipo: 'gerar_edicao', ...paramGuia(guia) } }).then((r) => { const t = r.data?.tarefa; if (t && vivo) acompanhar(t.id, () => vivo); }).catch(() => {});
    return () => { vivo = false; };
  }, [guia]);
  return (
    <Box>
      <Estoque estoque={dados?.estoque} />
      {gerando && <Alert severity="info" icon={<CircularProgress size={18} />} sx={{ mb: 2 }}>A IA está gerando a edição. Pode levar até 1 minuto; não precisa clicar de novo. Se sair da tela, a geração continua.</Alert>}
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      {avisoImagens && <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setAvisoImagens('')} data-testid="aviso-imagens-geracao">A edição foi criada, mas as ilustrações não: {avisoImagens}</Alert>}
      <Stack direction="row" spacing={1} sx={{ mb: 2 }} alignItems="center" flexWrap="wrap" useFlexGap>
        <Chip label={`Todas${dados ? '' : ''}`} color={filtro === '' ? 'primary' : 'default'} onClick={() => setFiltro('')} />
        {ESTADOS.map((e) => <Chip key={e} label={`${ROTULO_ESTADO[e]} (${dados?.por_estado?.[e] ?? 0})`} color={filtro === e ? 'primary' : 'default'} onClick={() => setFiltro(e)} />)}
        <Box sx={{ flex: 1 }} />
        {arvores && (
          <Box sx={{ minWidth: 300 }}>
            <SeletorEspecies arvores valor={especieEscolhida ? [especieEscolhida] : []} nomesIniciais={[]} onChange={(v) => setEspecieEscolhida(v[0] ?? null)} />
          </Box>
        )}
        <Button variant="contained" disabled={gerando} onClick={gerar}>{gerando ? 'Gerando… (até 1 minuto)' : arvores && !especieEscolhida ? 'Gerar edição (espécie sorteada)' : 'Gerar edição agora'}</Button>
      </Stack>
      {!dados && !erro && <CircularProgress size={24} />}
      {dados?.itens.length === 0 && !gerando && <Typography color="text.secondary">Nenhuma edição neste estado.</Typography>}
      {(dados?.itens.length > 0 || (dados && gerando)) && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Nº</TableCell><TableCell>Título</TableCell><TableCell>{arvores ? 'Espécie' : 'Cômodo'}</TableCell><TableCell>Estado</TableCell><TableCell>Agendada</TableCell><TableCell>Publicada</TableCell><TableCell align="right">Ações</TableCell></TableRow></TableHead>
            <TableBody>
              {gerando && (
                <TableRow data-testid="linha-gerando" sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><CircularProgress size={16} /></TableCell><TableCell>Gerando edição com IA…</TableCell><TableCell>—</TableCell>
                  <TableCell><Chip size="small" color="info" label="Gerando…" /></TableCell><TableCell>—</TableCell><TableCell>—</TableCell>
                  <TableCell align="right"><Typography variant="caption" color="text.secondary">Pode levar até 1 minuto</Typography></TableCell>
                </TableRow>
              )}
              {dados.itens.map((i) => (
              <TableRow key={i.id} hover>
                <TableCell>{i.numero}</TableCell><TableCell>{i.titulo || '—'}</TableCell><TableCell>{(arvores ? i.especie : i.comodo) || '—'}</TableCell>
                <TableCell><Chip size="small" label={ROTULO_ESTADO[i.estado]} /></TableCell><TableCell>{quando(i.agendada_para)}</TableCell><TableCell>{quando(i.publicada_em)}</TableCell>
                <TableCell align="right"><Button size="small" onClick={() => setAberta(i.id)}>Abrir</Button></TableCell>
              </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {aberta && <Editor id={aberta} onFechar={() => setAberta(null)} onMudou={carregar} />}
    </Box>
  );
}

function Comentarios() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  const carregar = useCallback(async () => { try { setItens((await api.get(`${BASE}/comentarios/denunciados`)).data); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar.')); } }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const acao = async (id, o) => { try { await api.post(`${BASE}/comentarios/${id}/${o ? 'ocultar' : 'reexibir'}`); await carregar(); } catch (e) { setErro(erroDe(e, 'Não foi possível concluir.')); } };
  return (
    <Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      {itens === null && !erro && <CircularProgress size={24} />}
      {itens?.length === 0 && <Typography color="text.secondary">Nenhum comentário denunciado.</Typography>}
      {itens?.length > 0 && (
        <TableContainer component={Paper}><Table size="small">
          <TableHead><TableRow><TableCell>Edição</TableCell><TableCell>Comentário</TableCell><TableCell>Denúncias</TableCell><TableCell>Situação</TableCell><TableCell align="right">Ações</TableCell></TableRow></TableHead>
          <TableBody>{itens.map((c) => (
            <TableRow key={c.id} hover>
              <TableCell>{c.edicao}</TableCell><TableCell sx={{ maxWidth: 480, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.texto}</TableCell><TableCell>{c.denuncias}</TableCell>
              <TableCell>{c.oculto ? <Chip size="small" color="warning" label={`Oculto ${quando(c.oculto_em)}`} /> : <Chip size="small" label="Visível" />}</TableCell>
              <TableCell align="right">{c.oculto ? <Button size="small" onClick={() => acao(c.id, false)}>Reexibir</Button> : <Button size="small" color="error" onClick={() => acao(c.id, true)}>Ocultar</Button>}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></TableContainer>
      )}
    </Box>
  );
}

/** Rótulo legível da origem do funil: loja, campanha, e-mail ou direta. Só o tipo; o identificador público da loja é abreviado. */
export const rotuloOrigem = (o) => {
  if (!o || o === 'direta') return 'Direta (sem origem)';
  if (/^guia-[0-9a-f]{16}$/.test(o)) return `Loja ${o.slice(5, 11)}…`;
  if (o === 'guia-email') return 'E-mail do guia';
  if (/^camp-\d+$/.test(o)) return `Campanha ${o.slice(5)}`;
  return o;
};

function Funil({ guia = 'biofilico' }) {
  const arvores = ehArvores(guia);
  const [d, setD] = useState(null);
  const [erro, setErro] = useState('');
  // Biofílico: a chamada é a de sempre. Árvores: tipo de guia na consulta.
  useEffect(() => { (arvores ? api.get(`${BASE}/funil`, { params: { guia } }) : api.get(`${BASE}/funil`)).then((r) => setD(r.data)).catch((e) => setErro(erroDe(e, 'Não foi possível carregar.'))); }, [guia, arvores]);
  return (
    <Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      {!d && !erro && <CircularProgress size={24} />}
      {d && (
        <>
          <Typography variant="h6" sx={{ mb: 1 }}>Funil por edição</Typography>
          {d.edicoes.length === 0 ? <Typography color="text.secondary">Sem eventos ainda.</Typography> : (
            <TableContainer component={Paper}><Table size="small">
              <TableHead><TableRow><TableCell>Edição</TableCell><TableCell>Visitas</TableCell><TableCell>{arvores ? 'Cliques em produto' : 'Cliques na proposta'}</TableCell><TableCell>Cadastros</TableCell><TableCell>Compras</TableCell><TableCell>Compartilhamentos</TableCell></TableRow></TableHead>
              <TableBody>{d.edicoes.map((e) => <TableRow key={e.numero}><TableCell>{e.numero}</TableCell><TableCell>{e.visita}</TableCell><TableCell>{e.clique_proposta}</TableCell><TableCell>{e.cadastro}</TableCell><TableCell>{e.compra}</TableCell><TableCell>{e.compartilhamento}</TableCell></TableRow>)}</TableBody>
            </Table></TableContainer>
          )}
          {arvores && (
            <>
              <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>Por edição e origem</Typography>
              {(d.origens || []).length === 0 ? <Typography color="text.secondary">Sem eventos ainda.</Typography> : (
                <TableContainer component={Paper}><Table size="small" aria-label="Funil por edição e origem">
                  <TableHead><TableRow><TableCell>Edição</TableCell><TableCell>Origem</TableCell><TableCell>Visitas</TableCell><TableCell>Compartilhamentos</TableCell><TableCell>Cliques em produto</TableCell><TableCell>Cadastros</TableCell><TableCell>Compras</TableCell></TableRow></TableHead>
                  <TableBody>{d.origens.map((o) => <TableRow key={`${o.edicao}-${o.origem}`}><TableCell>{o.edicao}</TableCell><TableCell title={o.origem}>{rotuloOrigem(o.origem)}</TableCell><TableCell>{o.visita}</TableCell><TableCell>{o.compartilhamento}</TableCell><TableCell>{o.clique_proposta}</TableCell><TableCell>{o.cadastro}</TableCell><TableCell>{o.compra}</TableCell></TableRow>)}</TableBody>
                </Table></TableContainer>
              )}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Só números por edição e origem, sem dado pessoal. Cadastros e compras só entram para quem deu consentimento de rastreio.</Typography>
            </>
          )}
          {!arvores && <>
          <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>Demanda do "Avise-me" por proposta</Typography>
          {d.avise_me.length === 0 ? <Typography color="text.secondary">Nenhum pedido ainda.</Typography> : (
            <TableContainer component={Paper}><Table size="small">
              <TableHead><TableRow><TableCell>Edição</TableCell><TableCell>Peça</TableCell><TableCell>Pedidos</TableCell></TableRow></TableHead>
              <TableBody>{d.avise_me.map((a) => <TableRow key={a.proposta_id}><TableCell>{a.edicao}</TableCell><TableCell>{a.tipo_peca}</TableCell><TableCell>{a.pedidos}</TableCell></TableRow>)}</TableBody>
            </Table></TableContainer>
          )}
          </>}
        </>
      )}
    </Box>
  );
}

function Comodos() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState({ nome_pt: '', nome_en: '' });
  const carregar = useCallback(async () => { try { setItens((await api.get(`${BASE}/comodos`)).data); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar.')); } }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const rodar = async (fn) => { try { await fn(); await carregar(); } catch (e) { setErro(erroDe(e, 'Não foi possível salvar.')); } };
  return (
    <Box>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        <TextField size="small" label="Nome (PT)" value={novo.nome_pt} onChange={(e) => setNovo({ ...novo, nome_pt: e.target.value })} inputProps={{ maxLength: 80 }} />
        <TextField size="small" label="Nome (EN)" value={novo.nome_en} onChange={(e) => setNovo({ ...novo, nome_en: e.target.value })} inputProps={{ maxLength: 80 }} />
        <Button variant="contained" disabled={!novo.nome_pt.trim() || !novo.nome_en.trim()} onClick={() => rodar(async () => { await api.post(`${BASE}/comodos`, novo); setNovo({ nome_pt: '', nome_en: '' }); })}>Adicionar</Button>
      </Stack>
      {itens === null && !erro && <CircularProgress size={24} />}
      {itens?.length > 0 && (
        <TableContainer component={Paper}><Table size="small">
          <TableHead><TableRow><TableCell>PT</TableCell><TableCell>EN</TableCell><TableCell>Ativo</TableCell></TableRow></TableHead>
          <TableBody>{itens.map((c) => (
            <TableRow key={c.id} hover><TableCell>{c.nome_pt}</TableCell><TableCell>{c.nome_en}</TableCell>
              <TableCell><Switch size="small" checked={!!c.ativo} onChange={(e) => rodar(() => api.patch(`${BASE}/comodos/${c.id}`, { ativo: e.target.checked }))} inputProps={{ 'aria-label': `Ativar ${c.nome_pt}` }} /></TableCell></TableRow>
          ))}</TableBody>
        </Table></TableContainer>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Desativar um cômodo não apaga as edições que o usam; ele só deixa de aparecer na geração e na curadoria.</Typography>
    </Box>
  );
}

export function GuiaBiofilico() {
  const [guia, setGuia] = useState('biofilico');
  const [aba, setAba] = useState(0);
  const arvores = ehArvores(guia);
  // Comentários e cômodos são do guia biofílico; o guia de árvores tem a fila de edições e o funil por edição e origem.
  const trocar = (g) => { setGuia(g); setAba(0); };
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h4" sx={{ mb: 2 }}>{arvores ? 'Guia de árvores da Amazônia' : 'Guia de design biofílico'}</Typography>
      <Tabs value={guia} onChange={(_, v) => trocar(v)} sx={{ mb: 1 }} aria-label="Guia">
        {Object.entries(GUIAS).map(([k, r]) => <Tab key={k} value={k} label={r} />)}
      </Tabs>
      <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 2 }}>
        <Tab label="Edições" />
        {!arvores && <Tab label="Comentários denunciados" />}
        <Tab label={arvores ? 'Funil' : 'Funil e demanda'} />
        {!arvores && <Tab label="Cômodos" />}
      </Tabs>
      {aba === 0 && <Fila key={guia} guia={guia} />}
      {!arvores && aba === 1 && <Comentarios />}
      {((!arvores && aba === 2) || (arvores && aba === 1)) && <Funil key={guia} guia={guia} />}
      {!arvores && aba === 3 && <Comodos />}
    </Box>
  );
}
export default GuiaBiofilico;
