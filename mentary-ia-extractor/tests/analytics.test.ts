import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSimuladoAnalytics, faixaDe } from '../src/services/analytics.service.js';

const q1 = {
  id: 'q1',
  enunciado: 'Quanto é 1/2 em decimal?',
  componenteCurricular: 'Matemática',
  descritorSaeb: 'D21',
  gabaritoCorreto: 'B',
  alternativas: ['0,2', '0,5', '1,2', '2'],
  metadata: { bncc: 'EF06MA01', habilidade_bncc: 'Comparar números racionais.' },
};
const q2 = {
  id: 'q2',
  enunciado: 'Qual organela produz energia?',
  componenteCurricular: 'Ciências',
  descritorSaeb: null,
  gabaritoCorreto: 'A',
  alternativas: ['Mitocôndria', 'Núcleo', 'Ribossomo', 'Vacúolo'],
  metadata: {},
};

const answer = (questaoId: string, aluno: string, alternativa: string, ehCorreta: boolean) =>
  ({ questaoId, identificadorAluno: aluno, alternativaEscolhida: alternativa, ehCorreta });

test('classifica faixas de desempenho', () => {
  assert.equal(faixaDe(49.9), 'critica');
  assert.equal(faixaDe(50), 'atencao');
  assert.equal(faixaDe(70), 'adequada');
});

test('agrega acertos por habilidade, questão e aluno', () => {
  const result = buildSimuladoAnalytics([q1, q2], [
    answer('q1', 'aluno-1', 'B', true),
    answer('q1', 'aluno-2', 'A', false),
    answer('q1', 'aluno-3', 'a', false),
    answer('q2', 'aluno-1', 'A', true),
    answer('q2', 'aluno-2', 'A', true),
    answer('q2', 'aluno-3', 'C', false),
    answer('outra', 'aluno-1', 'A', true),
  ]);

  assert.equal(result.totalAlunos, 3);
  assert.equal(result.totalRespostas, 6);
  assert.deepEqual(result.habilidadesBncc, [{
    codigo: 'EF06MA01', descricao: 'Comparar números racionais.', disciplina: 'Matemática', questoes: 1, respostas: 3, acerto: 33.3,
  }]);
  assert.equal(result.descritoresSaeb[0]?.codigo, 'D21');

  const first = result.questoes[0]!;
  assert.equal(first.taxaAcerto, 33.3);
  assert.deepEqual(first.distribuicao.map((d) => d.total), [2, 1, 0, 0]);
  assert.equal(first.distribuicao[1]?.correta, true);

  const aluno3 = result.alunos.find((a) => a.identificador === 'aluno-3')!;
  assert.equal(aluno3.nota, 0);
  assert.equal(aluno3.faixa, 'critica');
  assert.deepEqual(aluno3.lacunas.sort(), ['D21', 'EF06MA01']);
  assert.equal(result.mediaGeral, 50);
});

test('simulado sem respostas devolve estrutura vazia', () => {
  const result = buildSimuladoAnalytics([q1], []);
  assert.equal(result.mediaGeral, null);
  assert.equal(result.alunos.length, 0);
  assert.equal(result.habilidadesBncc[0]?.acerto, null);
  assert.equal(result.questoes[0]?.taxaAcerto, null);
});
