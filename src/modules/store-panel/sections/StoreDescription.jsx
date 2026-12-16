import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, Paper, TextField, Typography } from '@mui/material';
import { api } from '../../../services/api';
import { useLang } from '../LangContext';
import { BASE, usePanel } from '../PanelContext';
import { releaseTime } from '../ai';
import { acceptTextsBody, DESCRIPTION_MAX, descriptionValid, groupItems, initialSelection, proposalOutdated, reviewItems } from '../descricao';
import { storeLanguages } from '../templates';

/**
 * Descrição da loja e textos gerados a partir dela (textos-da-loja-gerados-por-ia). Mesmos endpoints do Painel do Vendedor(a):
 * a proposta gerada em um painel é revisada e aceita no outro. Nada vai ao rascunho sem o aceite por item e a confirmação.
 */
export default function StoreDescription({ readOnly = false }) {
  const { t, lang, err } = useLang();
  const { store, config, reload } = usePanel();
  const base = BASE(store.id);
  const rascunho = config?.rascunho;
  const idiomas = storeLanguages(rascunho);
  const [texto, setTexto] = useState('');
  const [salvo, setSalvo] = useState('');
  const [versao, setVersao] = useState(null);
  const [situacao, setSituacao] = useState(null);
  const [proposta, setProposta] = useState(null);
  const [marcados, setMarcados] = useState([]);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [visto, setVisto] = useState(idiomas[0]);

  const receber = useCallback((p) => { setProposta(p); setConfirmando(false); setMarcados(p ? initialSelection(reviewItems(p, rascunho)) : []); }, [rascunho]);

  const carregar = useCallback(async () => {
    const [d, s, p] = await Promise.allSettled([
      api.get(`${base}/description`), api.get(`${base}/storefront/ai/texts-from-description`), api.get(`${base}/storefront/ai/texts-from-description/proposal`),
    ]);
    if (d.status === 'fulfilled') { const v = d.value.data ?? {}; setTexto(v.descricao ?? ''); setSalvo(v.descricao ?? ''); setVersao(typeof v.versao === 'number' ? v.versao : null); }
    setSituacao(s.status === 'fulfilled' ? s.value.data : null);
    // A proposta gerada no Painel do Vendedor(a) aparece aqui sem nova chamada à IA.
    receber(p.status === 'fulfilled' && p.value.data?.proposta_id ? p.value.data : null);
  }, [base]);
  useEffect(() => { carregar(); }, [carregar]);

  const itens = useMemo(() => (proposta ? reviewItems(proposta, rascunho) : []), [proposta, rascunho]);
  const desatualizada = proposalOutdated(proposta, versao);
  const sujo = texto.trim() !== salvo.trim();
  const temDescricao = !!salvo.trim() && versao !== null;
  const status = (e) => e?.response?.status;

  const salvar = async () => {
    setOcupado(true); setAviso(null);
    try {
      const r = await api.put(`${base}/description`, { descricao: texto.trim(), ...(versao !== null ? { base_versao: versao } : {}) });
      setSalvo(r.data.descricao); setTexto(r.data.descricao); setVersao(r.data.versao);
      setAviso({ severity: 'success', text: t('desc_saved') });
      api.get(`${base}/storefront/ai/texts-from-description`).then((s) => setSituacao(s.data)).catch(() => {});
    } catch (e) {
      if (status(e) === 409) {
        // O outro painel gravou primeiro: mostra o valor atual do servidor antes de reaplicar a edição.
        const d = e.response.data ?? {};
        setTexto(d.descricao ?? ''); setSalvo(d.descricao ?? ''); setVersao(typeof d.versao === 'number' ? d.versao : null);
        setAviso({ severity: 'warning', text: t('desc_conflict') });
      } else setAviso({ severity: 'error', text: err(e) });
    } finally { setOcupado(false); }
  };

  const gerar = async () => {
    setOcupado(true); setAviso(null);
    try {
      const r = await api.post(`${base}/storefront/ai/texts-from-description/generate`, { idiomas });
      receber(r.data); setVisto(r.data.idiomas?.[0] ?? idiomas[0]);
      api.get(`${base}/storefront/ai/texts-from-description`).then((s) => setSituacao(s.data)).catch(() => {});
    } catch (e) {
      const st = status(e);
      if (st === 429) { const h = releaseTime(e.response.data?.retry_at, lang); setAviso({ severity: 'warning', text: h ? t('desc_limit', { quando: h }) : t('desc_limit_no_time') }); }
      else if (st === 503) setAviso({ severity: 'warning', text: t('desc_unavailable') });
      else if (st === 422 || st === 502) setAviso({ severity: 'error', text: t('desc_failed') });
      else setAviso({ severity: 'error', text: err(e) });
    } finally { setOcupado(false); }
  };

  const aplicar = async () => {
    const corpo = acceptTextsBody(proposta?.proposta_id, itens, marcados);
    if (!corpo) return;
    setOcupado(true); setAviso(null);
    try {
      const r = await api.post(`${base}/storefront/ai/texts-from-description/accept`, corpo);
      setAviso({ severity: 'success', text: t('desc_applied', { n: r.data?.aplicados ?? marcados.length }) });
      receber(null);
      await reload();
    } catch (e) {
      const st = status(e);
      if (st === 404) { receber(null); setAviso({ severity: 'warning', text: t('desc_expired') }); }
      else if (st === 409) { setAviso({ severity: 'warning', text: t('desc_outdated') }); carregar(); }
      else setAviso({ severity: 'error', text: err(e) });
      setConfirmando(false);
    } finally { setOcupado(false); }
  };

  const alternar = (id) => setMarcados((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
  const marcarSecao = (ids, marcar) => setMarcados((m) => (marcar ? Array.from(new Set([...m, ...ids])) : m.filter((x) => !ids.includes(x))));
  const descartar = () => { receber(null); setAviso({ severity: 'info', text: t('desc_discarded') }); };

  const hora = releaseTime(situacao?.libera_em, lang);
  const bloqueio = !situacao ? null
    : situacao.desligado ? t('desc_off')
      : !situacao.disponivel && situacao.sem_chave ? t('desc_no_key')
        : !temDescricao ? t('desc_need_description')
          : sujo ? t('desc_save_first')
            : situacao.esgotado ? (hora ? t('desc_limit', { quando: hora }) : t('desc_limit_no_time'))
              : !situacao.disponivel ? t('desc_unavailable') : null;
  const idiomaVisto = proposta?.idiomas?.includes(visto) ? visto : proposta?.idiomas?.[0];

  return (
    <Paper sx={{ p: 2, display: 'grid', gap: 2 }} data-testid="store-description">
      <Box>
        <Typography variant="h6">{t('desc_title')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('desc_intro')}</Typography>
      </Box>
      {aviso && <Alert severity={aviso.severity} data-testid="desc-notice">{aviso.text}</Alert>}
      <TextField multiline minRows={3} fullWidth label={t('desc_field')} value={texto} disabled={readOnly} onChange={(e) => setTexto(e.target.value.slice(0, DESCRIPTION_MAX))}
        helperText={readOnly ? t('desc_readonly') : t('desc_help', { n: texto.length, max: DESCRIPTION_MAX })} inputProps={{ 'data-testid': 'desc-field' }} />
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        {!readOnly && <Button variant="outlined" disabled={ocupado || !sujo || !descriptionValid(texto)} onClick={salvar} data-testid="desc-save">{t('desc_save')}</Button>}
        {versao !== null && <Typography variant="caption" color="text.secondary" data-testid="desc-version">{t('desc_version', { v: versao })}</Typography>}
      </Box>

      {!readOnly && (
        <Box sx={{ display: 'grid', gap: 0.5, justifyItems: 'start' }}>
          <Button variant="contained" disabled={ocupado || !situacao || !!bloqueio} onClick={gerar} data-testid="desc-generate">{ocupado && !proposta ? t('desc_generating') : t('desc_generate')}</Button>
          {bloqueio && <Typography variant="caption" color="text.secondary" data-testid="desc-blocked">{bloqueio}</Typography>}
          {!bloqueio && situacao && <Typography variant="caption" color="text.secondary">{t('desc_remaining', { h: situacao.restantes_hora })}</Typography>}
        </Box>
      )}

      {proposta && (
        <Box sx={{ display: 'grid', gap: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }} data-testid="desc-proposal">
          <Box>
            <Typography variant="subtitle1">{t('desc_proposal')}</Typography>
            <Typography variant="body2" color="text.secondary">{t('desc_proposal_help')}</Typography>
          </Box>
          {desatualizada && <Alert severity="warning" data-testid="desc-outdated">{t('desc_outdated')}</Alert>}
          {proposta.idiomas.length > 1 && (
            <Box sx={{ display: 'flex', gap: 1 }}>
              {proposta.idiomas.map((l) => <Button key={l} size="small" variant={idiomaVisto === l ? 'contained' : 'outlined'} onClick={() => setVisto(l)} data-testid={`desc-view-${l}`}>{t(`lang_${l}`)}</Button>)}
            </Box>
          )}
          {groupItems(itens, idiomaVisto).map((g) => {
            const ids = g.itens.map((i) => i.id);
            const todos = ids.every((id) => marcados.includes(id));
            return (
              <Box key={g.alvo} sx={{ display: 'grid', gap: 0.5 }} data-testid={`desc-section-${g.alvo}`}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="subtitle2" sx={{ flex: 1 }}>{t(`desc_section_${g.alvo}`)}</Typography>
                  {!readOnly && <Button size="small" disabled={desatualizada} onClick={() => marcarSecao(ids, !todos)} data-testid={`desc-toggle-${g.alvo}`}>{todos ? t('desc_untick_all') : t('desc_tick_all')}</Button>}
                </Box>
                {g.itens.map((i) => (
                  <Box key={i.id} sx={{ display: 'grid', gap: 0.25, pl: 1 }} data-testid={`desc-item-${i.id}`}>
                    <FormControlLabel
                      control={<Checkbox checked={marcados.includes(i.id)} disabled={desatualizada || readOnly} onChange={() => alternar(i.id)} inputProps={{ 'data-testid': `desc-accept-${i.id}` }} />}
                      label={<span>{i.chave ? `${i.chave}: ` : ''}{i.proposto}{i.preSugestao && <Chip size="small" sx={{ ml: 1 }} label={t('desc_suggestion')} data-testid={`desc-ai-${i.id}`} />}</span>} />
                    {(i.atual || i.preSugestao) && <Typography variant="caption" color="text.secondary" sx={{ pl: 4 }} data-testid={`desc-current-${i.id}`}>{t('desc_current')}: {i.atual || t('desc_empty')}</Typography>}
                    {i.preSugestao && !i.aplicavel && <Typography variant="caption" color="warning.main" sx={{ pl: 4 }}>{t('desc_kept')}</Typography>}
                  </Box>
                ))}
              </Box>
            );
          })}
          {!readOnly && (confirmando && !desatualizada ? (
            <Alert severity="info" icon={false} data-testid="desc-confirm-box" action={(
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="contained" disabled={ocupado} onClick={aplicar} data-testid="desc-confirm">{t('desc_confirm')}</Button>
                <Button size="small" onClick={() => setConfirmando(false)}>{t('desc_back')}</Button>
              </Box>
            )}>{t('desc_confirm_text', { n: marcados.length })}</Alert>
          ) : (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button variant="contained" disabled={ocupado || desatualizada || marcados.length === 0} onClick={() => setConfirmando(true)} data-testid="desc-apply">{t('desc_apply')}</Button>
              <Button disabled={ocupado} onClick={descartar} data-testid="desc-discard">{t('desc_discard')}</Button>
              {marcados.length === 0 && !desatualizada && <Typography variant="caption" color="text.secondary">{t('desc_none')}</Typography>}
            </Box>
          ))}
        </Box>
      )}
    </Paper>
  );
}
