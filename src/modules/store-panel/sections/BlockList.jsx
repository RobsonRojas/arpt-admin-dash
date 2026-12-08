import React, { useState } from 'react';
import { Box, Button, IconButton, MenuItem, Paper, Select, TextField, Typography } from '@mui/material';
import { ArrowDownward, ArrowUpward, Delete } from '@mui/icons-material';
import { useLang } from '../LangContext';
import { addBlock, BLOCK_FIELDS, EDITABLE_TYPES, moveBlock, removeBlock, setBlockField } from '../blocks';

/**
 * Lista de blocos editável (subir, descer, remover, campos de texto) e a barra de adicionar bloco. Compartilhada pela aba Páginas e pela
 * edição do conteúdo na área de templates. `children` entra na barra de baixo (o botão de salvar de quem usa).
 */
export default function BlockList({ blocos, setBlocos, editable, children }) {
  const { t } = useLang();
  const [newType, setNewType] = useState('texto');
  return (
    <>
      {blocos.map((b, i) => (
        <Paper key={b.id} sx={{ p: 2, display: 'grid', gap: 1 }} data-testid={`block-${b.id}`}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="subtitle2" sx={{ flex: 1 }}>{t(`block_${b.tipo}`)}</Typography>
            {editable && <>
              <IconButton size="small" disabled={i === 0} onClick={() => setBlocos(moveBlock(blocos, b.id, -1))} aria-label={t('move_up')} data-testid={`up-${b.id}`}><ArrowUpward fontSize="small" /></IconButton>
              <IconButton size="small" disabled={i === blocos.length - 1} onClick={() => setBlocos(moveBlock(blocos, b.id, 1))} aria-label={t('move_down')} data-testid={`down-${b.id}`}><ArrowDownward fontSize="small" /></IconButton>
              <IconButton size="small" onClick={() => setBlocos(removeBlock(blocos, b.id))} aria-label={t('remove')} data-testid={`remove-${b.id}`}><Delete fontSize="small" /></IconButton>
            </>}
          </Box>
          {EDITABLE_TYPES.includes(b.tipo)
            ? BLOCK_FIELDS[b.tipo].map(([key, kind]) => (
              <TextField key={key} size="small" fullWidth label={t(`field_${key}`)} value={b[key] ?? ''} disabled={!editable} type={kind === 'number' ? 'number' : 'text'}
                multiline={kind === 'long'} minRows={kind === 'long' ? 3 : undefined} onChange={(e) => setBlocos(setBlockField(blocos, b.id, key, e.target.value, kind))} inputProps={{ 'data-testid': `${b.id}-${key}` }} />
            ))
            : <Typography variant="body2" color="text.secondary">{t('advanced_block')}</Typography>}
        </Paper>
      ))}
      {!blocos.length && <Typography color="text.secondary" data-testid="no-blocks">{t('no_blocks')}</Typography>}
      {editable && (
        <Paper sx={{ p: 2, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <Select size="small" value={newType} onChange={(e) => setNewType(e.target.value)} data-testid="new-block-type">
            {EDITABLE_TYPES.map((x) => <MenuItem key={x} value={x}>{t(`block_${x}`)}</MenuItem>)}
          </Select>
          <Button onClick={() => setBlocos(addBlock(blocos, newType))} data-testid="add-block">{t('add_block')}</Button>
          <Box sx={{ flex: 1 }} />
          {children}
        </Paper>
      )}
    </>
  );
}
