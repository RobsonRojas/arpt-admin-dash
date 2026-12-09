import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Chip, Tab, Tabs, TextField, Typography } from '@mui/material';
import { api } from '../../../services/api';
import { useLang } from '../LangContext';
import { BASE, usePanel } from '../PanelContext';
import { applyValues, contentOf, draftPatch, exampleCount, flatten, groupBySection, languagesOf, restore } from '../textos';

const sectionLabel = (t, secao) => (secao.startsWith('pagina:') ? t('tx_section_page', { slug: secao.slice(7) }) : t(`tx_section_${secao}`));

/**
 * Textos da loja: edita em texto puro os textos do template (início, páginas, menu, rodapé e SEO), por idioma, com a marca de
 * exemplo e a restauração do original. Grava só no rascunho; o servidor sanitiza e valida de novo.
 */
export default function TemplateTexts({ readOnly = false }) {
  const { t, err } = useLang();
  const { store, config, reload, notify } = usePanel();
  const rascunho = config?.rascunho;
  const { idiomas } = languagesOf(rascunho);
  const [idioma, setIdioma] = useState(idiomas[0]);
  const [content, setContent] = useState({});
  const [originais, setOriginais] = useState(null);
  const [busy, setBusy] = useState(false);
  const associado = config?.template_associado ?? null;
  const ativo = idiomas.includes(idioma) ? idioma : idiomas[0];

  useEffect(() => { setContent(JSON.parse(JSON.stringify(contentOf(rascunho, ativo)))); }, [rascunho, ativo]);
  useEffect(() => {
    setOriginais(null);
    if (readOnly || !associado) return undefined;
    let vivo = true;
    api.get(`${BASE(store.id)}/storefront/template/texts`, { params: { idioma: ativo } })
      .then((r) => { if (vivo && r.data?.disponivel) setOriginais(r.data.textos); })
      .catch(() => { if (vivo) setOriginais(null); });
    return () => { vivo = false; };
  }, [store?.id, associado?.template, associado?.layout, associado?.aplicado_em, ativo, readOnly]);

  const fields = useMemo(() => flatten(content), [content]);
  const grupos = useMemo(() => groupBySection(fields), [fields]);
  const sujo = JSON.stringify(content) !== JSON.stringify(contentOf(rascunho, ativo));
  const exemplos = exampleCount(content);
  if (!fields.length) return null;

  const editar = (key, v) => setContent((c) => applyValues(c, { [key]: v }));
  const restaurar = (keys) => setContent((c) => restore(c, originais, keys));
  const salvar = async () => {
    setBusy(true);
    try { await api.put(`${BASE(store.id)}/storefront/draft`, draftPatch(rascunho, ativo, content)); notify('success', t('saved_draft')); await reload(); }
    catch (e) { notify('error', err(e)); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }} data-testid="template-texts">
      <Box>
        <Typography variant="h6">{t('tx_title')}</Typography>
        <Typography variant="body2" color="text.secondary">{t('tx_intro')}</Typography>
        <Typography variant="caption" color={exemplos ? 'warning.main' : 'success.main'} data-testid="texts-example-count">
          {exemplos ? t('tx_example_count', { n: exemplos }) : t('tx_no_examples')}
        </Typography>
      </Box>
      {idiomas.length > 1 && (
        <Tabs value={ativo} onChange={(_, v) => setIdioma(v)} data-testid="texts-langs">
          {idiomas.map((l) => <Tab key={l} value={l} label={t(`lang_${l}`)} data-testid={`texts-lang-${l}`} />)}
        </Tabs>
      )}
      {grupos.map(({ secao, campos }) => (
        <Box key={secao} sx={{ display: 'grid', gap: 1 }} data-testid={`texts-section-${secao}`}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="subtitle1" sx={{ flex: 1 }}>{sectionLabel(t, secao)}</Typography>
            {originais && !readOnly && <Button size="small" onClick={() => restaurar(campos.map((c) => c.key))} data-testid={`restore-section-${secao}`}>{t('tx_restore_section')}</Button>}
          </Box>
          {campos.map((f) => (
            <Box key={f.key} sx={{ display: 'grid', gap: 0.5 }}>
              <TextField size="small" fullWidth multiline={f.kind === 'long'} minRows={f.kind === 'long' ? 2 : undefined} value={f.value}
                label={`${f.tipo ? `${t(`block_${f.tipo}`)} · ` : ''}${t(`tx_field_${f.campo}`)}`}
                disabled={readOnly || f.advanced} helperText={f.advanced ? t('tx_advanced') : undefined}
                onChange={(e) => editar(f.key, e.target.value)} inputProps={{ 'data-testid': `text-${f.key}` }} />
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                {f.exemplo && <Chip size="small" label={t('example_mark')} data-testid={`example-${f.key}`} />}
                {originais && !readOnly && !f.advanced && <Button size="small" onClick={() => restaurar([f.key])} data-testid={`restore-${f.key}`}>{t('tx_restore')}</Button>}
              </Box>
            </Box>
          ))}
        </Box>
      ))}
      {!readOnly && (
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="contained" onClick={salvar} disabled={busy || !sujo} data-testid="save-texts">{t('save')}</Button>
          {originais && <Button onClick={() => restaurar(null)} disabled={busy} data-testid="restore-all">{t('tx_restore_all')}</Button>}
        </Box>
      )}
    </Box>
  );
}
