'use strict';

import express from 'express';
import { SubscriptionApiController } from '../controllers/subscription.controller';

const router = express.Router();

router.post('/plans', SubscriptionApiController.createPlan);
router.get('/plans', SubscriptionApiController.listPlans);
router.get('/status', SubscriptionApiController.getCreatorStatus);
router.post('/daily-pass/stack', SubscriptionApiController.stackPass);
router.post('/sessions', SubscriptionApiController.createSubscriptionSession);
router.get('/entitlements', SubscriptionApiController.getUserEntitlements);
router.post('/verify-token', SubscriptionApiController.verifyEntitlementToken);
router.post('/razorpay-webhook', SubscriptionApiController.handleRazorpayWebhook);
router.post('/stripe-webhook', SubscriptionApiController.handleStripeWebhook);
router.post('/webhook', SubscriptionApiController.handleRazorpayWebhook);
router.get('/:id', SubscriptionApiController.getSubscription);
router.post('/:id/cancel', SubscriptionApiController.cancelSubscription);
router.post('/:id/pause', SubscriptionApiController.pauseSubscription);
router.post('/:id/resume', SubscriptionApiController.resumeSubscription);
router.post('/run-billing-cycle', SubscriptionApiController.runBillingCycle);

export default router;
