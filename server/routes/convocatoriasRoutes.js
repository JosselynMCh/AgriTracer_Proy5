import { Router } from 'express'
import {
  createConvocatoria,
  listConvocatorias,
  updateConvocatoriaEstado,
} from '../controllers/convocatoriasController.js'
import { requireAuth } from '../middlewares/authMiddleware.js'

const router = Router()
router.get('/', requireAuth, listConvocatorias)
router.post('/', requireAuth, createConvocatoria)
router.patch('/:id/estado', requireAuth, updateConvocatoriaEstado)

export default router
