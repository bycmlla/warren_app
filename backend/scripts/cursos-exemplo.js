// Cadastra cursos de exemplo, com categorias e capas, para testar o aplicativo.
//
// Uso: npm run cursos-exemplo
//
// Pode ser executado mais de uma vez: categorias (por nome) e cursos (por título) que já
// existem são mantidos como estão. As quantidades de aulas e durações são fictícias: nenhuma
// aula é criada, e os totais são recalculados quando a primeira aula for cadastrada.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const database = require('../src/config/database');
const { garantirPastas, pasta, guardarImagem } = require('../src/config/storage');

const CAPAS = path.join(__dirname, '..', '..', 'frontend', 'assets', 'Cursos');

const CATEGORIAS = [
  { nome: 'Autoconhecimento', icone: 'lotus' },
  { nome: 'Práticas diárias', icone: 'sun' },
  { nome: 'Desenvolvimento pessoal', icone: 'leaf' },
];

const CURSOS = [
  {
    titulo: 'De Volta a Si',
    subtitulo: 'Uma jornada de reconexão com a sua essência.',
    descricao:
      'Descubra seus valores, reflita sobre suas escolhas e desenvolva uma relação mais consciente consigo mesma.',
    categoria: 'Autoconhecimento',
    secao: 'para-voce',
    totalAulas: 8,
    duracaoMinutos: 150,
    destaque: 1,
    capa: 'Reflexões à luz da janela-1.png',
  },
  {
    titulo: 'Rituais de Presença',
    subtitulo: 'Pequenas práticas para transformar sua rotina.',
    descricao:
      'Explore exercícios de escrita reflexiva, contemplação e atenção ao momento presente para construir uma rotina mais intencional.',
    categoria: 'Práticas diárias',
    secao: 'praticas',
    totalAulas: 6,
    duracaoMinutos: 80,
    destaque: 0,
    capa: 'Chá e diário sob luz dourada-3.png',
  },
  {
    titulo: 'A Coragem de Recomeçar',
    subtitulo: 'Novas possibilidades para uma nova fase.',
    descricao:
      'Uma jornada de reflexão sobre mudanças, encerramento de ciclos e construção de novos caminhos pessoais.',
    categoria: 'Desenvolvimento pessoal',
    secao: 'modulos',
    totalAulas: 10,
    duracaoMinutos: 225,
    destaque: 1,
    capa: 'Silhueta ao amanhecer no litoral-4.png',
  },
  {
    titulo: 'Intenção em Movimento',
    subtitulo: 'Transforme suas intenções em ações.',
    descricao:
      'Aprenda a definir objetivos alinhados aos seus valores e construir hábitos consistentes, respeitando seu próprio ritmo.',
    categoria: 'Desenvolvimento pessoal',
    secao: 'metodo',
    totalAulas: 12,
    duracaoMinutos: 240,
    destaque: 0,
    capa: 'Trilha dourada rumo ao horizonte-2.png',
  },
];

// Copia a capa para o armazenamento público. O nome vem do conteúdo, então repetir não duplica.
async function guardarCapa(nome) {
  const conteudo = await fs.promises.readFile(path.join(CAPAS, nome));
  const arquivo = `${crypto.createHash('sha256').update(conteudo).digest('hex').slice(0, 32)}.png`;
  await fs.promises.writeFile(path.join(pasta('imagens'), arquivo), conteudo);
  // O disco do servidor não é permanente: a imagem fica guardada também no banco.
  await guardarImagem(arquivo);
  return `/arquivos/imagens/${arquivo}`;
}

async function idDaCategoria(conexao, { nome, icone }) {
  const [existentes] = await conexao.execute('SELECT id FROM categorias WHERE LOWER(nome) = LOWER(?) LIMIT 1', [nome]);
  if (existentes[0]) return existentes[0].id;
  const [resultado] = await conexao.execute(
    `INSERT INTO categorias (nome, icone, mostrar_home, ordem)
     VALUES (?, ?, 1, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM categorias))`,
    [nome, icone],
  );
  console.log(`Categoria criada: ${nome} (id ${resultado.insertId}).`);
  return resultado.insertId;
}

async function cadastrar() {
  garantirPastas();
  const conexao = await database.getConnection();
  try {
    await conexao.beginTransaction();
    const categorias = new Map();
    for (const categoria of CATEGORIAS) categorias.set(categoria.nome, await idDaCategoria(conexao, categoria));

    for (const curso of CURSOS) {
      const [existentes] = await conexao.execute('SELECT id FROM cursos WHERE titulo = ? LIMIT 1', [curso.titulo]);
      if (existentes[0]) {
        console.log(`Curso já existente, mantido: ${curso.titulo} (id ${existentes[0].id}).`);
        continue;
      }
      const imagem = await guardarCapa(curso.capa);
      // preco_centavos fica NULL: a API recusa preço 0, o que impediria editar o curso no painel.
      const [resultado] = await conexao.execute(
        `INSERT INTO cursos (titulo, subtitulo, descricao, imagem_capa, imagem_banner, categoria_id, secao,
           destaque, gratuito, tipo_acesso, preco_centavos, progressao_sequencial, status, total_aulas, duracao_minutos)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'gratuito', NULL, 1, 'publicado', ?, ?)`,
        [
          curso.titulo,
          curso.subtitulo,
          curso.descricao,
          imagem,
          imagem,
          categorias.get(curso.categoria),
          curso.secao,
          curso.destaque,
          curso.totalAulas,
          curso.duracaoMinutos,
        ],
      );
      console.log(`Curso criado: ${curso.titulo} (id ${resultado.insertId}).`);
    }
    await conexao.commit();
  } catch (error) {
    await conexao.rollback();
    throw error;
  } finally {
    conexao.release();
  }
}

cadastrar()
  .catch((error) => {
    console.error('Não foi possível cadastrar os cursos de exemplo:', error.code || error.message);
    process.exitCode = 1;
  })
  .finally(() => database.end());
