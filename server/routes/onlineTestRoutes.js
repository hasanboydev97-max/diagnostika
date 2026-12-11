import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { validate, serverSchemas } from '../middleware/validate.js';
import {
  getTests,
  getTeacherSummary,
  getTestById,
  getTestResults,
  exportToPdf,
  exportToDocx,
  exportToExcel,
  createTest,
  duplicateTest,
  submitTestResult,
  deleteTest,
  getTestResultById,
  deleteTestResult,
  generateAITest,
  generateOcrTest,
  classAnalysis
} from '../controllers/onlineTestController.js';

const router = express.Router();
const resultsRouter = express.Router();

// --- /api/online-tests ---
router.get('/', authMiddleware, getTests);
router.get('/summary', authMiddleware, getTeacherSummary); // '/:id' dan oldin turishi shart
router.post('/', authMiddleware, validate(serverSchemas.createTest), createTest);
router.post('/generate', authMiddleware, generateAITest);
router.post('/generate-ocr', authMiddleware, generateOcrTest);
router.post('/:id/duplicate', authMiddleware, duplicateTest);


router.get('/:id', getTestById);
router.delete('/:id', authMiddleware, deleteTest);

router.get('/:id/results', authMiddleware, getTestResults);
router.post('/:id/class-analysis', authMiddleware, classAnalysis);

router.get('/:id/export/pdf', authMiddleware, exportToPdf);
router.get('/:id/export/docx', authMiddleware, exportToDocx);
router.get('/:id/export/excel', authMiddleware, exportToExcel);

// --- /api/online-test-results ---
resultsRouter.post('/', submitTestResult);
resultsRouter.get('/:id', getTestResultById);
resultsRouter.delete('/:id', authMiddleware, deleteTestResult);

export { router as onlineTestRoutes, resultsRouter as onlineTestResultRoutes };
