// Agregações do painel de Inteligência Avaliativa a partir de resposta_simulado.

export type AnalyticsQuestion = {
  id: string;
  enunciado: string;
  componenteCurricular: string | null;
  descritorSaeb: string | null;
  gabaritoCorreto: string | null;
  alternativas: unknown;
  metadata: unknown;
};

export type AnalyticsAnswer = {
  questaoId: string;
  identificadorAluno: string;
  alternativaEscolhida: string;
  ehCorreta: boolean;
};

export type Faixa = 'critica' | 'atencao' | 'adequada';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function metaText(metadata: unknown, key: string): string | null {
  if (!isRecord(metadata)) return null;
  const value = metadata[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function letterOf(value: string): string | null {
  const match = value.trim().toUpperCase().match(/^([A-E])\b/);
  return match ? match[1]! : null;
}

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

export function faixaDe(nota: number): Faixa {
  if (nota < 50) return 'critica';
  if (nota < 70) return 'atencao';
  return 'adequada';
}

// Entropia normalizada das respostas (0 = todos marcaram a mesma; 100 = espalhados por igual).
function indiceDivergencia(counts: number[], total: number): number {
  if (total === 0 || counts.length < 2) return 0;
  const entropy = counts
    .filter((count) => count > 0)
    .reduce((sum, count) => sum - (count / total) * Math.log(count / total), 0);
  return Math.round((entropy / Math.log(counts.length)) * 100);
}

type Bucket = { codigo: string; descricao: string | null; disciplina: string | null; questoes: Set<string>; acertos: number; respostas: number };

function addToBucket(
  buckets: Map<string, Bucket>,
  codigo: string | null,
  descricao: string | null,
  question: AnalyticsQuestion,
  answer: AnalyticsAnswer | null,
) {
  if (!codigo) return;
  let bucket = buckets.get(codigo);
  if (!bucket) {
    bucket = { codigo, descricao, disciplina: question.componenteCurricular, questoes: new Set(), acertos: 0, respostas: 0 };
    buckets.set(codigo, bucket);
  }
  bucket.descricao ??= descricao;
  bucket.disciplina ??= question.componenteCurricular;
  bucket.questoes.add(question.id);
  if (answer) {
    bucket.respostas += 1;
    if (answer.ehCorreta) bucket.acertos += 1;
  }
}

const bucketList = (buckets: Map<string, Bucket>) =>
  [...buckets.values()].map((b) => ({
    codigo: b.codigo,
    descricao: b.descricao,
    disciplina: b.disciplina,
    questoes: b.questoes.size,
    respostas: b.respostas,
    acerto: b.respostas > 0 ? pct(b.acertos, b.respostas) : null,
  }));

export function buildSimuladoAnalytics(questions: AnalyticsQuestion[], answers: AnalyticsAnswer[]) {
  const byQuestion = new Map(questions.map((q) => [q.id, q]));
  const bncc = new Map<string, Bucket>();
  const saeb = new Map<string, Bucket>();
  const perQuestion = new Map<string, AnalyticsAnswer[]>();
  const perStudent = new Map<string, { acertos: number; total: number; codigos: Map<string, { acertos: number; total: number }> }>();

  for (const question of questions) {
    addToBucket(bncc, metaText(question.metadata, 'bncc'), metaText(question.metadata, 'habilidade_bncc'), question, null);
    addToBucket(saeb, question.descritorSaeb?.trim() || null, null, question, null);
    perQuestion.set(question.id, []);
  }

  for (const answer of answers) {
    const question = byQuestion.get(answer.questaoId);
    if (!question) continue;
    perQuestion.get(question.id)!.push(answer);

    const bnccCode = metaText(question.metadata, 'bncc');
    const saebCode = question.descritorSaeb?.trim() || null;
    addToBucket(bncc, bnccCode, null, question, answer);
    addToBucket(saeb, saebCode, null, question, answer);

    let student = perStudent.get(answer.identificadorAluno);
    if (!student) {
      student = { acertos: 0, total: 0, codigos: new Map() };
      perStudent.set(answer.identificadorAluno, student);
    }
    student.total += 1;
    if (answer.ehCorreta) student.acertos += 1;
    for (const code of [bnccCode, saebCode]) {
      if (!code) continue;
      const entry = student.codigos.get(code) ?? { acertos: 0, total: 0 };
      entry.total += 1;
      if (answer.ehCorreta) entry.acertos += 1;
      student.codigos.set(code, entry);
    }
  }

  const questoes = questions.map((question, index) => {
    const list = perQuestion.get(question.id) ?? [];
    const altCount = Array.isArray(question.alternativas) ? Math.min(Math.max(question.alternativas.length, 2), LETTERS.length) : 4;
    const letters = LETTERS.slice(0, altCount);
    const gabarito = question.gabaritoCorreto ? letterOf(question.gabaritoCorreto) : null;
    const counts = letters.map((letter) => list.filter((a) => letterOf(a.alternativaEscolhida) === letter).length);
    const acertos = list.filter((a) => a.ehCorreta).length;
    return {
      id: question.id,
      numero: index + 1,
      enunciado: question.enunciado,
      disciplina: question.componenteCurricular,
      bncc: metaText(question.metadata, 'bncc'),
      saeb: question.descritorSaeb?.trim() || null,
      gabarito,
      respostas: list.length,
      taxaAcerto: list.length > 0 ? pct(acertos, list.length) : null,
      indiceDivergencia: indiceDivergencia(counts, list.length),
      distribuicao: letters.map((letra, i) => ({
        letra,
        total: counts[i]!,
        pct: pct(counts[i]!, list.length),
        correta: letra === gabarito,
      })),
    };
  });

  const alunos = [...perStudent.entries()]
    .map(([identificador, s]) => {
      const nota = pct(s.acertos, s.total);
      return {
        identificador,
        acertos: s.acertos,
        total: s.total,
        nota,
        faixa: faixaDe(nota),
        lacunas: [...s.codigos.entries()]
          .filter(([, c]) => c.total > 0 && c.acertos / c.total < 0.5)
          .map(([code]) => code),
      };
    })
    .sort((a, b) => a.nota - b.nota);

  const mediaGeral = alunos.length > 0
    ? Math.round((alunos.reduce((sum, a) => sum + a.nota, 0) / alunos.length) * 10) / 10
    : null;

  return {
    totalQuestoes: questions.length,
    totalAlunos: alunos.length,
    totalRespostas: answers.filter((a) => byQuestion.has(a.questaoId)).length,
    mediaGeral,
    habilidadesBncc: bucketList(bncc),
    descritoresSaeb: bucketList(saeb),
    questoes,
    alunos,
  };
}
