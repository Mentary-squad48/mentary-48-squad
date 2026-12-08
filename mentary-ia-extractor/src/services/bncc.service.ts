export type HabilidadeBncc = {
  codigo: string;
  descricao: string;
  etapa: string;
  anos: string[];
  areaConhecimento: string;
  componenteCurricular: string | null;
  unidadeTematica: string | null;
  eixo: string | null;
};

export type ConsultaBncc = {
  codigo?: string;
  q?: string;
  componenteCurricular?: string;
  areaConhecimento?: string;
  anoEscolar?: string;
  page: number;
  pageSize: number;
};

export class BnccApiError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
    this.name = 'BnccApiError';
  }
}

export class BnccQueryError extends BnccApiError {
  constructor(message: string) {
    super(message, 400);
    this.name = 'BnccQueryError';
  }
}

const apiBaseUrl = 'https://bncc.api.br/api/v1';
const codigoBnccPattern = /^EF\d{2}[A-Z]{2,3}\d{2}$/;
const areas = new Map([
  ['linguagens', 'Linguagens'],
  ['matematica', 'Matemática'],
  ['ciencias_natureza', 'Ciências da Natureza'],
  ['ciencias_humanas', 'Ciências Humanas'],
  ['ensino_religioso', 'Ensino Religioso'],
  ['computacao', 'Computação'],
]);
const componentes = new Map([
  ['lingua_portuguesa', 'Língua Portuguesa'],
  ['arte', 'Arte'],
  ['educacao_fisica', 'Educação Física'],
  ['lingua_inglesa', 'Língua Inglesa'],
  ['matematica', 'Matemática'],
  ['ciencias', 'Ciências'],
  ['geografia', 'Geografia'],
  ['historia', 'História'],
  ['ensino_religioso', 'Ensino Religioso'],
  ['computacao', 'Computação'],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new BnccApiError(`A BNCC API retornou um campo "${field}" inválido.`, 502);
  }
  return value.trim();
}

function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, '_');
}

export function normalizeCodigoBncc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const codigo = value.trim().toUpperCase();
  return codigoBnccPattern.test(codigo) ? codigo : null;
}

async function requestBnccApi(path: string, init?: RequestInit): Promise<unknown> {
  const apiKey = process.env.BNCC_API_KEY?.trim();
  if (!apiKey) {
    throw new BnccApiError('Configure BNCC_API_KEY no ambiente do backend para consultar a BNCC API.', 503);
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${apiKey}`, ...init?.headers },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BnccApiError('Não foi possível conectar à BNCC API. Tente novamente mais tarde.', 502);
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new BnccApiError('A BNCC API rejeitou a chave configurada em BNCC_API_KEY.', 503);
    }
    if (response.status === 429) {
      throw new BnccApiError('A cota da BNCC API foi excedida. Aguarde antes de tentar novamente.', 503);
    }
    if (response.status === 404) {
      throw new BnccApiError('Habilidade BNCC não encontrada.', 404);
    }
    throw new BnccApiError(`A BNCC API respondeu com erro HTTP ${response.status}.`, 502);
  }

  try {
    return await response.json() as unknown;
  } catch {
    throw new BnccApiError('A BNCC API retornou uma resposta JSON inválida.', 502);
  }
}

function parseHabilidade(value: unknown): HabilidadeBncc {
  if (!isRecord(value)) {
    throw new BnccApiError('A BNCC API retornou uma habilidade em formato inválido.', 502);
  }
  const codigo = normalizeCodigoBncc(value['codigo']);
  if (!codigo) {
    throw new BnccApiError('A BNCC API retornou um código que não é do Ensino Fundamental.', 502);
  }
  const areaApi = text(value['area_conhecimento'], 'area_conhecimento');
  const areaConhecimento = areas.get(areaApi);
  if (!areaConhecimento) {
    throw new BnccApiError(`A BNCC API retornou uma área desconhecida: "${areaApi}".`, 502);
  }
  if (!Array.isArray(value['anos']) || value['anos'].some((year) => typeof year !== 'string')) {
    throw new BnccApiError(`A BNCC API retornou anos escolares inválidos para "${codigo}".`, 502);
  }
  const componenteApi = value['componente'];
  const componenteCurricular = componenteApi === null || componenteApi === undefined
    ? null
    : componentes.get(text(componenteApi, 'componente'));
  if (componenteApi !== null && componenteApi !== undefined && !componenteCurricular) {
    throw new BnccApiError(`A BNCC API retornou um componente desconhecido: "${String(componenteApi)}".`, 502);
  }
  const etapa = text(value['etapa'], 'etapa');
  if (etapa !== 'ensino_fundamental') {
    throw new BnccApiError(`A BNCC API retornou a etapa inesperada "${etapa}".`, 502);
  }
  const optionalText = (field: string): string | null => {
    const fieldValue = value[field];
    return fieldValue === null || fieldValue === undefined ? null : text(fieldValue, field);
  };
  return {
    codigo,
    descricao: text(value['descricao'], 'descricao'),
    etapa,
    anos: value['anos'] as string[],
    areaConhecimento,
    componenteCurricular: componenteCurricular ?? null,
    unidadeTematica: optionalText('unidade_tematica'),
    eixo: optionalText('eixo'),
  };
}

export async function buscarHabilidadeBncc(codigo: string): Promise<HabilidadeBncc | null> {
  const normalizedCode = normalizeCodigoBncc(codigo);
  if (!normalizedCode) {
    throw new BnccQueryError('Informe um código BNCC válido do Ensino Fundamental.');
  }
  try {
    return parseHabilidade(await requestBnccApi(`/habilidades/${encodeURIComponent(normalizedCode)}`));
  } catch (error) {
    if (error instanceof BnccApiError && error.statusCode === 404) return null;
    throw error;
  }
}

function filterValue(value: string, options: Map<string, string>, field: string): string {
  const normalized = normalizeText(value);
  const match = [...options.keys()].find((key) => normalizeText(key) === normalized);
  if (!match) {
    throw new BnccQueryError(`O filtro "${field}" não corresponde a uma opção suportada pela BNCC API.`);
  }
  return match;
}

function applyFilters(skills: HabilidadeBncc[], query: ConsultaBncc): HabilidadeBncc[] {
  const componente = query.componenteCurricular
    ? componentes.get(filterValue(query.componenteCurricular, componentes, 'componenteCurricular'))
    : undefined;
  const area = query.areaConhecimento
    ? areas.get(filterValue(query.areaConhecimento, areas, 'areaConhecimento'))
    : undefined;
  return skills.filter((skill) =>
    (!componente || skill.componenteCurricular === componente) &&
    (!area || skill.areaConhecimento === area) &&
    (!query.anoEscolar || skill.anos.includes(query.anoEscolar)));
}

function pagina(habilidades: HabilidadeBncc[], page: number, pageSize: number) {
  return {
    page,
    pageSize,
    total: habilidades.length,
    totalPages: Math.ceil(habilidades.length / pageSize),
  };
}

export async function listarHabilidadesBncc(query: ConsultaBncc) {
  if (query.codigo) {
    const codigo = normalizeCodigoBncc(query.codigo);
    if (!codigo) {
      throw new BnccQueryError('O filtro "codigo" deve ser um código BNCC completo do Ensino Fundamental.');
    }
    const habilidade = await buscarHabilidadeBncc(codigo);
    const habilidades = applyFilters(habilidade ? [habilidade] : [], query);
    return {
      habilidades,
      pagination: pagina(habilidades, query.page, query.pageSize),
      fonte: { nome: 'BNCC API (iniciativa independente)', url: 'https://bncc.api.br', oficial: false },
    };
  }

  if (query.q) {
    if (query.q.length < 3 || query.q.length > 500) {
      throw new BnccQueryError('O parâmetro "q" deve ter entre 3 e 500 caracteres.');
    }
    const result = await requestBnccApi('/busca-semantica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query.q, max_resultados: 5, incluir_contexto: false }),
    });
    if (!isRecord(result) || !Array.isArray(result['fontes'])) {
      throw new BnccApiError('A BNCC API retornou uma resposta de busca semântica inválida.', 502);
    }
    const codes = [...new Set(result['fontes']
      .filter(isRecord)
      .map((source) => normalizeCodigoBncc(source['codigo']))
      .filter((codigo): codigo is string => codigo !== null))];
    const resolved: HabilidadeBncc[] = [];
    for (const codigo of codes) {
      const habilidade = await buscarHabilidadeBncc(codigo);
      if (habilidade) resolved.push(habilidade);
    }
    const filtered = applyFilters(resolved, query);
    const habilidades = filtered.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
    return {
      habilidades,
      pagination: pagina(filtered, query.page, query.pageSize),
      fonte: { nome: 'BNCC API (iniciativa independente)', url: 'https://bncc.api.br', oficial: false },
      aviso: 'A busca por texto é semântica e gerada por IA (não-oficial); as habilidades exibidas foram confirmadas pela consulta determinística da BNCC API.',
    };
  }

  const params = new URLSearchParams({
    etapa: 'ensino_fundamental',
    page: String(query.page),
    size: String(query.pageSize),
  });
  if (query.anoEscolar) params.set('ano', query.anoEscolar);
  if (query.areaConhecimento) {
    params.set('area_conhecimento', filterValue(query.areaConhecimento, areas, 'areaConhecimento'));
  }
  if (query.componenteCurricular) {
    params.set('componente', filterValue(query.componenteCurricular, componentes, 'componenteCurricular'));
  }

  const result = await requestBnccApi(`/habilidades?${params.toString()}`);
  if (!isRecord(result) || !Array.isArray(result['items']) ||
    typeof result['total'] !== 'number' || typeof result['page'] !== 'number' ||
    typeof result['size'] !== 'number' || typeof result['pages'] !== 'number') {
    throw new BnccApiError('A BNCC API retornou uma lista de habilidades em formato inválido.', 502);
  }
  return {
    habilidades: result['items'].map(parseHabilidade),
    pagination: {
      page: result['page'],
      pageSize: result['size'],
      total: result['total'],
      totalPages: result['pages'],
    },
    fonte: { nome: 'BNCC API (iniciativa independente)', url: 'https://bncc.api.br', oficial: false },
  };
}

export function aplicarHabilidadeBnccValidada(
  metadata: Record<string, unknown>,
  habilidade?: Pick<HabilidadeBncc, 'codigo' | 'descricao'>,
): Record<string, unknown> {
  const normalized = { ...metadata };
  const rawCode = typeof metadata['bncc'] === 'string' ? metadata['bncc'].trim() : '';
  const rawDescription = typeof metadata['habilidade_bncc'] === 'string'
    ? metadata['habilidade_bncc'].trim()
    : '';
  if (habilidade) {
    normalized['bncc'] = habilidade.codigo;
    normalized['habilidade_bncc'] = habilidade.descricao;
    delete normalized['bncc_sugerida'];
    delete normalized['habilidade_bncc_sugerida'];
  } else {
    normalized['bncc'] = null;
    normalized['habilidade_bncc'] = null;
    if (rawCode) normalized['bncc_sugerida'] = normalizeCodigoBncc(rawCode) ?? rawCode;
    if (rawDescription) normalized['habilidade_bncc_sugerida'] = rawDescription;
  }
  return normalized;
}
