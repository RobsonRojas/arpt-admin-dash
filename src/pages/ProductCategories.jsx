import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import { api } from '../services/api';

/** categorias-de-produto-informadas-pelo-produtor, 3.1 e 3.2: manutenção da taxonomia e relatório de produtos sem categoria. */
const BASE = '/admin/product-categories';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const erroDe = (err, padrao) => err?.response?.data?.message || padrao;

export const formVazio = () => ({ id: null, slug: '', nome_pt: '', nome_en: '', parent_id: '' });

export function errosCategoria(f) {
  const e = {};
  if (!SLUG.test(f.slug.trim().toLowerCase()) || f.slug.trim().length < 2) e.slug = 'Use letras minúsculas, números e hífens (mínimo 2).';
  if (f.nome_pt.trim().length < 2) e.nome_pt = 'Informe o nome em português.';
  if (f.nome_en.trim().length < 2) e.nome_en = 'Informe o nome em inglês.';
  return e;
}

export const corpoCategoria = (f) => ({ slug: f.slug.trim().toLowerCase(), nome_pt: f.nome_pt.trim(), nome_en: f.nome_en.trim(), parent_id: f.parent_id === '' ? null : Number(f.parent_id) });

/** Pais seguidos das suas subcategorias, como a vitrine as mostra. */
export function emArvore(lista) {
  const pais = lista.filter((c) => !c.parent_id);
  return [...pais.flatMap((p) => [p, ...lista.filter((c) => c.parent_id === p.id)]), ...lista.filter((c) => c.parent_id && !pais.some((p) => p.id === c.parent_id))];
}

/** Nova ordem de ids ao subir/descer `c`: categoria de topo troca de lugar com outra de topo (levando as filhas); filha troca só entre as do mesmo pai. `null` no limite. */
export function idsAposMover(lista, c, delta) {
  const blocos = lista.filter((x) => !x.parent_id).map((p) => [p, ...lista.filter((x) => x.parent_id === p.id)]);
  const troca = (arr, i) => { const j = i + delta; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
  if (!c.parent_id) { if (!troca(blocos, blocos.findIndex((b) => b[0].id === c.id))) return null; return blocos.flat().map((x) => x.id); }
  const bloco = blocos.find((b) => b[0].id === c.parent_id);
  if (!bloco) return null;
  const filhas = bloco.slice(1);
  if (!troca(filhas, filhas.findIndex((x) => x.id === c.id))) return null;
  bloco.splice(1, filhas.length, ...filhas);
  return blocos.flat().map((x) => x.id);
}

function Formulario({ inicial, categorias, onFechar, onSalvo }) {
  const [f, setF] = useState(inicial);
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState('');
  const [salvando, setSalvando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  // Só categoria de topo (e que não seja a própria nem tenha filhas) pode ser pai: a taxonomia tem um único nível.
  const possiveisPais = categorias.filter((c) => !c.parent_id && c.id !== f.id);
  const temFilhas = !!f.id && categorias.some((c) => c.parent_id === f.id);

  const salvar = async () => {
    const e = errosCategoria(f);
    setErros(e);
    if (Object.keys(e).length) return;
    setSalvando(true); setErroGeral('');
    try {
      const corpo = corpoCategoria(f);
      const r = f.id ? await api.patch(`${BASE}/${f.id}`, corpo) : await api.post(BASE, corpo);
      onSalvo(r.data);
    } catch (err) { setErroGeral(erroDe(err, 'Não foi possível salvar a categoria.')); } finally { setSalvando(false); }
  };
  const campo = (k, rotulo, extra = {}) => <TextField fullWidth size="small" label={rotulo} value={f[k]} onChange={(e) => set(k, e.target.value)} error={!!erros[k]} helperText={erros[k]} {...extra} />;
  return (
    <Dialog open onClose={onFechar} fullWidth maxWidth="sm">
      <DialogTitle>{f.id ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '16px !important' }}>
        {campo('nome_pt', 'Nome (pt)')}
        {campo('nome_en', 'Nome (en)')}
        {campo('slug', 'Endereço (slug)', { helperText: erros.slug ?? 'Muda só por ação sua: trocar o slug quebra links antigos da categoria.' })}
        <TextField select fullWidth size="small" label="Categoria pai (opcional)" value={f.parent_id} disabled={temFilhas} onChange={(e) => set('parent_id', e.target.value)}
          helperText={temFilhas ? 'Esta categoria tem subcategorias e não pode virar subcategoria.' : 'Só há um nível de subcategoria.'}>
          <MenuItem value="">Nenhuma (categoria de topo)</MenuItem>
          {possiveisPais.map((c) => <MenuItem key={c.id} value={c.id}>{c.nome_pt}</MenuItem>)}
        </TextField>
        {erroGeral && <Alert severity="error">{erroGeral}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onFechar}>Cancelar</Button>
        <Button variant="contained" onClick={salvar} disabled={salvando}>Salvar</Button>
      </DialogActions>
    </Dialog>
  );
}

function SemCategoria() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    let ativo = true;
    api.get(`${BASE}/sem-categoria`).then((r) => { if (ativo) setItens(r.data); }).catch(() => { if (ativo) setErro('Não foi possível carregar o relatório.'); });
    return () => { ativo = false; };
  }, []);
  if (erro) return <Alert severity="error">{erro}</Alert>;
  if (!itens) return <CircularProgress size={24} />;
  if (itens.length === 0) return <Typography color="text.secondary" data-testid="sem-pendencia">Todos os produtos ativos têm categoria.</Typography>;
  return (
    <>
      <Typography color="text.secondary" sx={{ mb: 1 }} data-testid="total-sem-categoria">{itens.length} produto(s) ativo(s) sem categoria (aparecem como “Outros” na loja).</Typography>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Produto</TableCell><TableCell>Produtor</TableCell></TableRow></TableHead>
          <TableBody>{itens.map((p) => <TableRow key={p.id}><TableCell>{p.nome}</TableCell><TableCell>{p.produtor_user_id}</TableCell></TableRow>)}</TableBody>
        </Table>
      </TableContainer>
    </>
  );
}

export function ProductCategories() {
  const [aba, setAba] = useState(0);
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [form, setForm] = useState(null);

  const carregar = useCallback(async () => {
    try { const r = await api.get(BASE); setLista(r.data); setErro(''); } catch { setErro('Não foi possível carregar as categorias.'); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const agir = async (fn, padrao) => { try { await fn(); await carregar(); } catch (err) { setErro(erroDe(err, padrao)); } };
  const alternar = (c) => agir(() => api.patch(`${BASE}/${c.id}`, { ativa: !c.ativa }), 'A ação não pôde ser feita.');
  const remover = (c) => agir(async () => {
    const r = await api.delete(`${BASE}/${c.id}`);
    setAviso(r.data?.inativada ? `“${c.nome_pt}” está em uso por ${r.data.produtos} produto(s): foi inativada, não apagada.` : `“${c.nome_pt}” foi removida.`);
  }, 'Não foi possível remover.');
  const mover = (c, delta) => {
    const ids = idsAposMover(lista, c, delta);
    return ids ? agir(() => api.put(`${BASE}/ordem`, { ids }), 'Não foi possível reordenar.') : undefined;
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="h5">Categorias de produto</Typography>
        {aba === 0 && <Button variant="contained" onClick={() => setForm(formVazio())}>Nova categoria</Button>}
      </Box>
      <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 2 }}><Tab label="Taxonomia" /><Tab label="Produtos sem categoria" /></Tabs>
      {aba === 1 ? <SemCategoria /> : (
        <>
          {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
          {aviso && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setAviso('')} data-testid="aviso-categoria">{aviso}</Alert>}
          {lista === null && !erro && <CircularProgress size={24} />}
          {lista?.length === 0 && <Typography color="text.secondary">Nenhuma categoria criada.</Typography>}
          {lista?.length > 0 && (
            <TableContainer component={Paper}>
              <Table size="small">
                <TableHead><TableRow><TableCell>Nome (pt / en)</TableCell><TableCell>Slug</TableCell><TableCell>Produtos</TableCell><TableCell>Situação</TableCell><TableCell align="right">Ações</TableCell></TableRow></TableHead>
                <TableBody>
                  {emArvore(lista).map((c) => (
                    <TableRow key={c.id} hover data-categoria={c.slug}>
                      <TableCell sx={{ pl: c.parent_id ? 5 : 2 }}>{c.nome_pt} <Typography component="span" color="text.secondary">/ {c.nome_en}</Typography></TableCell>
                      <TableCell>{c.slug}</TableCell>
                      <TableCell>{c.produtos}</TableCell>
                      <TableCell><Chip size="small" color={c.ativa ? 'success' : 'default'} label={c.ativa ? 'Ativa' : 'Inativa'} /></TableCell>
                      <TableCell align="right">
                        <Button size="small" aria-label={`Subir ${c.nome_pt}`} onClick={() => mover(c, -1)}>↑</Button>
                        <Button size="small" aria-label={`Descer ${c.nome_pt}`} onClick={() => mover(c, 1)}>↓</Button>
                        <Button size="small" onClick={() => setForm({ id: c.id, slug: c.slug, nome_pt: c.nome_pt, nome_en: c.nome_en, parent_id: c.parent_id ?? '' })}>Editar</Button>
                        <Button size="small" onClick={() => alternar(c)}>{c.ativa ? 'Inativar' : 'Reativar'}</Button>
                        <Button size="small" color="error" onClick={() => remover(c)}>Remover</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}
      {form && <Formulario inicial={form} categorias={lista ?? []} onFechar={() => setForm(null)} onSalvo={() => { setForm(null); carregar(); }} />}
    </Box>
  );
}
