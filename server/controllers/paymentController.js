const paymentService = require('../services/paymentService');
const { sendSuccess } = require('../utils/responseHelper');
const asyncHandler = require('../utils/asyncHandler');
const notificationService = require('../services/notificationService');
const { addEmailJob } = require('../queues/queueManager');
const cacheHelper = require('../utils/cacheHelper');

/**
 * Payment Controller - Directs incoming Manual Payment Collection requests to the service layer.
 * Standardizes output formatting and success mappings.
 */

/**
 * Process a new payment entry manually.
 * @route POST /api/payments
 */
const createPayment = asyncHandler(async (req, res) => {
  const staffId = req.user.id || req.user._id;
  const payment = await paymentService.collectPayment(req.body, staffId);

  // Dynamic Notifications Center Trigger via BullMQ
  await notificationService.create({
    title: 'Payment Received',
    message: `Offline payment of ₹${payment.amount} collected via ${payment.paymentMode} for student.`,
    module: 'Fees Management',
    type: 'SUCCESS',
    priority: 'HIGH',
    targetUser: staffId,
    createdBy: staffId,
    referenceId: payment._id,
    referenceType: 'Payment',
    actionUrl: `/fees-management?tab=payments-history`
  });

  // Enqueue receipt notification / email job via BullMQ
  if (req.body.studentEmail || payment.studentId?.email) {
    const studentEmail = req.body.studentEmail || payment.studentId?.email;
    await addEmailJob('payment-receipt-email', {
      type: 'PAYMENT_RECEIPT',
      to: studentEmail,
      subject: `Payment Receipt: ₹${payment.amount} Received`,
      data: {
        amount: payment.amount,
        paymentMode: payment.paymentMode,
        transactionId: payment.transactionId || 'Offline Collection',
        studentName: req.body.studentName || 'Student',
        receiptNumber: payment.receiptNumber || `RCP-${Date.now()}`
      }
    });
  }

  // Invalidate Redis dashboard and report caches
  await cacheHelper.delByPattern('dashboard:*');
  await cacheHelper.delByPattern('report:*');

  return sendSuccess(res, 'Payment registered successfully', payment, 201);
});

/**
 * Get all payment history logs in the system.
 * @route GET /api/payments
 */
const getPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.listAllPayments();
  return sendSuccess(res, 'All payments retrieved successfully', payments, 200);
});

/**
 * Get details for a specific payment entry.
 * @route GET /api/payments/:id
 */
const getPaymentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const payment = await paymentService.getPaymentDetails(id);
  return sendSuccess(res, 'Payment details retrieved successfully', payment, 200);
});

/**
 * Update an existing payment entry and automatically recalculate installment/fee balances.
 * @route PUT /api/payments/:id
 */
const updatePayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const staffId = req.user.id || req.user._id;
  const updated = await paymentService.updatePayment(id, req.body, staffId);
  return sendSuccess(res, 'Payment updated and student dues recalculated successfully', updated, 200);
});

/**
 * Delete a payment entry and automatically recalculate installment/fee balances.
 * @route DELETE /api/payments/:id
 */
const deletePayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const staffId = req.user.id || req.user._id;
  const result = await paymentService.deletePayment(id, staffId);
  return sendSuccess(res, 'Payment deleted and student dues recalculated successfully', result, 200);
});

/**
 * Reconcile a student's installments and fee status with all registered payments.
 * @route POST /api/payments/reconcile/:studentId
 */
const reconcileStudent = asyncHandler(async (req, res) => {
  const { studentId } = req.params;
  const result = await paymentService.reconcileStudentFinancials(studentId);
  return sendSuccess(res, 'Student finances reconciled successfully', result, 200);
});

/**
 * Get payment logs registered for a specific student.
 * Auto-syncs student installments with payments if any discrepancy exists.
 * @route GET /api/payments/student/:studentId
 */
const getPaymentsByStudent = asyncHandler(async (req, res) => {
  const { studentId } = req.params;
  // Ensure installments & feePlan are in sync with payments
  await paymentService.reconcileStudentFinancials(studentId).catch(err => {
    console.warn('Reconcile notice on payment fetch:', err.message);
  });
  const payments = await paymentService.getStudentPayments(studentId);
  return sendSuccess(res, 'Student payment history retrieved successfully', payments, 200);
});

/**
 * Get student activity logs history.
 * @route GET /api/payments/logs/student/:studentId
 */
const getStudentActivityLogs = asyncHandler(async (req, res) => {
  const { studentId } = req.params;
  const logs = await paymentService.getStudentLogs(studentId);
  return sendSuccess(res, 'Student activity logs retrieved successfully', logs, 200);
});

module.exports = {
  createPayment,
  getPayments,
  getPaymentById,
  updatePayment,
  deletePayment,
  reconcileStudent,
  getPaymentsByStudent,
  getStudentActivityLogs
};
