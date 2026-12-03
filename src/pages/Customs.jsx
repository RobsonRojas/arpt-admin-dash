import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Switch, Tab, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import { api } from '../services/api';

/** add-international-taxes-and-customs: restrições de exportação, produtos sem dados aduaneiros e declaração do pedido. */
export const BASE = '/api/v1/admin/aduana';
export const erroDe = (err, padrao) => {
  const d = err?.response?.data;
  const campos = Array.isArray(d?.detalhes) ? d.detalhes.map((x) => x.mensagem).join(' ') : '';
  return campos || d?.error || d?.message || padrao;
};
export const dinheiro = (cents) => (Number(cents || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const quando = (v) => (v ? new Date(v).toLocaleString('pt-BR') : '—');

function Restricoes({ rota, chave, titulo, rotuloChave, opcoesFixas }) {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  const [novo, setNovo] = useState({ [chave]: opcoesFixas?.[0] ?? '', motivo: '' });
  const carregar = useCallback(async () => {
    try { setItens((await api.get(`${BASE}/${rota}`)).data.itens); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar.')); }
  }, [rota]);
  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async (corpo) => {
    try { await api.put(`${BASE}/${rota}`, corpo); setNovo({ [chave]: opcoesFixas?.[0] ?? '', motivo: '' }); await carregar(); } catch (e) { setErro(erroDe(e, 'Não foi possível salvar.')); }
  };
  const remover = async (item) => {
    try { await api.delete(`${BASE}/${rota}/${item[chave]}`); await carregar(); } catch (e) { setErro(erroDe(e, 'Não foi possível remover.')); }
  };

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>{titulo}</Typography>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Box sx={{ display: 'flex', gap: 1, mb: 2, alignItems: 'center' }}>
        <TextField size="small" label={rotuloChave} value={novo[chave]} inputProps={{ maxLength: opcoesFixas ? 40 : 2 }} disabled={!!opcoesFixas} onChange={(e) => setNovo((x) => ({ ...x, [chave]: e.target.value }))} />
        <TextField size="small" label="Motivo" sx={{ flex: 1 }} value={novo.motivo} inputProps={{ maxLength: 200 }} onChange={(e) => setNovo((x) => ({ ...x, motivo: e.target.value }))} />
        <Button variant="contained" disabled={!novo[chave]} onClick={() => salvar({ ...novo, ativo: true })}>Restringir</Button>
      </Box>
      {itens === null && !erro && <CircularProgress size={24} />}
      {itens?.length === 0 && <Typography color="text.secondary">Nenhuma restrição cadastrada.</Typography>}
      {itens?.length > 0 && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead><TableRow><TableCell>{rotuloChave}</TableCell><TableCell>Motivo</TableCell><TableCell>Restrita</TableCell>{!opcoesFixas && <TableCell align="right">Ações</TableCell>}</TableRow></TableHead>
            <TableBody>
              {itens.map((i) => (
                <TableRow key={i[chave]} hover>
                  <TableCell><strong>{i[chave]}</strong></TableCell>
                  <TableCell>{i.motivo || '—'}</TableCell>
                  <TableCell><Switch size="small" checked={!!i.ativo} onChange={(e) => salvar({ [chave]: i[chave], motivo: i.motivo, ativo: e.target.checked })} inputProps={{ 'aria-label': `Restringir ${i[chave]}` }} /></TableCell>
                  {!opcoesFixas && <TableCell align="right"><Button size="small" color="error" onClick={() => remover(i)}>Remover</Button></TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

function EditarProduto({ produto, onFechar, onSalvo }) {
  const [f, setF] = useState({ hs_code: produto.hs_code ?? '', pais_origem: produto.pais_origem ?? 'BR', descricao_aduaneira_en: produto.descricao_aduaneira_en ?? '' });
  const [erro, setErro] = useState('');
  const salvar = async () => {
    try {
      await api.put(`${BASE}/produtos/${produto.id}`, { hs_code: f.hs_code.trim() || null, pais_origem: f.pais_origem.trim() || null, descricao_aduaneira_en: f.descricao_aduaneira_en.trim() || null });
      onSalvo();
    } catch (e) { setErro(erroDe(e, 'Não foi possível salvar.')); }
  };
  return (
    <Dialog open onClose={onFechar} fullWidth maxWidth="sm">
      <DialogTitle>Dados aduaneiros: {produto.nome}</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '16px !important' }}>
        {erro && <Alert severity="error">{erro}</Alert>}
        <TextField size="small" label="Código HS (6 a 10 dígitos)" value={f.hs_code} onChange={(e) => setF((x) => ({ ...x, hs_code: e.target.value }))} />
        <TextField size="small" label="País de origem (ISO, 2 letras)" value={f.pais_origem} inputProps={{ maxLength: 2 }} onChange={(e) => setF((x) => ({ ...x, pais_origem: e.target.value }))} />
        <TextField size="small" label="Descrição aduaneira em inglês" value={f.descricao_aduaneira_en} inputProps={{ maxLength: 200 }} onChange={(e) => setF((x) => ({ ...x, descricao_aduaneira_en: e.target.value }))} />
      </DialogContent>
      <DialogActions><Button onClick={onFechar}>Cancelar</Button><Button variant="contained" onClick={salvar}>Salvar</Button></DialogActions>
    </Dialog>
  );
}

function ProdutosSemDados() {
  const [itens, setItens] = useState(null);
  const [erro, setErro] = useState('');
  const [edit, setEdit] = useState(null);
  const carregar = useCallback(async () => {
    try { setItens((await api.get(`${BASE}/produtos-sem-dados`)).data.itens); setErro(''); } catch (e) { setErro(erroDe(e, 'Não foi possível carregar.')); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Produtos sem dados aduaneiros</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>Com o tratamento aduaneiro ligado, estes produtos não são vendidos para fora do Brasil.</Typography>
      {erro && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      {itens === null && !erro && <CircularProgress size={24} />}
      {itens?.length === 0 && <Typography color="text.secondary">Todos os produtos ativos têm dados aduaneiros.</Typography>}
      {itens?.length > 0 && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Produto</TableCell><TableCell>Falta</TableCell><TableCell align="right">Ações</TableCell></TableRow></TableHead>
            <TableBody>
              {itens.map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell>#{p.id} {p.nome} {p.is_madeira && <Chip size="small" label="Madeira" sx={{ ml: 1 }} />}</TableCell>
                  <TableCell>{[!p.hs_code && 'Código HS', !p.descricao_aduaneira_en && 'Descrição em inglês'].filter(Boolean).join(', ')}</TableCell>
                  <TableCell align="right"><Button size="small" onClick={() => setEdit(p)}>Preencher</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {edit && <EditarProduto produto={edit} onFechar={() => setEdit(null)} onSalvo={() => { setEdit(null); carregar(); }} />}
    </Box>
  );
}

function DeclaracaoDoPedido() {
  const [id, setId] = useState('');
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const buscar = async () => {
    setErro(''); setDados(null);
    try { setDados((await api.get(`${BASE}/pedidos/${Number(id)}/declaracao`)).data); } catch (e) { setErro(erroDe(e, 'Não foi possível buscar.')); }
  };
  const d = dados?.declaracao_aduaneira;
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Declaração aduaneira do pedido</Typography>
      <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
        <TextField size="small" label="Número do pedido da loja" value={id} onChange={(e) => setId(e.target.value)} />
        <Button variant="contained" disabled={!Number(id)} onClick={buscar}>Consultar</Button>
      </Box>
      {erro && <Alert severity="warning" sx={{ mb: 2 }}>{erro}</Alert>}
      {dados && (
        <Paper sx={{ p: 2 }}>
          <Typography>Pedido #{dados.id} · destino {dados.pais_destino ?? '—'} · modelo <strong>{dados.modelo_tributos}</strong></Typography>
          <Typography color="text.secondary" sx={{ mb: 2 }}>Aviso versão {dados.aviso_tributos_versao} aceito em {quando(dados.aviso_tributos_aceito_em)}</Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>Produto</TableCell><TableCell>HS</TableCell><TableCell>Origem</TableCell><TableCell>Descrição</TableCell><TableCell align="right">Qtd</TableCell><TableCell align="right">Valor declarado</TableCell></TableRow></TableHead>
            <TableBody>
              {(d?.itens ?? []).map((i) => (
                <TableRow key={i.produto_id}><TableCell>#{i.produto_id}</TableCell><TableCell>{i.hs_code}</TableCell><TableCell>{i.pais_origem}</TableCell><TableCell>{i.descricao}</TableCell><TableCell align="right">{i.quantidade}</TableCell><TableCell align="right">{dinheiro(i.valor_declarado_cents)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography sx={{ mt: 2 }}><strong>Total declarado: {dinheiro(d?.valor_declarado_cents)}</strong> ({d?.moeda}, sem frete, com desconto de cupom)</Typography>
        </Paper>
      )}
    </Box>
  );
}

export function Customs() {
  const [aba, setAba] = useState(0);
  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" sx={{ mb: 2 }}>Aduana e exportação</Typography>
      <Tabs value={aba} onChange={(_, v) => setAba(v)} sx={{ mb: 3 }}>
        <Tab label="Países bloqueados" /><Tab label="Categorias restritas" /><Tab label="Produtos sem dados" /><Tab label="Declaração do pedido" />
      </Tabs>
      {aba === 0 && <Restricoes rota="restricoes/paises" chave="pais" titulo="Países de destino bloqueados" rotuloChave="País (ISO)" />}
      {aba === 1 && <Restricoes rota="restricoes/categorias" chave="categoria" titulo="Categorias restritas à exportação" rotuloChave="Categoria" opcoesFixas={['MADEIRA']} />}
      {aba === 2 && <ProdutosSemDados />}
      {aba === 3 && <DeclaracaoDoPedido />}
    </Box>
  );
}
