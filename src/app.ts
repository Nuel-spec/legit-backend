import express from 'express';
import {supportRouter} from './support/router.js';
import {SupportService} from './support/service.js';
import {MarketingService} from './marketing/service.js';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import type { Logger } from 'pino';
import { createErrorHandler } from './errors.js';
import { authRouter } from './auth/router.js';
import type { AuthService } from './auth/service.js';
import { sellerRouter } from './sellers/router.js';
import { SellerRepository } from './sellers/repository.js';
import { SellerService } from './sellers/service.js';
import { catalogueRouter } from './catalogue/router.js';
import { CatalogueService } from './catalogue/service.js';
import { CatalogueRepository } from './catalogue/repository.js';
import { basketRouter } from './baskets/router.js';
import { BasketService } from './baskets/service.js';
import { BasketRepository } from './baskets/repository.js';
import { CheckoutService } from './baskets/checkout-service.js';
import { orderRouter } from './orders/router.js';
import { OrderService } from './orders/service.js';
import { OrderRepository } from './orders/repository.js';
import {PaymentService} from './payments/service.js';
import {paymentRouter} from './payments/router.js';
import {createPaymentProvider} from './payments/config.js';
import type {PaymentProvider} from './payments/provider.js';
import {AuthError} from './auth/service.js';
import {FulfilmentService} from './fulfilment/service.js';
import {fulfilmentRouter} from './fulfilment/router.js';
import type {RefundProvider} from './fulfilment/provider.js';
import {EarningsService} from './earnings/service.js';
import {earningsRouter} from './earnings/router.js';
import {merchandisingRouter} from './merchandising/router.js';
import {MerchandisingService} from './merchandising/service.js';
import {ReportingService} from './reporting/service.js';
import type {TransferProvider} from './earnings/provider.js';

export function createApp(dependencies: { ready: () => Promise<void>; logger: Logger; auth?: AuthService; payments?:PaymentProvider|false;trustProxy?:'none'|'loopback' }) {
  const app = express();
  app.disable('x-powered-by');
  if(dependencies.trustProxy==='loopback')app.set('trust proxy','loopback');
  app.use(helmet());
  app.use((req, res, next) => {
    const supplied = req.get('x-request-id');
    res.locals.requestId = supplied && /^[a-zA-Z0-9_-]{1,64}$/.test(supplied) ? supplied : randomUUID();
    res.set('x-request-id', res.locals.requestId as string);
    res.on('finish', () => dependencies.logger.info({ requestId: res.locals.requestId, method: req.method,
      status: res.statusCode }, 'request completed')); // No URL/query/body/header/exception logging.
    next();
  });
  const provider=dependencies.auth&&dependencies.payments!==false
    ?dependencies.payments??createPaymentProvider(process.env,dependencies.auth.repository.pool,dependencies.auth.emailKey):undefined;
  const payments=dependencies.auth&&provider?new PaymentService(new OrderRepository(dependencies.auth.repository.pool),provider,dependencies.auth.emailKey):undefined;
  app.post('/api/v1/payments/webhooks/paystack',express.raw({type:'application/json',limit:'256kb',inflate:false}),async(req,res)=>{
    res.set('Cache-Control','no-store');
    if(!payments)throw new AuthError(503,'PAYMENTS_NOT_CONFIGURED');
    if(!Buffer.isBuffer(req.body))throw new AuthError(400,'INVALID_INPUT');
    res.json({data:await payments.webhook(req.body,req.get('x-paystack-signature')),meta:{requestId:res.locals.requestId}});
  });
  app.use(express.json({ limit: '32kb' }));
  app.get('/health', (_req, res) => res.set('Cache-Control','no-store').json({ data: { status: 'ok' }, meta: { requestId: res.locals.requestId } }));
  app.get('/ready', async (_req, res) => {
    res.set('Cache-Control','no-store');
    try { await dependencies.ready(); }
    catch { res.status(503).json({ error: { code: 'NOT_READY', message: 'Service unavailable' }, meta: { requestId: res.locals.requestId } }); return; }
    res.json({ data: { status: 'ready' }, meta: { requestId: res.locals.requestId } });
  });
  if (dependencies.auth) {
    app.use('/api/v1', authRouter(dependencies.auth));
    app.use('/api/v1', sellerRouter(dependencies.auth, new SellerService(new SellerRepository(dependencies.auth.repository.pool))));
    app.use('/api/v1', catalogueRouter(dependencies.auth, new CatalogueService(new CatalogueRepository(dependencies.auth.repository.pool))));
    const contentRepo=new OrderRepository(dependencies.auth.repository.pool);
    app.use('/api/v1',supportRouter(dependencies.auth,new SupportService(contentRepo,dependencies.auth.emailKey),new MarketingService(contentRepo,dependencies.auth.emailKey)));
    app.use('/api/v1',merchandisingRouter(dependencies.auth,new MerchandisingService(contentRepo),new ReportingService(contentRepo)));
    const baskets = new BasketRepository(dependencies.auth.repository.pool);
    app.use('/api/v1', basketRouter(dependencies.auth, new BasketService(baskets), new CheckoutService(baskets)));
    app.use('/api/v1', orderRouter(dependencies.auth, new OrderService(new OrderRepository(dependencies.auth.repository.pool))));
    app.use('/api/v1', paymentRouter(dependencies.auth,payments));
    const refunds=provider&&'createRefund' in provider&&'findRefund' in provider?provider as PaymentProvider&RefundProvider:undefined;
    app.use('/api/v1',fulfilmentRouter(dependencies.auth,new FulfilmentService(new OrderRepository(dependencies.auth.repository.pool),refunds,dependencies.auth.emailKey)));
    const transfers=provider&&'verifyTransfer'in provider?provider as PaymentProvider&TransferProvider:undefined;
    app.use('/api/v1',earningsRouter(dependencies.auth,new EarningsService(new OrderRepository(dependencies.auth.repository.pool),transfers,dependencies.auth.emailKey)));
  }
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' }, meta: { requestId: res.locals.requestId } }));
  app.use(createErrorHandler(dependencies.logger));
  return app;
}
