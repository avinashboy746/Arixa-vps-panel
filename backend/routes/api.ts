import { Router } from 'express';
import {
  addIpAddress,
  addPlan,
  createCustomer,
  createTicket,
  createVps,
  downloadPackage,
  exchangeDiscordSession,
  getAdminDiscordSettings,
  getAdminOverview,
  getAuthStatus,
  getCustomerPortal,
  getDiagnostics,
  getDiscordAuthUrl,
  getMe,
  getPackageFile,
  getPackageManifest,
  login,
  markOrderPaid,
  performVpsAction,
  registerCustomer,
  replyTicket,
  resolveErrorEvent,
  runConsoleCommand,
  setupAdmin,
  testDiscordBot,
  testDiscordWebhook,
  toggleCustomerStatus,
  updateAccount,
  updateAdminDiscordSettings,
  updateBranding,
  updateInstallerConfig,
  updateSettings,
} from '../controllers/panelController.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';

export const apiRouter = Router();

// Public auth & first-run bootstrap
apiRouter.get('/auth/status', getAuthStatus);
apiRouter.post('/auth/setup-admin', setupAdmin);
apiRouter.post('/auth/login', login);
apiRouter.post('/auth/register', registerCustomer);

// Discord OAuth2 popup flow
apiRouter.get('/auth/discord/url', getDiscordAuthUrl);
apiRouter.get('/auth/discord/session', exchangeDiscordSession);

// Authenticated account
apiRouter.get('/auth/me', requireAuth, getMe);
apiRouter.patch('/account', requireAuth, updateAccount);

// Admin overview & management
apiRouter.get('/admin/overview', requireAdmin, getAdminOverview);
apiRouter.post('/admin/vps', requireAdmin, createVps);
apiRouter.post('/admin/customers', requireAdmin, createCustomer);
apiRouter.patch('/admin/customers/:id/status', requireAdmin, toggleCustomerStatus);
apiRouter.post('/admin/ips', requireAdmin, addIpAddress);
apiRouter.post('/admin/plans', requireAdmin, addPlan);
apiRouter.patch('/admin/settings', requireAdmin, updateSettings);
apiRouter.patch('/admin/branding', requireAdmin, updateBranding);
apiRouter.patch('/admin/installer-config', requireAdmin, updateInstallerConfig);
apiRouter.get('/admin/discord', requireAdmin, getAdminDiscordSettings);
apiRouter.patch('/admin/discord', requireAdmin, updateAdminDiscordSettings);
apiRouter.post('/admin/discord/test-bot', requireAdmin, testDiscordBot);
apiRouter.post('/admin/discord/test-webhook', requireAdmin, testDiscordWebhook);
apiRouter.patch('/admin/errors/:id/resolve', requireAdmin, resolveErrorEvent);
apiRouter.get('/admin/diagnostics', requireAdmin, getDiagnostics);

// Single-project package inspection (admin)
apiRouter.get('/package/files', requireAdmin, getPackageManifest);
apiRouter.get('/package/file', requireAdmin, getPackageFile);
apiRouter.get('/package/download', requireAdmin, downloadPackage);

// Customer portal (also previewable by admin)
apiRouter.get('/customer/portal', requireAuth, getCustomerPortal);

// Shared VPS actions (ownership-verified in controller)
apiRouter.post('/vps/:id/action', requireAuth, performVpsAction);
apiRouter.post('/vps/:id/console', requireAuth, runConsoleCommand);

// Orders / billing / support tickets
apiRouter.post('/orders/:id/pay', requireAuth, markOrderPaid);
apiRouter.post('/tickets', requireAuth, createTicket);
apiRouter.post('/tickets/:id/reply', requireAuth, replyTicket);
