// Dados de TESTE para o painel de Inteligência Avaliativa.
//
//   npm run db:seed-teste                 -> cria (ou recria) os dados de teste
//   npm run db:seed-teste -- --remover    -> apaga só os dados de teste
//   npm run db:seed-teste -- --usuario=<uuid>   (obrigatório se houver mais de um usuário)
//
// Tudo o que é criado leva o prefixo "[TESTE]": um documento fictício com questões homologadas,
// dois simulados publicados e as respostas de 32 alunos fictícios. Nada existente é alterado.
import 'dotenv/config';
import { prisma } from '../src/lib/prisma.js';

const PREFIXO = '[TESTE]';
const DOCUMENTO = `${PREFIXO} dados-painel-inteligencia.pdf`;
const TOTAL_ALUNOS = 32;

type QuestaoSeed = {
  disciplina: string;
  bncc: string;
  habilidade: string;
  saeb: string | null;
  enunciado: string;
  alternativas: string[];
  gabarito: number;
  dificuldade: number; // parâmetro b: maior = mais difícil
  distratores: number[]; // peso de cada alternativa entre os que erram (o gabarito é ignorado)
};

const QUESTOES: QuestaoSeed[] = [
  {
    disciplina: 'Língua Portuguesa', bncc: 'EF69LP03', saeb: 'D1',
    habilidade: 'Identificar, em notícias, o fato central, suas principais circunstâncias e eventuais decorrências.',
    enunciado: 'Segundo a notícia, qual nome foi escolhido para a mascote do campeonato?',
    alternativas: ['Amijubi', 'Fuleco', 'Zuzeco', 'Futebolito'], gabarito: 1, dificuldade: -1.2, distratores: [1, 0, 1, 1],
  },
  {
    disciplina: 'Língua Portuguesa', bncc: 'EF69LP03', saeb: 'D6',
    habilidade: 'Identificar, em notícias, o fato central, suas principais circunstâncias e eventuais decorrências.',
    enunciado: 'A informação principal do texto sobre a escolha da mascote está no trecho:',
    alternativas: ['"A eleição durou três meses."', '"O nome vencedor foi escolhido por 1,7 milhão de pessoas."', '"Zuzeco ficou em segundo lugar."', '"Amijubi terminou em terceiro."'],
    gabarito: 1, dificuldade: 0.4, distratores: [6, 0, 2, 1],
  },
  {
    disciplina: 'Língua Portuguesa', bncc: 'EF69LP05', saeb: 'D16',
    habilidade: 'Inferir e justificar, em textos multissemióticos, o efeito de humor, ironia e/ou crítica.',
    enunciado: 'Na tirinha, o humor é produzido principalmente:',
    alternativas: ['Pela cor dos personagens', 'Pela quebra de expectativa no último quadro', 'Pelo tamanho dos balões', 'Pelo título da tirinha'],
    gabarito: 1, dificuldade: 0.9, distratores: [2, 0, 1, 3],
  },
  {
    disciplina: 'Língua Portuguesa', bncc: 'EF69LP05', saeb: 'D16',
    habilidade: 'Inferir e justificar, em textos multissemióticos, o efeito de humor, ironia e/ou crítica.',
    enunciado: 'A expressão "que dia maravilhoso!", dita durante a tempestade, indica:',
    alternativas: ['Ironia', 'Elogio', 'Previsão do tempo', 'Dúvida'], gabarito: 0, dificuldade: 0.1, distratores: [0, 3, 1, 1],
  },
  {
    disciplina: 'Matemática', bncc: 'EF06MA01', saeb: 'D17',
    habilidade: 'Comparar, ordenar, ler e escrever números naturais e números racionais cuja representação decimal é finita.',
    enunciado: 'Ordene do menor para o maior: 1/2, 0,3 e 0,6.',
    alternativas: ['0,3; 1/2; 0,6', '1/2; 0,3; 0,6', '0,6; 1/2; 0,3', '0,3; 0,6; 1/2'], gabarito: 0, dificuldade: 1.1, distratores: [0, 7, 1, 2],
  },
  {
    disciplina: 'Matemática', bncc: 'EF06MA01', saeb: 'D17',
    habilidade: 'Comparar, ordenar, ler e escrever números naturais e números racionais cuja representação decimal é finita.',
    enunciado: 'Qual número é maior: 0,75 ou 0,8?',
    alternativas: ['0,75', '0,8', 'São iguais', 'Não é possível comparar'], gabarito: 1, dificuldade: 0.6, distratores: [8, 0, 1, 1],
  },
  {
    disciplina: 'Matemática', bncc: 'EF06MA07', saeb: 'D21',
    habilidade: 'Compreender, comparar e ordenar frações associadas às ideias de partes de inteiros e resultado de divisão.',
    enunciado: 'Qual fração é equivalente a 0,25?',
    alternativas: ['1/2', '2/5', '1/4', '25/10'], gabarito: 2, dificuldade: 1.4, distratores: [2, 2, 0, 5],
  },
  {
    disciplina: 'Matemática', bncc: 'EF06MA03', saeb: 'D19',
    habilidade: 'Resolver e elaborar problemas que envolvam cálculos com números naturais.',
    enunciado: 'Uma escola comprou 12 caixas com 24 lápis cada. Quantos lápis foram comprados?',
    alternativas: ['36', '248', '288', '298'], gabarito: 2, dificuldade: -0.8, distratores: [3, 1, 0, 1],
  },
  {
    disciplina: 'Matemática', bncc: 'EF06MA03', saeb: 'D19',
    habilidade: 'Resolver e elaborar problemas que envolvam cálculos com números naturais.',
    enunciado: 'Ana tinha 150 figurinhas e distribuiu igualmente entre 6 amigos. Quantas cada um recebeu?',
    alternativas: ['20', '25', '30', '144'], gabarito: 1, dificuldade: -0.3, distratores: [2, 0, 2, 1],
  },
  {
    disciplina: 'Ciências', bncc: 'EF06CI05', saeb: null,
    habilidade: 'Explicar a organização básica das células e seu papel como unidade estrutural e funcional dos seres vivos.',
    enunciado: 'Qual estrutura controla a entrada e a saída de substâncias na célula?',
    alternativas: ['Núcleo', 'Membrana plasmática', 'Mitocôndria', 'Ribossomo'], gabarito: 1, dificuldade: -0.5, distratores: [4, 0, 1, 1],
  },
  {
    disciplina: 'Ciências', bncc: 'EF06CI05', saeb: null,
    habilidade: 'Explicar a organização básica das células e seu papel como unidade estrutural e funcional dos seres vivos.',
    enunciado: 'Qual estrutura é característica das células vegetais e ausente nas células animais?',
    alternativas: ['Núcleo', 'Parede celular', 'Ribossomos', 'Membrana plasmática'], gabarito: 1, dificuldade: 0.8, distratores: [1, 0, 1, 6],
  },
  {
    disciplina: 'Ciências', bncc: 'EF06CI06', saeb: null,
    habilidade: 'Concluir, com base na análise de ilustrações e/ou modelos, que os organismos são um complexo arranjo de sistemas.',
    enunciado: 'A sequência correta de organização dos seres vivos é:',
    alternativas: ['Célula → tecido → órgão → sistema', 'Órgão → célula → tecido → sistema', 'Tecido → célula → sistema → órgão', 'Sistema → órgão → célula → tecido'],
    gabarito: 0, dificuldade: 0.2, distratores: [0, 2, 2, 1],
  },
];

const LETRAS = ['A', 'B', 'C', 'D'];

// Gerador pseudoaleatório com semente fixa: os mesmos dados a cada execução.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rand: () => number) {
  return Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
}

function sortear(pesos: number[], rand: () => number) {
  const total = pesos.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < pesos.length; i++) {
    r -= pesos[i]!;
    if (r < 0) return i;
  }
  return pesos.length - 1;
}

async function resolverUsuario(): Promise<string> {
  const arg = process.argv.find((a) => a.startsWith('--usuario='))?.split('=')[1];
  if (arg) return arg;
  const usuarios = await prisma.usuario.findMany({ select: { id: true } });
  if (usuarios.length === 1) return usuarios[0]!.id;
  if (usuarios.length === 0) throw new Error('Nenhum usuário no banco. Faça login no frontend uma vez antes de rodar o seed.');
  throw new Error(`Há ${usuarios.length} usuários. Informe qual com --usuario=<uuid>.`);
}

async function remover(usuarioId: string) {
  const simulados = await prisma.simulado.deleteMany({ where: { usuarioId, titulo: { startsWith: PREFIXO } } });
  const documentos = await prisma.documento.findMany({ where: { usuarioId, nomeArquivo: DOCUMENTO }, select: { id: true } });
  const ids = documentos.map((d) => d.id);
  const questoes = await prisma.questao.deleteMany({ where: { documentoId: { in: ids } } });
  await prisma.documento.deleteMany({ where: { id: { in: ids } } });
  console.log(`Removidos: ${simulados.count} simulado(s), ${questoes.count} questão(ões), ${ids.length} documento(s) de teste.`);
}

async function criar(usuarioId: string) {
  const documento = await prisma.documento.create({
    data: { usuarioId, nomeArquivo: DOCUMENTO, statusProcessamento: 'PROCESSADO' },
  });

  const questoes = [];
  for (const q of QUESTOES) {
    questoes.push(await prisma.questao.create({
      data: {
        documentoId: documento.id,
        enunciado: q.enunciado,
        alternativas: q.alternativas,
        componenteCurricular: q.disciplina,
        gabaritoCorreto: LETRAS[q.gabarito]!,
        descritorSaeb: q.saeb,
        status: 'HOMOLOGADA',
        ehHomologada: true,
        validadorId: usuarioId,
        dataValidacao: new Date(),
        metadata: { bncc: q.bncc, habilidade_bncc: q.habilidade, ano_escolar: '6º Ano', dificuldade: q.dificuldade > 0.7 ? 'Difícil' : q.dificuldade < -0.6 ? 'Fácil' : 'Médio', origem: 'seed de teste' },
      },
    }));
  }

  const rand = rng(20261209);
  const alunos = Array.from({ length: TOTAL_ALUNOS }, (_, i) => ({
    id: `${PREFIXO} Aluno ${String(i + 1).padStart(2, '0')}`,
    habilidade: normal(rand) * 1.1 - 0.2,
  }));

  const rodadas = [
    { titulo: `${PREFIXO} Simulado Diagnóstico · 1º bimestre`, ganho: 0, publicadoEm: new Date('2026-04-15T12:00:00Z') },
    { titulo: `${PREFIXO} Simulado Diagnóstico · 2º bimestre`, ganho: 0.35, publicadoEm: new Date('2026-07-01T12:00:00Z') },
  ];

  for (const rodada of rodadas) {
    const simulado = await prisma.simulado.create({
      data: {
        usuarioId,
        titulo: rodada.titulo,
        disciplina: 'Multidisciplinar',
        status: 'PUBLICADO',
        dataValidacao: rodada.publicadoEm,
        dataPublicacao: rodada.publicadoEm,
        itens: { create: questoes.map((q, i) => ({ questaoId: q.id, ordem: i + 1 })) },
      },
    });

    const respostas = [];
    for (const aluno of alunos) {
      for (const [i, q] of QUESTOES.entries()) {
        if (rand() < 0.03) continue; // alguns deixam questões em branco
        const theta = aluno.habilidade + rodada.ganho;
        const pAcerto = 1 / (1 + Math.exp(-1.5 * (theta - q.dificuldade)));
        const acertou = rand() < pAcerto;
        const escolha = acertou ? q.gabarito : sortear(q.distratores.map((p, j) => (j === q.gabarito ? 0 : p)), rand);
        respostas.push({
          simuladoId: simulado.id,
          questaoId: questoes[i]!.id,
          identificadorAluno: aluno.id,
          alternativaEscolhida: LETRAS[escolha]!,
          ehCorreta: escolha === q.gabarito,
        });
      }
    }
    await prisma.respostaSimulado.createMany({ data: respostas });
    console.log(`Criado "${rodada.titulo}" com ${questoes.length} questões e ${respostas.length} respostas.`);
  }
}

const usuarioId = await resolverUsuario();
await remover(usuarioId); // sempre limpa antes: rodar de novo não duplica
if (!process.argv.includes('--remover')) await criar(usuarioId);
await prisma.$disconnect();
