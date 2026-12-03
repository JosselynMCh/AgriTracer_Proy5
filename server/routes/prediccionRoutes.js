import { Router } from 'express'
import {
  getCorridorWeather,
  getPrediccion,
  savePrediccionRun,
} from '../controllers/prediccionController.js'
import { requireAuth } from '../middlewares/authMiddleware.js'

const router = Router()
router.get('/', requireAuth, getPrediccion)
router.get('/clima', requireAuth, getCorridorWeather)
router.post('/ejecutar', requireAuth, savePrediccionRun)

export default router
