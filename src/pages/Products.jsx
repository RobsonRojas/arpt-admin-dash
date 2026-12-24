import React, { useState, useEffect, useRef } from 'react';
import {
    Box, Typography, Button, Table, TableContainer, TableHead,
    TableRow, TableCell, TableBody, Paper, IconButton, Chip,
    Dialog, DialogTitle, DialogContent, DialogActions, TextField,
    FormControlLabel, Switch, CircularProgress, Alert, Snackbar,
    Avatar, Grid, useMediaQuery, useTheme, MenuItem
} from '@mui/material';
import { Add, Edit, Delete, Visibility, Close, Image as ImageIcon, Search, Refresh, BrokenImage } from '@mui/icons-material';
import { AIAssistant } from '../components/AIAssistant';
import { useAdmin } from '../contexts/AdminContext';
import { useAuth } from '../contexts/AuthContext';
import { recordAudit } from '../services/auditLog';
import { countPending, filterProducts, hasPendingShipping, pendingLabels, reminderSummaryText } from '../utils/shipping';
import { api } from '../services/api';
import { usePersistence } from '../hooks/usePersistence';
import { NEW_PRODUCT_LANGUAGES, buildProductTextAndShipping, draftKey, formFromProduct, languageWarning } from '../utils/productForm';
import { MODOS, OFFER_DEFAULTS, buildOfferPayload, leadTimeLabel, modoLabel, offerFormFromProduct } from '../utils/offer';
import { ProductCommissionSection } from '../components/ProductCommissionSection';
import { acaoDaComissao, comissaoDoServidor, COMISSAO_VAZIA, pct } from '../utils/commission';
import { DescricaoRica } from '../components/dropshipping/DescricaoProduto';

export const Products = () => {
    const { user } = useAuth();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });

    const handleCloseSnackbar = () => setSnackbar(prev => ({ ...prev, open: false }));

    // Comissão da plataforma: a global e os produtos com comissão própria (`null` enquanto não carregada).
    const [commissions, setCommissions] = useState(null);
    const [commission, setCommission] = useState(COMISSAO_VAZIA);
    const [commissionInfo, setCommissionInfo] = useState({ historico: [], error: '' });
    const comissaoDe = (row) => {
        if (!commissions) return null;
        const propria = commissions.produtos?.[row.id];
        return propria ? { percent: propria.percent, origem: 'Própria', justificativa: propria.justificativa } : { percent: commissions.global, origem: 'Global' };
    };
    const comissaoTexto = (row) => {
        const c = comissaoDe(row);
        return c?.percent == null ? '—' : `${pct(c.percent)} (${c.origem.toLowerCase()})`;
    };

    // Acompanhamento do frete (a pendência vem calculada do servidor; aqui só filtra e avisa)
    const [onlyPending, setOnlyPending] = useState(false);
    const [reminder, setReminder] = useState({ open: false, busy: false, result: null, error: '' });
    const pendingCount = countPending(products);
    const visibleProducts = filterProducts(products, { onlyPending });
    const runReminder = async (simular) => {
        setReminder((r) => ({ ...r, busy: true, error: '' }));
        try {
            const res = await api.post('/api/v1/admin/producers/shipping-data-reminders', { simular });
            setReminder({ open: true, busy: false, result: res.data, error: '' });
        } catch (err) {
            const msg = err?.response?.status === 429 ? 'Muitos disparos seguidos. Aguarde um minuto.' : (err?.response?.data?.error || 'Não foi possível disparar o aviso.');
            setReminder((r) => ({ ...r, open: true, busy: false, error: msg }));
        }
    };

    // Dialog state
    const [openDialog, setOpenDialog] = useState(false);
    const [openViewDialog, setOpenViewDialog] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [viewingProduct, setViewingProduct] = useState(null);

    // Form state
    // Form state with Persistence
    const [persistenceKey, setPersistenceKey] = useState(draftKey(null));
    // Campo de frete recusado no último salvar ({ chave: mensagem }), para marcá-lo no próprio campo.
    const [shippingFieldError, setShippingFieldError] = useState({});
    const [formData, setFormData, clearDraft] = usePersistence(persistenceKey, {
        nome: '',
        nome_en: '',
        info: '',
        info_en: '',
        preco: 0,
        ...OFFER_DEFAULTS,
        is_ativo: true,
        is_physical_reward: false,
        carbon_stored_kg: 0,
        weight_grams: 0,
        width_cm: 0,
        height_cm: 0,
        length_cm: 0,
        cep_origem: '',
        foto_url: '',
        loaded: NEW_PRODUCT_LANGUAGES
    });

    // Image Error State for View and Preview
    const [imgError, setImgError] = useState(false);

    const skipRef = useRef(null);

    const handleSkip = (e) => {
        e.preventDefault();
        const mainContent = document.getElementById('main-content');
        if (mainContent) {
            mainContent.tabIndex = -1;
            mainContent.focus();
            setTimeout(() => {
                mainContent.removeAttribute('tabindex');
            }, 100);
        }
    };

    const fetchProducts = async () => {
        setLoading(true);
        api.get('/api/v1/admin/products/commissions').then((res) => setCommissions(res.data)).catch(() => setCommissions(null));
        try {
            const response = await api.get('/produtos');
            // The backend returns an array of products
            setProducts(Array.isArray(response.data) ? response.data : [response.data]);
            setError(null);
        } catch (err) {
            // If it returns empty object when empty
            if (err.response?.data && Object.keys(err.response.data).length === 0) {
                setProducts([]);
            } else {
                console.error(err);
                setError('Erro ao carregar produtos');
                setSnackbar({ open: true, message: 'Erro ao carregar produtos', severity: 'error' });
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    const handleOpenDialog = (product = null) => {
        setImgError(false); // Reset error state on open

        let initialData;
        let key;

        if (product) {
            setEditingProduct(product);
            key = draftKey(product.id);
            // Os textos vêm dos campos explícitos de cada idioma (nome_pt, info_pt, nome_en, info_en): `nome` e `info` chegam traduzidos
            // conforme o idioma do navegador e gravariam o inglês no campo em português.
            initialData = formFromProduct(product, {
                preco: product.preco,
                ...offerFormFromProduct(product),
                is_ativo: product.is_ativo,
                is_physical_reward: product.is_physical_reward || false,
                carbon_stored_kg: product.carbon_stored_kg || 0,
                foto_url: product.fotos?.[0]?.url || '',
            });
        } else {
            setEditingProduct(null);
            key = draftKey(null);
            initialData = {
                nome: '',
                nome_en: '',
                info: '',
                info_en: '',
                preco: 0,
                ...OFFER_DEFAULTS,
                is_ativo: true,
                is_physical_reward: false,
                carbon_stored_kg: 0,
                weight_grams: 0,
                width_cm: 0,
                height_cm: 0,
                length_cm: 0,
                cep_origem: '',
                foto_url: '',
                loaded: NEW_PRODUCT_LANGUAGES
            };
        }

        // A comissão não entra no rascunho salvo: vem sempre do servidor.
        setCommission(COMISSAO_VAZIA);
        setCommissionInfo({ historico: [], error: '' });
        if (product) {
            api.get(`/api/v1/admin/products/${product.id}/commission`)
                .then((res) => { setCommission(comissaoDoServidor(res.data.efetiva)); setCommissionInfo({ historico: res.data.historico || [], error: '' }); })
                .catch(() => setCommissionInfo({ historico: [], error: 'Não foi possível carregar a comissão deste produto. Ela não será alterada ao salvar.' }));
        }

        setPersistenceKey(key);
        // We set the initial data immediately. 
        // If a draft exists, the usePersistence hook will overwrite this state asynchronously.
        setFormData(initialData);
        setShippingFieldError({});
        setOpenDialog(true);
    };

    const handleCloseDialog = () => {
        setOpenDialog(false);
        setEditingProduct(null);
    };

    const handleOpenView = (product) => {
        setImgError(false); // Reset error state
        setViewingProduct(product);
        setOpenViewDialog(true);
    };

    const handleCloseView = () => {
        setOpenViewDialog(false);
        setViewingProduct(null);
    };

    const handleSave = async () => {
        // Textos por idioma (só o que foi carregado) e frete (peso, medidas e CEP): validados aqui como no servidor, que continua sendo a fonte da verdade.
        const loaded = formData.loaded || NEW_PRODUCT_LANGUAGES;
        const textAndShipping = buildProductTextAndShipping(formData, loaded);
        setShippingFieldError(textAndShipping.field ? { [textAndShipping.field]: textAndShipping.error } : {});
        if (textAndShipping.error) {
            setSnackbar({ open: true, message: textAndShipping.error, severity: 'warning' });
            return;
        }

        // Prazos e estoque são validados aqui como no servidor.
        const offer = buildOfferPayload(formData);
        if (offer.error) {
            setSnackbar({ open: true, message: offer.error, severity: 'warning' });
            return;
        }

        const comissao = commissionInfo.error ? { acao: null } : acaoDaComissao(commission);
        if (comissao.error) {
            setSnackbar({ open: true, message: comissao.error, severity: 'warning' });
            return;
        }
        // O produto já foi salvo quando isto roda: a falha é informada à parte, sem refazer o cadastro.
        const salvarComissao = async (id, config) => {
            if (!comissao.acao) return;
            try {
                const url = `/api/v1/admin/products/${id}/commission`;
                if (comissao.acao === 'put') await api.put(url, comissao.body, config);
                else await api.delete(url, config);
            } catch (err) {
                setSnackbar({ open: true, severity: 'error', message: `Produto salvo, mas a comissão não: ${err.response?.data?.error || err.message}` });
            }
        };

        try {
            const payload = {
                ...textAndShipping.payload,
                preco: Number(formData.preco),
                ...offer.payload,
                is_ativo: formData.is_ativo,
                is_physical_reward: formData.is_physical_reward,
                carbon_stored_kg: Number(formData.carbon_stored_kg),
                fotos: formData.foto_url ? [{ src: formData.foto_url, alt: (formData.nome || 'produto').padEnd(10, '_'), type: 'principal' }] : []
            };

            const token = await user.getIdToken();
            const config = { headers: { Authorization: `Bearer ${token}` } };

            if (editingProduct) {
                await api.put(`/produtos/${editingProduct.id}`, payload, config);
                await recordAudit({
                    action: 'UPDATE',
                    entity: 'PRODUCT',
                    entityId: String(editingProduct.id),
                    before: editingProduct,
                    after: { ...payload, id: editingProduct.id },
                    user
                });
                if (payload.is_physical_reward) {
                    setSnackbar({ open: true, message: 'Produto atualizado e geração de recompensa física ativada com sucesso!', severity: 'success' });
                } else {
                    setSnackbar({ open: true, message: 'Produto atualizado com sucesso!', severity: 'success' });
                }
                await salvarComissao(editingProduct.id, config);
            } else {
                const response = await api.post('/produtos', payload, config);
                await recordAudit({
                    action: 'CREATE',
                    entity: 'PRODUCT',
                    entityId: String(response.data?.id || 'new'),
                    before: null,
                    after: payload,
                    user
                });
                if (payload.is_physical_reward) {
                    setSnackbar({ open: true, message: 'Produto criado e geração de recompensa física ativada com sucesso!', severity: 'success' });
                } else {
                    setSnackbar({ open: true, message: 'Produto criado com sucesso!', severity: 'success' });
                }
                await salvarComissao(response.data?.id, config);
            }

            await clearDraft(); // Clear draft on success
            handleCloseDialog();
            fetchProducts();
        } catch (err) {
            console.error(err);
            setSnackbar({ open: true, message: 'Erro ao salvar produto', severity: 'error' });
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm('Tem certeza que deseja deletar este produto?')) {
            try {
                const before = products.find(p => p.id === id);
                const token = await user.getIdToken();
                await api.delete(`/produtos/${id}`, { headers: { Authorization: `Bearer ${token}` } });
                await recordAudit({
                    action: 'DELETE',
                    entity: 'PRODUCT',
                    entityId: String(id),
                    before,
                    after: null,
                    user
                });
                fetchProducts();
            } catch (err) {
                console.error(err);
                setSnackbar({ open: true, message: 'Erro ao deletar produto', severity: 'error' });
            }
        }
    };

    return (
        <Box sx={{ animation: 'fadeIn 0.5s', p: 3 }}>
            <a href="#main-content" onClick={handleSkip} ref={skipRef} style={{ position: 'absolute', left: '-9999px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}>Skip to main content</a>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
                <Typography variant="h5" fontWeight={600}>
                    Gestão de Produtos
                </Typography>
                <Box display="flex" gap={2}>
                    <Button onClick={() => setReminder({ open: true, busy: false, result: null, error: '' })} disabled={pendingCount === 0} data-testid="open-reminder">
                        Avisar produtores
                    </Button>
                    <Button onClick={fetchProducts} startIcon={<Refresh />}>
                        Atualizar
                    </Button>
                    <Button variant="contained" startIcon={<Add />} onClick={() => handleOpenDialog()}>
                        Novo Produto
                    </Button>
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            {pendingCount > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="pending-banner"
                    action={<FormControlLabel control={<Switch size="small" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} inputProps={{ 'aria-label': 'Mostrar só produtos sem dados de frete' }} />} label="Só sem dados de frete" />}>
                    {pendingCount} produto(s) ativo(s) sem dados de frete: não são vendidos com frete até o produtor informar peso, medidas e CEP de origem.
                </Alert>
            )}

            {loading ? (
                <Box display="flex" justifyContent="center" p={4}>
                    <CircularProgress />
                </Box>
            ) : (
                <>
                    {/* Desktop Table View */}
                    <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #e0e0e0', display: { xs: 'none', md: 'block' } }} id="main-content">
                        <Table>
                            <TableHead sx={{ bgcolor: '#f9fafb' }}>
                                <TableRow>
                                    <TableCell>Produto</TableCell>
                                    <TableCell>Preço</TableCell>
                                    <TableCell>Comissão ARPT</TableCell>
                                    <TableCell>Oferta e prazo</TableCell>
                                    <TableCell>Dados de frete</TableCell>
                                    <TableCell>Status</TableCell>
                                    <TableCell align="right">Ações</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {visibleProducts.map((row) => (
                                    <TableRow key={row.id} hover>
                                        <TableCell>
                                            <Box display="flex" alignItems="center" gap={2}>
                                                <Avatar
                                                    src={row.fotos?.[0]?.url}
                                                    variant="rounded"
                                                    sx={{ width: 48, height: 48 }}
                                                >
                                                    <ImageIcon />
                                                </Avatar>
                                                <Box>
                                                    <Typography fontWeight="bold">{row.nome}</Typography>
                                                    <Typography variant="caption" color="textSecondary">{row.info}</Typography>
                                                </Box>
                                            </Box>
                                        </TableCell>
                                        <TableCell>R$ {row.preco}</TableCell>
                                        <TableCell data-testid={`comissao-${row.id}`}>{comissaoTexto(row)}</TableCell>
                                        <TableCell>
                                            <Chip size="small" label={modoLabel(row.modo_oferta)} color={row.modo_oferta === 'PRONTA_ENTREGA' ? 'success' : 'default'} />
                                            <Typography variant="body2" color="textSecondary">{leadTimeLabel(row)}</Typography>
                                        </TableCell>
                                        <TableCell data-testid={`frete-${row.id}`}>
                                            {pendingLabels(row.dados_de_frete_pendentes).length === 0
                                                ? <Chip size="small" color="success" variant="outlined" label="Completo" />
                                                : (<>
                                                    <Chip size="small" color={hasPendingShipping(row) ? 'warning' : 'default'} label={hasPendingShipping(row) ? 'Não vende com frete' : 'Incompleto (inativo)'} />
                                                    <Typography variant="caption" display="block" color="textSecondary">Falta: {pendingLabels(row.dados_de_frete_pendentes).join(', ')}</Typography>
                                                    {row.produtor_user_id && <Typography variant="caption" display="block" color="textSecondary">Produtor: {row.produtor_user_id}</Typography>}
                                                </>)}
                                        </TableCell>
                                        <TableCell>
                                            <Chip
                                                label={row.is_ativo ? "Ativo" : "Inativo"}
                                                color={row.is_ativo ? "success" : "default"}
                                                size="small"
                                            />
                                        </TableCell>
                                        <TableCell align="right">
                                            <IconButton size="small" color="primary" onClick={() => handleOpenView(row)} aria-label="Visualizar Produto">
                                                <Visibility />
                                            </IconButton>
                                            <IconButton size="small" onClick={() => handleOpenDialog(row)} aria-label="Editar Produto">
                                                <Edit />
                                            </IconButton>
                                            <IconButton size="small" color="error" onClick={() => handleDelete(row.id)} aria-label="Deletar Produto">
                                                <Delete />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {products.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={7} align="center">Nenhum produto encontrado</TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    {/* Mobile Card View */}
                    <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 2 }}>
                        {visibleProducts.map((row) => (
                            <Paper key={row.id} sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                <Box display="flex" gap={2} alignItems="center">
                                    <Avatar
                                        src={row.fotos?.[0]?.url}
                                        variant="rounded"
                                        sx={{ width: 60, height: 60 }}
                                    >
                                        <ImageIcon />
                                    </Avatar>
                                    <Box flex={1}>
                                        <Typography fontWeight="bold" variant="subtitle1">{row.nome}</Typography>
                                        <Typography variant="body2" color="textSecondary" noWrap>{row.info}</Typography>
                                    </Box>
                                    <IconButton size="small" onClick={(e) => {
                                        // Simple menu or just actions row
                                    }}>
                                        {/* Could use MoreVert here, but let's just show actions below or inline */}
                                    </IconButton>
                                </Box>

                                <Box display="flex" justifyContent="space-between" alignItems="center">
                                    <Typography variant="body2"><strong>Preço:</strong> R$ {row.preco}</Typography>
                                    <Chip
                                        label={row.is_ativo ? "Ativo" : "Inativo"}
                                        color={row.is_ativo ? "success" : "default"}
                                        size="small"
                                    />
                                </Box>

                                <Typography variant="body2"><strong>Comissão ARPT:</strong> {comissaoTexto(row)}</Typography>

                                {hasPendingShipping(row) && <Alert severity="warning" sx={{ py: 0 }}>Sem dados de frete: {pendingLabels(row.dados_de_frete_pendentes).join(', ')}</Alert>}

                                <Box display="flex" justifyContent="flex-end" gap={1} mt={1}>
                                    <Button size="small" startIcon={<Visibility />} onClick={() => handleOpenView(row)}>
                                        Ver
                                    </Button>
                                    <Button size="small" startIcon={<Edit />} onClick={() => handleOpenDialog(row)}>
                                        Editar
                                    </Button>
                                    <Button size="small" color="error" startIcon={<Delete />} onClick={() => handleDelete(row.id)}>
                                        Excluir
                                    </Button>
                                </Box>
                            </Paper>
                        ))}
                        {products.length === 0 && (
                            <Typography align="center" color="textSecondary">Nenhum produto encontrado</Typography>
                        )}
                    </Box>
                </>
            )}

            {/* Create/Edit Dialog */}
            <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth fullScreen={isMobile}>
                <DialogTitle>{editingProduct ? 'Editar Produto' : 'Novo Produto'}</DialogTitle>
                <DialogContent dividers>
                    <Box display="flex" flexDirection="column" gap={2}>
                        {languageWarning(formData.loaded || NEW_PRODUCT_LANGUAGES) && (
                            <Alert severity="warning">{languageWarning(formData.loaded || NEW_PRODUCT_LANGUAGES)}</Alert>
                        )}
                        <TextField
                            label="Nome do Produto (PT)"
                            fullWidth
                            disabled={!(formData.loaded || NEW_PRODUCT_LANGUAGES).pt}
                            value={formData.nome}
                            onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                        />
                        <Grid item xs={12}>
                            <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                                <Typography variant="caption">Nome do Produto (EN)</Typography>
                                <AIAssistant
                                    initialText={formData.nome_en}
                                    sourceText={formData.nome}
                                    context={`Product: ${formData.nome}`}
                                    onApply={(text) => setFormData({ ...formData, nome_en: text })}
                                    label="Traduzir Nome EN"
                                />
                            </Box>
                            <TextField
                                fullWidth
                                disabled={!(formData.loaded || NEW_PRODUCT_LANGUAGES).en}
                                value={formData.nome_en}
                                onChange={(e) => setFormData({ ...formData, nome_en: e.target.value })}
                            />
                        </Grid>
                        <Grid item xs={12}>
                            <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                                <Typography variant="caption">Descrição / Informações (PT)</Typography>
                                <AIAssistant
                                    initialText={formData.info}
                                    context={`Produto: ${formData.nome}`}
                                    onApply={(text) => setFormData({ ...formData, info: text })}
                                    label="Melhorar Descrição PT"
                                />
                            </Box>
                            <TextField
                                fullWidth
                                label="Informações Adicionais (PT)"
                                disabled={!(formData.loaded || NEW_PRODUCT_LANGUAGES).pt}
                                multiline
                                rows={3}
                                value={formData.info}
                                onChange={(e) => setFormData({ ...formData, info: e.target.value })}
                            />
                        </Grid>
                        <Grid item xs={12}>
                            <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                                <Typography variant="caption">Descrição / Informações (EN)</Typography>
                                <AIAssistant
                                    initialText={formData.info_en}
                                    sourceText={formData.info}
                                    context={`Product: ${formData.nome_en || formData.nome}`}
                                    onApply={(text) => setFormData({ ...formData, info_en: text })}
                                    label="Improve Description EN"
                                />
                            </Box>
                            <TextField
                                fullWidth
                                label="Additional Info (EN)"
                                disabled={!(formData.loaded || NEW_PRODUCT_LANGUAGES).en}
                                multiline
                                rows={3}
                                value={formData.info_en}
                                onChange={(e) => setFormData({ ...formData, info_en: e.target.value })}
                            />
                        </Grid>
                        <Box display="flex" flexDirection={{ xs: 'column', sm: 'row' }} gap={2}>
                            <TextField
                                label="Preço"
                                type="number"
                                fullWidth
                                value={formData.preco}
                                onChange={(e) => setFormData({ ...formData, preco: e.target.value })}
                            />
                            <TextField
                                select
                                label="Modo de oferta"
                                fullWidth
                                value={formData.modo_oferta || 'ENCOMENDA'}
                                onChange={(e) => setFormData({ ...formData, modo_oferta: e.target.value })}
                                helperText="Pronta entrega tem estoque; encomenda é produzida sob pedido."
                            >
                                {Object.entries(MODOS).map(([value, label]) => (
                                    <MenuItem key={value} value={value}>{label}</MenuItem>
                                ))}
                            </TextField>
                            {(formData.modo_oferta || 'ENCOMENDA') === 'PRONTA_ENTREGA' ? (
                                <TextField
                                    label="Estoque (unidades)"
                                    type="number"
                                    fullWidth
                                    required
                                    inputProps={{ min: 0, step: 1 }}
                                    value={formData.estoque ?? ''}
                                    onChange={(e) => setFormData({ ...formData, estoque: e.target.value })}
                                />
                            ) : (
                                <Box display="flex" gap={2}>
                                    <TextField
                                        label="Produção mínima (dias)"
                                        type="number"
                                        fullWidth
                                        required
                                        inputProps={{ min: 0, step: 1 }}
                                        value={formData.prazo_producao_dias_min ?? ''}
                                        onChange={(e) => setFormData({ ...formData, prazo_producao_dias_min: e.target.value })}
                                    />
                                    <TextField
                                        label="Produção máxima (dias)"
                                        type="number"
                                        fullWidth
                                        required
                                        inputProps={{ min: 0, step: 1 }}
                                        value={formData.prazo_producao_dias_max ?? ''}
                                        onChange={(e) => setFormData({ ...formData, prazo_producao_dias_max: e.target.value })}
                                    />
                                </Box>
                            )}
                            <TextField
                                label="Prazo de despacho (dias)"
                                type="number"
                                fullWidth
                                required={(formData.modo_oferta || 'ENCOMENDA') === 'PRONTA_ENTREGA'}
                                inputProps={{ min: 0, step: 1 }}
                                value={formData.prazo_despacho_dias ?? ''}
                                onChange={(e) => setFormData({ ...formData, prazo_despacho_dias: e.target.value })}
                                helperText="O frete é somado pelo servidor na cotação."
                            />
                            <Box display="flex" gap={2}>
                                <TextField
                                    label="Capacidade semanal (opcional)"
                                    type="number"
                                    fullWidth
                                    inputProps={{ min: 0, step: 1 }}
                                    value={formData.capacidade_semanal ?? ''}
                                    onChange={(e) => setFormData({ ...formData, capacidade_semanal: e.target.value })}
                                />
                                {(formData.modo_oferta || 'ENCOMENDA') === 'ENCOMENDA' && (
                                    <TextField
                                        label="Limite da fila (opcional)"
                                        type="number"
                                        fullWidth
                                        inputProps={{ min: 0, step: 1 }}
                                        value={formData.limite_fila ?? ''}
                                        onChange={(e) => setFormData({ ...formData, limite_fila: e.target.value })}
                                        helperText="Sem limite, a fila nunca enche."
                                    />
                                )}
                            </Box>
                            <TextField
                                label="Carbono Estocado (kg)"
                                type="number"
                                fullWidth
                                value={formData.carbon_stored_kg}
                                onChange={(e) => setFormData({ ...formData, carbon_stored_kg: e.target.value })}
                                helperText="Estimativa de carbono para este produto"
                            />
                        </Box>
                        <Typography variant="subtitle2" sx={{ mt: 2, mb: 1, color: 'text.secondary' }}>Dimensões e Peso (Opcional - usado para frete)</Typography>
                        <Box display="flex" flexDirection={{ xs: 'column', sm: 'row' }} gap={2}>
                            <TextField
                                label="Peso (g)"
                                type="number"
                                fullWidth
                                value={formData.weight_grams}
                                error={Boolean(shippingFieldError.weight_grams)}
                                helperText={shippingFieldError.weight_grams}
                                onChange={(e) => { setShippingFieldError({}); setFormData({ ...formData, weight_grams: e.target.value }); }}
                            />
                            <TextField
                                label="Largura (cm)"
                                type="number"
                                fullWidth
                                value={formData.width_cm}
                                error={Boolean(shippingFieldError.width_cm)}
                                helperText={shippingFieldError.width_cm}
                                onChange={(e) => { setShippingFieldError({}); setFormData({ ...formData, width_cm: e.target.value }); }}
                            />
                            <TextField
                                label="Altura (cm)"
                                type="number"
                                fullWidth
                                value={formData.height_cm}
                                error={Boolean(shippingFieldError.height_cm)}
                                helperText={shippingFieldError.height_cm}
                                onChange={(e) => { setShippingFieldError({}); setFormData({ ...formData, height_cm: e.target.value }); }}
                            />
                            <TextField
                                label="Profundidade (cm)"
                                type="number"
                                fullWidth
                                value={formData.length_cm}
                                error={Boolean(shippingFieldError.length_cm)}
                                helperText={shippingFieldError.length_cm}
                                onChange={(e) => { setShippingFieldError({}); setFormData({ ...formData, length_cm: e.target.value }); }}
                            />
                        </Box>
                        <TextField
                            label="CEP de origem do envio"
                            fullWidth
                            placeholder="69000-000"
                            error={Boolean(shippingFieldError.cep_origem)}
                            helperText={shippingFieldError.cep_origem || "De onde este produto é despachado. Sem peso, medidas e CEP de origem o produto não é vendido com frete."}
                            value={formData.cep_origem ?? ''}
                            onChange={(e) => { setShippingFieldError({}); setFormData({ ...formData, cep_origem: e.target.value }); }}
                            inputProps={{ inputMode: 'numeric' }}
                        />
                        <TextField
                            label="URL da Foto"
                            fullWidth
                            value={formData.foto_url}
                            onChange={(e) => {
                                setFormData({ ...formData, foto_url: e.target.value });
                                setImgError(false); // Reset error on change
                            }}
                            helperText="URL direta para a imagem do produto"
                        />

                        {/* Image Preview */}
                        {formData.foto_url && !imgError ? (
                            <Box
                                display="flex"
                                justifyContent="center"
                                p={1}
                                border="1px dashed #ccc"
                                borderRadius={1}
                                bgcolor="grey.50"
                            >
                                <img
                                    src={formData.foto_url}
                                    alt="Preview"
                                    style={{ maxWidth: '100%', maxHeight: 200, objectFit: 'contain' }}
                                    onError={() => setImgError(true)}
                                />
                            </Box>
                        ) : formData.foto_url && imgError && (
                            <Box
                                display="flex"
                                alignItems="center"
                                gap={1}
                                color="error.main"
                                bgcolor="error.light"
                                p={1}
                                borderRadius={1}
                            >
                                <BrokenImage fontSize="small" />
                                <Typography variant="caption">Não foi possível carregar a imagem</Typography>
                            </Box>
                        )}

                        <ProductCommissionSection
                            value={commission}
                            onChange={setCommission}
                            global={commissions?.global}
                            historico={commissionInfo.historico}
                            error={commissionInfo.error}
                        />

                        <FormControlLabel
                            control={
                                <Switch
                                    checked={formData.is_ativo}
                                    onChange={(e) => setFormData({ ...formData, is_ativo: e.target.checked })}
                                />
                            }
                            label="Produto Ativo"
                        />
                        <FormControlLabel
                            control={
                                <Switch
                                    checked={formData.is_physical_reward}
                                    onChange={(e) => setFormData({ ...formData, is_physical_reward: e.target.checked })}
                                />
                            }
                            label="Gera Recompensa Física (Placa Metálica)"
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ p: 2, flexWrap: 'wrap', gap: 1 }}>
                    <Button onClick={handleCloseDialog} fullWidth={{ xs: true, sm: false }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleSave} fullWidth={{ xs: true, sm: false }}>Salvar</Button>
                </DialogActions>
            </Dialog>

            {/* View Dialog */}
            <Dialog open={openViewDialog} onClose={handleCloseView} maxWidth="sm" fullWidth fullScreen={isMobile}>
                <DialogTitle>
                    {viewingProduct?.nome}
                </DialogTitle>
                <DialogContent dividers>
                    {viewingProduct && (
                        <Grid container spacing={2}>
                            <Grid item xs={12} display="flex" justifyContent="center">
                                {viewingProduct.fotos?.[0]?.url && !imgError ? (
                                    <Box
                                        component="img"
                                        src={viewingProduct.fotos[0].url}
                                        alt={viewingProduct.nome}
                                        onError={() => setImgError(true)}
                                        sx={{
                                            maxWidth: '100%',
                                            maxHeight: 300,
                                            borderRadius: 1,
                                            objectFit: 'contain'
                                        }}
                                    />
                                ) : (
                                    <Box
                                        display="flex"
                                        alignItems="center"
                                        justifyContent="center"
                                        flexDirection="column"
                                        sx={{
                                            width: '100%',
                                            height: 200,
                                            bgcolor: 'grey.100',
                                            borderRadius: 1
                                        }}
                                    >
                                        {viewingProduct.fotos?.[0]?.url ? (
                                            <BrokenImage sx={{ fontSize: 60, color: 'grey.300', mb: 1 }} />
                                        ) : (
                                            <ImageIcon sx={{ fontSize: 60, color: 'grey.300' }} />
                                        )}
                                        <Typography variant="caption" color="textSecondary">
                                            {viewingProduct.fotos?.[0]?.url ? "Erro ao carregar imagem" : "Sem foto"}
                                        </Typography>
                                    </Box>
                                )}
                            </Grid>
                            <Grid item xs={12}>
                                <Typography variant="subtitle2" color="textSecondary">Descrição (PT)</Typography>
                                {viewingProduct.info?.trim()
                                    ? <DescricaoRica value={viewingProduct.info} />
                                    : <Typography variant="body1" paragraph>Sem descrição.</Typography>}

                                <Typography variant="subtitle2" color="textSecondary">Descrição (EN)</Typography>
                                {(viewingProduct.translations?.en?.info || viewingProduct.info_en)?.trim()
                                    ? <DescricaoRica value={viewingProduct.translations?.en?.info || viewingProduct.info_en} />
                                    : <Typography variant="body1" paragraph>No description available.</Typography>}

                                <Box display="flex" justifyContent="space-between" mt={2}>
                                    <Box>
                                        <Typography variant="subtitle2" color="textSecondary">Preço</Typography>
                                        <Typography variant="h6" color="primary">R$ {viewingProduct.preco}</Typography>
                                    </Box>
                                    <Box>
                                        <Typography variant="subtitle2" color="textSecondary">Oferta e prazo</Typography>
                                        <Typography variant="body1">{modoLabel(viewingProduct.modo_oferta)} · {leadTimeLabel(viewingProduct)}</Typography>
                                        {viewingProduct.modo_oferta === 'PRONTA_ENTREGA' && (
                                            <Typography variant="body2" color="textSecondary">Estoque: {viewingProduct.estoque ?? 0}</Typography>
                                        )}
                                    </Box>
                                    <Box>
                                        <Typography variant="subtitle2" color="textSecondary">Status</Typography>
                                        <Chip
                                            label={viewingProduct.is_ativo ? "Ativo" : "Inativo"}
                                            color={viewingProduct.is_ativo ? "success" : "default"}
                                            size="small"
                                        />
                                    </Box>
                                    <Box>
                                        <Typography variant="subtitle2" color="textSecondary">Carbono</Typography>
                                        <Typography variant="body1">{viewingProduct.carbon_stored_kg || 0} kg</Typography>
                                    </Box>
                                </Box>
                            </Grid>
                            {comissaoDe(viewingProduct) && (
                                <Grid item xs={12}>
                                    <Typography variant="subtitle2">Comissão ARPT</Typography>
                                    <Typography variant="body2">{comissaoTexto(viewingProduct)}</Typography>
                                    {comissaoDe(viewingProduct).justificativa && (
                                        <Typography variant="body2" color="textSecondary">Justificativa: {comissaoDe(viewingProduct).justificativa}</Typography>
                                    )}
                                </Grid>
                            )}
                        </Grid>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCloseView}>Fechar</Button>
                    <Button
                        variant="contained"
                        onClick={() => {
                            handleCloseView();
                            handleOpenDialog(viewingProduct);
                        }}
                    >
                        Editar
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={reminder.open} onClose={() => !reminder.busy && setReminder((r) => ({ ...r, open: false }))} maxWidth="sm" fullWidth>
                <DialogTitle>Avisar produtores</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                        Envia e-mail e push aos produtores que têm produto ativo sem dados de frete, com a contagem e a orientação de abrir o app Manejar.
                        Cada produtor recebe no máximo um aviso por intervalo. Use <strong>Simular</strong> para ver quantos seriam avisados, sem enviar nada.
                    </Typography>
                    {reminder.error && <Alert severity="error" data-testid="reminder-error">{reminder.error}</Alert>}
                    {reminder.result && <Alert severity={reminder.result.simulado ? 'info' : 'success'} data-testid="reminder-result">{reminderSummaryText(reminder.result)}</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setReminder((r) => ({ ...r, open: false }))} disabled={reminder.busy}>Fechar</Button>
                    <Button onClick={() => runReminder(true)} disabled={reminder.busy} data-testid="reminder-simulate">Simular</Button>
                    <Button variant="contained" color="warning" disabled={reminder.busy} data-testid="reminder-send"
                        onClick={() => { if (window.confirm('Enviar o aviso por e-mail e push aos produtores com pendência?')) runReminder(false); }}>Enviar aviso</Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={handleCloseSnackbar}
            >
                <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </Box >
    );
};
