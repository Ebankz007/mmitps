/**
 * SubscriptionController — PostgreSQL edition.
 */
const SubscriptionService = require('../services/SubscriptionService');
const PaymentService = require('../services/PaymentService');
const PlanRepository = require('../repositories/PlanRepository');
const catchAsync = require('../utils/catchAsync');
const ApiResponse = require('../utils/ApiResponse');
const ApiError = require('../utils/ApiError');

exports.getMySubscription = catchAsync(async (req, res) => {
    const subscription = await SubscriptionService.getSubscription(req.user.id);
    res.status(200).json(new ApiResponse(true, subscription, 'Subscription retrieved'));
});

exports.subscribe = catchAsync(async (req, res) => {
    const { planCode, serviceKey, paymentReference } = req.body;

    if (!planCode) {
        throw ApiError.badRequest('Plan code is required');
    }
    const subscription = await SubscriptionService.subscribe(
        req.user.id, planCode, serviceKey, paymentReference
    );
    res.status(201).json(new ApiResponse(true, subscription, 'Subscribed successfully'));
});

/** Start a paid subscription: creates a pending payment, never activates. */
exports.checkout = catchAsync(async (req, res) => {
    const { planCode, provider, method } = req.body;
    if (!planCode) throw ApiError.badRequest('Plan code is required');
    const plan = await PlanRepository.findByCode(planCode);
    if (!plan) throw ApiError.notFound('Plan not found');
    const amount = Number(plan.price) || 0;
    if (amount <= 0) throw ApiError.badRequest('Plan is free — subscribe directly');

    const { serviceKey } = req.body;
    const checkout = await PaymentService.createCheckout({
        userId: req.user.id,
        amount,
        currency: plan.currency || 'USD',
        kind: 'subscription',
        provider: provider || method,
        metadata: { planCode, ...(serviceKey ? { serviceKey } : {}) },
        returnPath: '/dashboard/financial/purchase',
    });
    res.status(200).json(new ApiResponse(true, checkout, 'Subscription checkout created'));
});

exports.cancelSubscription = catchAsync(async (req, res) => {
    const subscription = await SubscriptionService.cancelSubscription(req.user.id, req.params.id);
    res.status(200).json(new ApiResponse(true, subscription, 'Subscription canceled'));
});

exports.getAvailablePlans = catchAsync(async (req, res) => {
    const plans = await SubscriptionService.getAvailablePlans();
    res.status(200).json(new ApiResponse(true, plans, 'Available plans retrieved'));
});

