import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CurationValidationError,
  validateCurationPatch,
  validateForApproval,
} from '../src/services/curation.service.js';

test('aceita edição parcial válida dos metadados', () => {
  const patch = validateCurationPatch({
    enunciado: 'Enunciado corrigido',
    gabaritoCorreto: 'b',
    alternativas: ['Primeira', 'Segunda'],
    codigoBncc: 'ef09ma01',
    metadata: { dificuldade: 'MÉDIA' },
  });
  assert.equal(patch.enunciado, 'Enunciado corrigido');
  assert.equal(patch.gabaritoCorreto, 'B');
  assert.equal(patch.codigoBncc, 'EF09MA01');
  assert.deepEqual(patch.metadata, { dificuldade: 'MÉDIA' });
});

test('rejeita campos não editáveis', () => {
  assert.throws(
    () => validateCurationPatch({ ehHomologada: true }),
    CurationValidationError,
  );
});

test('exige validar a habilidade pela BNCC API, sem editar o código em metadados livres', () => {
  assert.throws(
    () => validateCurationPatch({ metadata: { bncc: 'EF09MA01' } }),
    CurationValidationError,
  );
  assert.throws(
    () => validateCurationPatch({ codigoBncc: 'EM13MAT101' }),
    CurationValidationError,
  );
  assert.equal(validateCurationPatch({ codigoBncc: null }).codigoBncc, null);
});

test('exige alternativas e gabarito correspondente para homologar', () => {
  assert.throws(
    () => validateForApproval({
      enunciado: 'Enunciado',
      alternativas: ['A'],
      gabaritoCorreto: 'B',
    }),
    CurationValidationError,
  );

  assert.doesNotThrow(() => validateForApproval({
    enunciado: 'Enunciado',
    alternativas: ['A', 'B'],
    gabaritoCorreto: 'B',
  }));
});
