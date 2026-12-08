import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aplicarHabilidadeBnccValidada,
  BnccApiError,
  buscarHabilidadeBncc,
  listarHabilidadesBncc,
  normalizeCodigoBncc,
} from '../src/services/bncc.service.js';

const skill = {
  codigo: 'EF05MA07',
  descricao: 'Resolver problemas de adição e subtração.',
  etapa: 'ensino_fundamental',
  anos: ['5'],
  area_conhecimento: 'matematica',
  componente: 'matematica',
  unidade_tematica: 'Números',
  eixo: null,
};

async function withApi(
  handler: (url: URL, init: RequestInit) => Response | Promise<Response>,
  run: () => Promise<void>,
): Promise<void> {
  const previousKey = process.env['BNCC_API_KEY'];
  const previousFetch = globalThis.fetch;
  process.env['BNCC_API_KEY'] = 'test-key';
  globalThis.fetch = async (input, init = {}) => handler(new URL(String(input)), init);
  try {
    await run();
  } finally {
    globalThis.fetch = previousFetch;
    if (previousKey === undefined) delete process.env['BNCC_API_KEY'];
    else process.env['BNCC_API_KEY'] = previousKey;
  }
}

test('consulta habilidade por código com autenticação do backend', async () => {
  await withApi(async (url, init) => {
    assert.equal(url.href, 'https://bncc.api.br/api/v1/habilidades/EF05MA07');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer test-key');
    return Response.json(skill);
  }, async () => {
    assert.deepEqual(await buscarHabilidadeBncc(' ef05ma07 '), {
      codigo: 'EF05MA07',
      descricao: skill.descricao,
      etapa: 'ensino_fundamental',
      anos: ['5'],
      areaConhecimento: 'Matemática',
      componenteCurricular: 'Matemática',
      unidadeTematica: 'Números',
      eixo: null,
    });
  });
});

test('encaminha filtros e paginação à listagem determinística', async () => {
  await withApi(async (url) => {
    assert.equal(url.pathname, '/api/v1/habilidades');
    assert.equal(url.searchParams.get('etapa'), 'ensino_fundamental');
    assert.equal(url.searchParams.get('componente'), 'matematica');
    assert.equal(url.searchParams.get('area_conhecimento'), 'matematica');
    assert.equal(url.searchParams.get('ano'), '5');
    assert.equal(url.searchParams.get('page'), '2');
    assert.equal(url.searchParams.get('size'), '10');
    return Response.json({ items: [skill], total: 1, page: 2, size: 10, pages: 1 });
  }, async () => {
    const result = await listarHabilidadesBncc({
      componenteCurricular: 'Matemática',
      areaConhecimento: 'Matemática',
      anoEscolar: '5',
      page: 2,
      pageSize: 10,
    });
    assert.equal(result.habilidades[0]?.codigo, 'EF05MA07');
    assert.deepEqual(result.pagination, { page: 2, pageSize: 10, total: 1, totalPages: 1 });
  });
});

test('busca texto com IA, mas confirma habilidades pelo endpoint determinístico', async () => {
  const requests: string[] = [];
  await withApi(async (url, init) => {
    requests.push(url.pathname);
    if (url.pathname.endsWith('/busca-semantica')) {
      assert.equal(init.method, 'POST');
      return Response.json({
        resposta: 'Sugestão gerada por IA.',
        oficial: false,
        fontes: [{ codigo: 'EF05MA07', tipo: 'habilidade', relevancia: 0.9 }],
      });
    }
    return Response.json(skill);
  }, async () => {
    const result = await listarHabilidadesBncc({ q: 'adição no quinto ano', page: 1, pageSize: 20 });
    assert.deepEqual(requests, [
      '/api/v1/busca-semantica',
      '/api/v1/habilidades/EF05MA07',
    ]);
    assert.equal(result.habilidades[0]?.descricao, skill.descricao);
    assert.match(result.aviso ?? '', /não-oficial/);
  });
});

test('retorna não encontrado para códigos ausentes e informa limite de API', async () => {
  await withApi(async () => new Response(null, { status: 404 }), async () => {
    assert.equal(await buscarHabilidadeBncc('EF05MA07'), null);
  });
  await withApi(async () => new Response(null, { status: 429 }), async () => {
    await assert.rejects(
      buscarHabilidadeBncc('EF05MA07'),
      (error: unknown) => error instanceof BnccApiError && error.statusCode === 503,
    );
  });
});

test('exige a chave da BNCC API e mantém sugestões não validadas separadas', async () => {
  const previousKey = process.env['BNCC_API_KEY'];
  delete process.env['BNCC_API_KEY'];
  try {
    await assert.rejects(
      buscarHabilidadeBncc('EF05MA07'),
      (error: unknown) => error instanceof BnccApiError && error.statusCode === 503,
    );
  } finally {
    if (previousKey !== undefined) process.env['BNCC_API_KEY'] = previousKey;
  }
  assert.equal(normalizeCodigoBncc('ef05ma07'), 'EF05MA07');
  assert.equal(normalizeCodigoBncc('EM13MAT101'), null);
  assert.deepEqual(aplicarHabilidadeBnccValidada({
    bncc: 'EF05MA07',
    habilidade_bncc: 'texto ainda não verificado',
  }), {
    bncc: null,
    habilidade_bncc: null,
    bncc_sugerida: 'EF05MA07',
    habilidade_bncc_sugerida: 'texto ainda não verificado',
  });
});
