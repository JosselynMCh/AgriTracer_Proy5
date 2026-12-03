import { Router } from 'express'
import { getGlobalFilterOptions } from '../controllers/filtrosController.js'
import { requireAuth } from '../middlewares/authMiddleware.js'

const router = Router()
router.get('/', requireAuth, getGlobalFilterOptions)

export default router
