import React, { useEffect } from 'react';
import { ThemeProvider, CssBaseline, CircularProgress, Box } from '@mui/material';
import { theme } from './theme';
import { Layout, ErrorBoundary } from './components';
import { Dashboard, Projects, Properties, Necromassa, Sponsors, Login, Users, Rewards, Certificates, Products, AuditLogs, GeminiSettings, PaymentConfig, MediaManager, ErrorLogs, Refunds, ForestIntelligence, Adoptions, PhysicalPieces, Notifications, DeveloperSettings, ProductSimulation, Dropshipping, ManejoLogs, DropshippingAdmin, DropshipperDetails, Producers, ProducerDetails, AdminOrders, PrivacySettings, AnalyticsDashboard, TermsOfUse, AnalyticsPixels, ExitSurvey, Monitoring, StoreCustomers, SocialLogin, Manual, WoodOrigin } from './pages';
import { CertificateView } from './pages/CertificateView';
import { GrowthIndicators } from './pages/GrowthIndicators';
import { GrowthCampaigns } from './pages/GrowthCampaigns';
import { Coupons } from './pages/Coupons';
import { ProductCategories } from './pages/ProductCategories';
import { Customs } from './pages/Customs';
import { GuiaBiofilico } from './pages/GuiaBiofilico';
import { AgenteIA } from './pages/AgenteIA';
import StorePanel from './modules/store-panel/StorePanel';
import { useAdmin } from './contexts/AdminContext';
import { useAuth } from './contexts/AuthContext.jsx';
import { ErrorProvider, useError } from './contexts/ErrorContext';
import { setupInterceptors } from './services/api';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';

const PrivateRoute = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Layout>{children}</Layout>;
};

const AxiosInterceptorSetup = () => {
  const { logError } = useError();
  useEffect(() => {
    setupInterceptors(logError);
  }, [logError]);
  return null;
};

export default function App() {
  useEffect(() => {
    console.log(`🚀 [Build Info] App version: 11.0.1 - Deployed: ${new Date().toLocaleString()}`);
  }, []);

  return (
    <ErrorProvider>
      <AxiosInterceptorSetup />
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Analytics />
        <Routes>
          <Route path="/certificate/view" element={<CertificateView />} />
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={
            <PrivateRoute>
              <ErrorBoundary>
                <Routes>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="analytics" element={<AnalyticsDashboard />} />
                  <Route path="analytics-pixels" element={<AnalyticsPixels />} />
                  <Route path="exit-survey" element={<ExitSurvey />} />
                  <Route path="growth" element={<GrowthIndicators />} />
                  <Route path="growth-campaigns" element={<GrowthCampaigns />} />
                  <Route path="coupons" element={<Coupons />} />
                  <Route path="product-categories" element={<ProductCategories />} />
                  <Route path="customs" element={<Customs />} />
                  <Route path="guia-biofilico" element={<GuiaBiofilico />} />
                  <Route path="agente-ia" element={<AgenteIA />} />
                  <Route path="projects" element={<Projects />} />
                  <Route path="properties" element={<Properties />} />
                  <Route path="necromassa" element={<Necromassa />} />
                  <Route path="sponsors" element={<Sponsors />} />
                  <Route path="refunds" element={<Refunds />} />
                  <Route path="users" element={<Users />} />
                  <Route path="rewards" element={<Rewards />} />
                  <Route path="notifications" element={<Notifications />} />
                  <Route path="physical-pieces" element={<PhysicalPieces />} />
                  <Route path="products" element={<Products />} />
                  <Route path="certificates" element={<Certificates />} />
                  <Route path="audit" element={<AuditLogs />} />
                  <Route path="manejo-logs" element={<ManejoLogs />} />
                  <Route path="gemini-settings" element={<GeminiSettings />} />
                  <Route path="payment-config" element={<PaymentConfig />} />
                  <Route path="media-manager" element={<MediaManager />} />
                  <Route path="forest-intelligence" element={<ForestIntelligence />} />
                  <Route path="adoptions" element={<Adoptions />} />
                  <Route path="developer-settings" element={<DeveloperSettings />} />
                  <Route path="error-logs" element={<ErrorLogs />} />
                  <Route path="monitoring" element={<Monitoring />} />
                  <Route path="social-login" element={<SocialLogin />} />
                  <Route path="manual" element={<Manual />} />
                  <Route path="manual/:secao" element={<Manual />} />
                  <Route path="wood-origin" element={<WoodOrigin />} />
                  <Route path="store-customers" element={<StoreCustomers />} />
                  <Route path="product-simulation" element={<ProductSimulation />} />
                  <Route path="dropshipping" element={<Dropshipping />} />
                  <Route path="loja/*" element={<StorePanel />} />
                  <Route path="dropshipping-admin" element={<DropshippingAdmin />} />
                  <Route path="dropshipping-admin/produtores" element={<Producers />} />
                  <Route path="dropshipping-admin/produtores/:id" element={<ProducerDetails />} />
                  <Route path="dropshipping-admin/:id" element={<DropshipperDetails />} />
                  <Route path="orders-admin" element={<AdminOrders />} />
                  <Route path="privacy-settings" element={<PrivacySettings />} />
                  <Route path="terms-of-use" element={<TermsOfUse />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </ErrorBoundary>
            </PrivateRoute>
          } />
        </Routes>
      </ThemeProvider>
    </ErrorProvider>
  );
}
