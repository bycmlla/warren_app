// Copia os dados do MySQL local para o PostgreSQL (Render) e confere o resultado.
//
// Uso: npm run copiar-mysql
//
// Origem (MySQL): MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE; na ausência
// deles, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD e DB_NAME do .env antigo.
// Destino (PostgreSQL): DATABASE_URL.
//
// O esquema do destino é criado/completado antes (mesmo passo de `npm run migrar`). Pode ser
// executado mais de uma vez: linhas que já existem no destino (mesma chave) são mantidas. As
// imagens enviadas que estão em storage/imagens também são copiadas para a tabela arquivos_imagens.
// Nada é alterado no MySQL.
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const database = require('../src/config/database');
const { pasta, CONTENT_TYPES } = require('../src/config/storage');
const { migrar } = require('./migrar');

// Na ordem das chaves estrangeiras.
const TABELAS = [
  ['usuarios', ['id']],
  ['categorias', ['id']],
  ['cursos', ['id']],
  ['modulos', ['id']],
  ['aulas', ['id']],
  ['aula_videos', ['id']],
  ['progresso_aulas', ['usuario_id', 'aula_id']],
  ['progresso_videos', ['usuario_id', 'video_id']],
  ['documentos_legais', ['id']],
  ['aceites_termos', ['id']],
  ['cupons', ['id']],
  ['cupons_cursos', ['cupom_id', 'curso_id']],
  ['pedidos', ['id']],
  ['transacoes', ['id']],
  ['matriculas', ['usuario_id', 'curso_id']],
  ['historico_acessos', ['id']],
  ['configuracoes', ['chave']],
  ['banners_home', ['id']],
];

// Colunas que não existem no PostgreSQL (a coluna gerada virou um índice parcial).
const IGNORADAS = new Set(['pedidos.aberto_chave']);
const NOME_DE_IMAGEM = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

async function colunasNoPostgres(tabela) {
  const [linhas] = await database.execute(
    `SELECT column_name AS nome, data_type AS tipo FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = ?`,
    [tabela],
  );
  return new Map(linhas.map((linha) => [linha.nome, linha.tipo]));
}

async function copiar() {
  if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL (External Database URL do Render) no .env.');
  const origem = await mysql.createConnection({
    host: process.env.MYSQL_HOST || process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || process.env.DB_PORT || 3306),
    user: process.env.MYSQL_USER || process.env.DB_USER || 'root',
    password: process.env.MYSQL_PASSWORD ?? process.env.DB_PASSWORD ?? '',
    database: process.env.MYSQL_DATABASE || process.env.DB_NAME || 'joanalia',
    dateStrings: ['DATE'],
  });

  try {
    await migrar();
    const relatorio = [];
    const conexao = await database.getConnection();
    try {
      await conexao.beginTransaction();
      for (const [tabela, chave] of TABELAS) {
        const [existe] = await origem.query('SHOW TABLES LIKE ?', [tabela]);
        if (existe.length === 0) {
          relatorio.push({ tabela, mysql: '(não existe)', postgres: null });
          continue;
        }
        const [linhas] = await origem.query(`SELECT * FROM \`${tabela}\``);
        const destino = await colunasNoPostgres(tabela);
        const colunas = Object.keys(linhas[0] ?? {}).filter(
          (coluna) => !IGNORADAS.has(`${tabela}.${coluna}`) && destino.has(coluna),
        );
        for (const linha of linhas) {
          const valores = colunas.map((coluna) => {
            const valor = linha[coluna];
            if (destino.get(coluna) === 'jsonb' && valor !== null && typeof valor !== 'string') return JSON.stringify(valor);
            return valor;
          });
          await conexao.execute(
            `INSERT INTO ${tabela} (${colunas.join(', ')})
             VALUES (${colunas.map(() => '?').join(', ')})
             ON CONFLICT (${chave.join(', ')}) DO NOTHING`,
            valores,
          );
        }
        // Próximo id gerado continua depois do maior id copiado.
        if (chave[0] === 'id') {
          await conexao.query(
            `SELECT setval(pg_get_serial_sequence('${tabela}', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${tabela}`,
          );
        }
        const [[{ total }]] = await conexao.execute(`SELECT COUNT(*) AS total FROM ${tabela}`);
        relatorio.push({ tabela, mysql: linhas.length, postgres: total });
      }

      // Imagens enviadas (gitignored, nunca chegaram ao Render): para o banco.
      const pastaDeImagens = pasta('imagens');
      const arquivos = fs.existsSync(pastaDeImagens) ? fs.readdirSync(pastaDeImagens).filter((nome) => NOME_DE_IMAGEM.test(nome)) : [];
      for (const nome of arquivos) {
        const dados = fs.readFileSync(path.join(pastaDeImagens, nome));
        await conexao.execute(
          `INSERT INTO arquivos_imagens (nome, tipo, tamanho, dados) VALUES (?, ?, ?, ?)
           ON CONFLICT (nome) DO NOTHING`,
          [nome, CONTENT_TYPES[nome.split('.').pop()], dados.length, dados],
        );
      }
      const [[{ total: imagens }]] = await conexao.execute('SELECT COUNT(*) AS total FROM arquivos_imagens');
      relatorio.push({ tabela: 'arquivos_imagens (storage/imagens)', mysql: arquivos.length, postgres: imagens });
      await conexao.commit();
    } catch (error) {
      await conexao.rollback();
      throw error;
    } finally {
      conexao.release();
    }

    console.table(relatorio);
    const faltando = relatorio.filter((item) => typeof item.mysql === 'number' && item.postgres < item.mysql);
    if (faltando.length > 0) throw new Error(`Linhas faltando no PostgreSQL: ${faltando.map((item) => item.tabela).join(', ')}`);

    // Imagens referenciadas pelo banco que não estão guardadas (capas, banners, fotos).
    const [referencias] = await database.execute(
      `SELECT imagem FROM (
         SELECT imagem_capa AS imagem FROM cursos UNION SELECT imagem_banner FROM cursos
         UNION SELECT imagem_capa FROM aulas UNION SELECT foto_perfil FROM usuarios UNION SELECT imagem FROM banners_home
       ) r WHERE imagem LIKE '/arquivos/imagens/%'
         AND NOT EXISTS (SELECT 1 FROM arquivos_imagens i WHERE '/arquivos/imagens/' || i.nome = r.imagem)`,
    );
    if (referencias.length > 0) {
      console.warn('Imagens referenciadas que não foram encontradas em storage/imagens:', referencias.map((r) => r.imagem));
    } else {
      console.log('Todas as imagens referenciadas pelo banco estão guardadas no PostgreSQL.');
    }
  } finally {
    await origem.end();
  }
}

copiar()
  .then(() => 0)
  .catch((error) => {
    console.error('Não foi possível copiar os dados:', error.code || error.message);
    return 1;
  })
  .then(async (codigo) => {
    await database.end();
    process.exitCode = codigo;
  });
