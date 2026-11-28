import React from 'react';
import { TableRow, TableCell, IconButton, Chip } from '@mui/material';
import { Edit, Description, Image as ImageIcon, DeleteOutline, History, PictureAsPdf, PublishedWithChanges } from '@mui/icons-material';
import { COR_DO_STATUS, ehStatusFinal, rotuloDoStatus, statusDaArvore } from '../../utils/arvoreStatus';

const TreeRow = ({ tree, onOpenPhotos, onEdit, onDelete, onGenerateDocument, onGenerateOfficialDocument, onViewHistory, onUpdateStatus }) => {
    const status = statusDaArvore(tree);
    return (
        <TableRow hover>
            <TableCell>{tree.id}</TableCell>
            <TableCell fontWeight="bold">{tree.number ?? '-'}</TableCell>
            <TableCell>{tree.specieName}</TableCell>
            <TableCell>{tree.popularName || '-'}</TableCell>
            <TableCell>{tree.cap ? parseFloat(tree.cap).toFixed(2) : '-'} cm</TableCell>
            <TableCell>{tree.dap ? parseFloat(tree.dap).toFixed(2) : '-'} cm</TableCell>
            <TableCell>{tree.volume ? parseFloat(tree.volume).toFixed(2) : '-'} m³</TableCell>
            <TableCell>{tree.height ? parseFloat(tree.height).toFixed(2) : '-'} m</TableCell>
            <TableCell>
                <Chip size="small" label={rotuloDoStatus(status)} color={COR_DO_STATUS[status] || 'default'} />
            </TableCell>
            <TableCell align="center">
                <IconButton
                    size="small"
                    color="default"
                    onClick={() => onOpenPhotos(tree.id)}
                    title="Ver Fotos"
                >
                    <ImageIcon fontSize="small" />
                </IconButton>
                <IconButton
                    size="small"
                    color="primary"
                    onClick={() => onEdit(tree)}
                    title="Editar"
                >
                    <Edit fontSize="small" />
                </IconButton>
                {onUpdateStatus && (
                    <span title={ehStatusFinal(status) ? 'Status final: não há próximos passos' : 'Atualizar status'}>
                        <IconButton
                            size="small"
                            color="success"
                            disabled={ehStatusFinal(status)}
                            onClick={() => onUpdateStatus(tree)}
                            aria-label="Atualizar status"
                        >
                            <PublishedWithChanges fontSize="small" />
                        </IconButton>
                    </span>
                )}
                <IconButton
                    size="small"
                    color="secondary"
                    onClick={() => onViewHistory(tree)}
                    title="Histórico Blockchain"
                >
                    <History fontSize="small" />
                </IconButton>
                {tree.classification === 'Árvore Caída' && (
                    <>
                        <IconButton
                            size="small"
                            color="info"
                            onClick={() => onGenerateDocument(tree)}
                            title="Gerar Requerimento (IA)"
                        >
                            <Description fontSize="small" />
                        </IconButton>
                        <IconButton
                            size="small"
                            color="secondary"
                            onClick={() => onGenerateOfficialDocument(tree)}
                            title="Gerar Documento Oficial (PDF)"
                        >
                            <PictureAsPdf fontSize="small" />
                        </IconButton>
                    </>
                )}
                <IconButton
                    size="small"
                    color="error"
                    onClick={() => onDelete(tree.id)}
                    title="Excluir"
                >
                    <DeleteOutline fontSize="small" />
                </IconButton>
            </TableCell>
        </TableRow>
    );
};

export default TreeRow;
