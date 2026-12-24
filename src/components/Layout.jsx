import React, { useState, useEffect } from 'react';
import {
  Box, Drawer, AppBar, Toolbar, List, Typography, Divider,
  ListItem, ListItemButton, ListItemIcon, ListItemText, IconButton, Avatar, Tooltip,
  Snackbar, Alert
} from '@mui/material';
import {
  Dashboard, FolderOpen, People, Menu as MenuIcon,
  Landscape, Forest, HomeWork, Logout, ManageAccounts, CardGiftcard, CardMembership, LocalOffer, History,
  SettingsSuggest,
  Payment,
  PermMedia,
  BugReport,
  Replay,
  Psychology,
  Notifications,
  Code,
  QrCode,
  TrendingUp,
  Storefront,
  Security,
  AutoGraph,
  Policy,
  MonitorHeart,
  MenuBook,
  PersonSearch
} from '@mui/icons-material';
import { useAdmin } from '../contexts/AdminContext';
import { useAuth } from '../contexts/AuthContext';
import { setQuotaCallback } from '../services/gemini';
import { estadoDoAgente } from '../services/agente';
import { AlertaPendencias } from './AlertaPendencias';
import { LinkManual } from './LinkManual';
import { useNavigate, useLocation } from 'react-router-dom';

const DRAWER_WIDTH = 240;

export const Layout = ({ children }) => {
  const { mobileOpen, handleDrawerToggle } = useAdmin();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Quota Notification State
  const [agenteLigado, setAgenteLigado] = useState(false);
  useEffect(() => { estadoDoAgente().then((e) => setAgenteLigado(!!e.habilitado)); }, []);
  const [quotaMeta, setQuotaMeta] = useState({ open: false, model: "" });

  useEffect(() => {
    // Register global callback for Gemini quota issues
    setQuotaCallback((modelName) => {
      setQuotaMeta({ open: true, model: modelName });
    });
  }, []);

  const handleLogout = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error('Erro ao fazer logout:', error);
    }
  };

  const menuItems = [
    { id: 'dashboard', label: 'Sala de Situação', icon: <Dashboard />, path: '/dashboard' },
    { id: 'analytics', label: 'Analytics e IA', icon: <AutoGraph />, path: '/analytics' },
    { id: 'analytics-pixels', label: 'Analytics / Pixels', icon: <AutoGraph />, path: '/analytics-pixels' },
    { id: 'exit-survey', label: 'Pesquisa de saída', icon: <AutoGraph />, path: '/exit-survey' },
    { id: 'growth', label: 'Indicadores de crescimento', icon: <AutoGraph />, path: '/growth' },
    { id: 'growth-campaigns', label: 'Campanhas de crescimento', icon: <AutoGraph />, path: '/growth-campaigns' },
    { id: 'coupons', label: 'Cupons de desconto', icon: <LocalOffer />, path: '/coupons' },
    { id: 'product-categories', label: 'Categorias de produto', icon: <LocalOffer />, path: '/product-categories' },
    { id: 'customs', label: 'Aduana e exportação', icon: <Payment />, path: '/customs' },
    { id: 'guia-biofilico', label: 'Guia biofílico', icon: <Forest />, path: '/guia-biofilico' },
    { id: 'necromassa', label: 'Necromassa', icon: <Forest />, path: '/necromassa' },
    { id: 'projects', label: 'Gestão Projetos', icon: <FolderOpen />, path: '/projects' },
    { id: 'adoptions', label: 'Gestão de Adoções', icon: <Forest />, path: '/adoptions' },
    { id: 'rewards', label: 'Recompensas', icon: <CardGiftcard />, path: '/rewards' },
    { id: 'physical-pieces', label: 'Peças Físicas', icon: <QrCode />, path: '/physical-pieces' },
    { id: 'products', label: 'Produtos', icon: <CardGiftcard />, path: '/products' },
    { id: 'product-simulation', label: 'Simulação de Produto', icon: <TrendingUp />, path: '/product-simulation' },
    { id: 'certificates', label: 'Certificados', icon: <CardMembership />, path: '/certificates' },
    { id: 'properties', label: 'Propriedades', icon: <HomeWork />, path: '/properties' },
    { id: 'sponsors', label: 'Patrocinadores', icon: <People />, path: '/sponsors' },
    { id: 'refunds', label: 'Reembolsos', icon: <Replay />, path: '/refunds' },
    { id: 'notifications', label: 'Central de Notificações', icon: <Notifications />, path: '/notifications' },
    { id: 'users', label: 'Gestão de Usuários', icon: <ManageAccounts />, path: '/users' },
    { id: 'audit', label: 'Log de Modificações', icon: <History />, path: '/audit' },
    { id: 'manejo-logs', label: 'Log de Manejo', icon: <History />, path: '/manejo-logs' },
    { id: 'payment-config', label: 'Configurações de Pagamento', icon: <Payment />, path: '/payment-config' },
    { id: 'media-manager', label: 'Gerenciador de Arquivos', icon: <PermMedia />, path: '/media-manager' },
    { id: 'forest-intelligence', label: 'Inteligência Florestal', icon: <Psychology />, path: '/forest-intelligence' },
    ...(agenteLigado ? [{ id: 'agente-ia', label: 'Agente de IA', icon: <Psychology />, path: '/agente-ia' }] : []),
    { id: 'gemini-settings', label: 'Configuração IA', icon: <SettingsSuggest />, path: '/gemini-settings' },
    { id: 'developer-settings', label: 'Configurações Dev', icon: <Code />, path: '/developer-settings' },
    { id: 'error-logs', label: 'Log de Erros', icon: <BugReport />, path: '/error-logs' },
    { id: 'monitoring', label: 'Monitoramento', icon: <MonitorHeart />, path: '/monitoring' },
    { id: 'social-login', label: 'Login social', icon: <Security />, path: '/social-login' },
    { id: 'manual', label: 'Manual', icon: <MenuBook />, path: '/manual' },
    { id: 'wood-origin', label: 'Origem da madeira', icon: <Forest />, path: '/wood-origin' },
    { id: 'store-customers', label: 'Clientes de loja', icon: <PersonSearch />, path: '/store-customers' },
    { id: 'store-panel', label: 'Minha loja', icon: <Storefront />, path: '/loja' },
    { id: 'dropshipping-admin', label: 'Admin Dropshipping', icon: <Storefront />, path: '/dropshipping-admin' },
    { id: 'orders-admin', label: 'Pedidos Dropshipping', icon: <Storefront />, path: '/orders-admin' },
    { id: 'privacy-settings', label: 'Privacidade (LGPD)', icon: <Security />, path: '/privacy-settings' },
    { id: 'terms-of-use', label: 'Termos de Uso', icon: <Policy />, path: '/terms-of-use' },
  ];

  const getPageTitle = () => {
    const currentItem = menuItems.find(item => item.path === location.pathname || (item.path === '/manual' && location.pathname.startsWith('/manual')) || (item.path === '/loja' && location.pathname.startsWith('/loja')));
    if (currentItem) return currentItem.label;

    // Fallbacks or special cases
    if (location.pathname.startsWith('/projects/')) return 'Detalhes do Projeto';

    return 'ARPT Admin';
  };

  const drawerContent = (
    <div>
      <Toolbar sx={{ bgcolor: 'primary.main', color: 'white' }}>
        <Landscape sx={{ mr: 2 }} />
        <Typography variant="h6" noWrap>ARPT Admin</Typography>
      </Toolbar>
      <Divider />
      <List>
        {menuItems.map((item) => (
          <ListItem key={item.id} disablePadding>
            <ListItemButton
              selected={location.pathname === item.path}
              onClick={() => {
                navigate(item.path);
                if (window.innerWidth < 600) handleDrawerToggle();
              }}
            >
              <ListItemIcon>{item.icon}</ListItemIcon>
              <ListItemText primary={item.label} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#f4f6f8' }}>
      {/* AppBar */}
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { sm: `${DRAWER_WIDTH}px` },
          bgcolor: 'white',
          color: 'text.primary',
          boxShadow: 1
        }}
      >
        <Toolbar sx={{ px: { xs: 1.5, sm: 3 } }}>
          <IconButton
            color="inherit"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: { xs: 1, sm: 2 }, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1, minWidth: 0, fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>
            {getPageTitle()}
          </Typography>
          <LinkManual />
          <AlertaPendencias />
          <Tooltip title="Sair">
            <IconButton onClick={handleLogout} color="inherit" sx={{ mr: { xs: -1, sm: 1 } }}>
              <Logout />
            </IconButton>
          </Tooltip>
          <Avatar sx={{ bgcolor: 'secondary.main', display: { xs: 'none', sm: 'flex' } }}>A</Avatar>
        </Toolbar>
      </AppBar>

      {/* Drawer */}
      <Box
        component="nav"
        sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }}
      >
        {/* Mobile Drawer */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH
            }
          }}
        >
          {drawerContent}
        </Drawer>

        {/* Desktop Drawer */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH
            }
          }}
          open
        >
          {drawerContent}
        </Drawer>
      </Box>

      {/* Main Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          p: 3,
          width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` }
        }}
      >
        <Toolbar />
        {children}
      </Box>

      {/* Global Notifications */}
      <Snackbar
        open={quotaMeta.open}
        autoHideDuration={6000}
        onClose={() => setQuotaMeta({ ...quotaMeta, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity="warning" variant="filled" onClose={() => setQuotaMeta({ ...quotaMeta, open: false })} sx={{ width: '100%' }}>
          Cota expirada para o modelo {quotaMeta.model}. Alternando para modelo de backup...
        </Alert>
      </Snackbar>
    </Box>
  );
};

