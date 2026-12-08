import { Router } from 'express';
import { requireSupabaseUser } from '../middleware/auth.js';
import { listarHabilidadesBncc } from '../services/bncc.service.js';

const router = Router();

function parsePage(value: unknown, fallback: number, maximum: number): number | null {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= maximum ? parsed : null;
}

function stringQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

router.get('/bncc', requireSupabaseUser, async (request, response) => {
  const page = parsePage(request.query['page'], 1, 1_000_000);
  const pageSize = parsePage(request.query['pageSize'], 20, 100);
  if (page === null || pageSize === null) {
    response.status(400).json({ error: 'page deve ser positivo e pageSize deve estar entre 1 e 100.' });
    return;
  }

  const codigo = stringQuery(request.query['codigo']);
  const q = stringQuery(request.query['q']);
  const componenteCurricular = stringQuery(request.query['componenteCurricular']);
  const areaConhecimento = stringQuery(request.query['areaConhecimento']);
  const anoEscolar = stringQuery(request.query['anoEscolar']);
  const result = await listarHabilidadesBncc({
    ...(codigo ? { codigo } : {}),
    ...(q ? { q } : {}),
    ...(componenteCurricular ? { componenteCurricular } : {}),
    ...(areaConhecimento ? { areaConhecimento } : {}),
    ...(anoEscolar ? { anoEscolar } : {}),
    page,
    pageSize,
  });
  response.json(result);
});

export default router;
