import express from 'express';
import {
  getSubscriptions,
  updateSubscriptionPlan,
  rejectSubscriptionRequest,
  getStats,
  getOverview,
  getTeachers,
  deleteTeacher,
  getTests,
  getResults,
} from '../controllers/adminController.js';
import { authMiddleware, adminMiddleware } from '../middleware/auth.js';
import { validate, serverSchemas } from '../middleware/validate.js';

const router = express.Router();

// Barcha admin route'lari: avval token, keyin admin roli
router.use(authMiddleware, adminMiddleware);

router.get('/subscriptions', getSubscriptions);
router.post('/subscriptions/update-plan', validate(serverSchemas.updatePlan), updateSubscriptionPlan);
router.post('/subscriptions/reject', rejectSubscriptionRequest);

router.get('/stats', getStats);
router.get('/overview', getOverview);
router.get('/teachers', getTeachers);
router.delete('/teachers/:id', deleteTeacher);
router.get('/tests', getTests);
router.get('/results', getResults);

export default router;
