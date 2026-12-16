const path = require('node:path');
const { Pool, types } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

// Banco PostgreSQL. Em produção (Render) a conexão vem de DATABASE_URL; localmente também é
// possível informar DB_HOST, DB_PORT, DB_USER, DB_PASSWORD e DB_NAME.
//
// O restante do backend foi escrito para a interface do mysql2 (`execute`/`query` devolvendo
// `[linhas]`, `insertId`, `affectedRows`, `getConnection`). Este módulo mantém essa interface
// sobre o driver `pg`: converte os marcadores `?` em `$1, $2...`, expande listas em `IN (?)`,
// devolve o id gerado nos INSERTs e traduz a violação de unicidade para `ER_DUP_ENTRY`.

// COUNT(*) e SUM de inteiros chegam como bigint; os valores do app cabem em Number.
types.setTypeParser(20, (valor) => Number.parseInt(valor, 10));
// NUMERIC (ex.: desconto percentual) como número, que é como o código já o trata.
types.setTypeParser(1700, (valor) => Number.parseFloat(valor));
// DATE como texto 'AAAA-MM-DD', sem conversão de fuso horário.
types.setTypeParser(1082, (valor) => valor);

const FUSO = process.env.DB_TIMEZONE || 'America/Sao_Paulo';
const ESQUEMA = process.env.DB_SCHEMA || '';
if (ESQUEMA && !/^[a-z_][a-z0-9_]*$/.test(ESQUEMA)) throw new Error('DB_SCHEMA inválido.');
if (!/^[A-Za-z_/+-]+$/.test(FUSO)) throw new Error('DB_TIMEZONE inválido.');

function configuracao() {
  const url = process.env.DATABASE_URL;
  const base = url
    ? { connectionString: url }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 5432),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'joanalia',
      };
  const host = url ? new URL(url).hostname : base.host;
  // O endereço interno do Render (sem domínio, ex.: dpg-xxxx-a) dispensa SSL; o externo exige.
  const local = host === 'localhost' || host === '127.0.0.1' || !host.includes('.');
  const ssl = process.env.DB_SSL ? process.env.DB_SSL === 'true' : !local;
  return {
    ...base,
    ssl: ssl ? { rejectUnauthorized: false } : false,
    max: Number(process.env.DB_POOL_MAX || 10),
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    keepAlive: true,
    // DB_SCHEMA isola um esquema (usado pelos testes de integração); o padrão é public.
    options: `-c timezone=${FUSO}${ESQUEMA ? ` -c search_path=${ESQUEMA},public` : ''}`,
  };
}

const pool = new Pool(configuracao());

// Uma conexão ociosa derrubada pelo servidor não pode encerrar o processo.
pool.on('error', (error) => {
  console.error('Conexão com o PostgreSQL encerrada:', error.code || error.name);
});

// Tabelas com chave `id` gerada: o INSERT nelas devolve o id, como o insertId do MySQL.
const TABELAS_COM_ID = new Set([
  'usuarios', 'categorias', 'cursos', 'modulos', 'aulas', 'aula_videos', 'documentos_legais',
  'aceites_termos', 'cupons', 'pedidos', 'transacoes', 'historico_acessos', 'banners_home',
]);

/** Converte `?` em `$n` (fora de textos entre aspas), expandindo listas como o mysql2. */
function preparar(sql, parametros = []) {
  const valores = [];
  let saida = '';
  let indice = 0;
  let aspas = null;
  for (let i = 0; i < sql.length; i += 1) {
    const caractere = sql[i];
    if (aspas) {
      saida += caractere;
      if (caractere === aspas) aspas = null;
      continue;
    }
    if (caractere === "'" || caractere === '"') {
      aspas = caractere;
      saida += caractere;
      continue;
    }
    if (caractere !== '?') {
      saida += caractere;
      continue;
    }
    if (sql[i + 1] === '?') throw new Error('Marcadores de identificador (??) não são suportados.');
    if (indice >= parametros.length) throw new Error('Faltam parâmetros para a consulta.');
    const valor = parametros[indice];
    indice += 1;
    if (Array.isArray(valor)) {
      if (valor.length === 0) {
        saida += 'NULL';
        continue;
      }
      saida += valor.map((item) => {
        valores.push(normalizar(item));
        return `$${valores.length}`;
      }).join(', ');
    } else {
      valores.push(normalizar(valor));
      saida += `$${valores.length}`;
    }
  }

  const insercao = /^\s*INSERT\s+INTO\s+([a-z_]+)/i.exec(saida);
  if (insercao && TABELAS_COM_ID.has(insercao[1].toLowerCase()) && !/\bRETURNING\b/i.test(saida)) {
    saida = `${saida.replace(/;\s*$/, '')} RETURNING id`;
  }
  return { text: saida, values: valores };
}

// Como no mysql2: booleanos viram 1/0 (as colunas de sim/não são SMALLINT) e undefined vira NULL.
function normalizar(valor) {
  if (valor === undefined) return null;
  if (typeof valor === 'boolean') return valor ? 1 : 0;
  return valor;
}

function adaptarResultado(resultado) {
  const ultimo = Array.isArray(resultado) ? resultado[resultado.length - 1] : resultado;
  if (['INSERT', 'UPDATE', 'DELETE'].includes(ultimo.command)) {
    return [{ insertId: ultimo.rows?.[0]?.id ?? 0, affectedRows: ultimo.rowCount ?? 0, rows: ultimo.rows ?? [] }, undefined];
  }
  return [ultimo.rows ?? [], ultimo.fields];
}

function adaptarErro(error) {
  // 23505 = unique_violation: o código existente trata a duplicidade como ER_DUP_ENTRY.
  if (error && error.code === '23505') {
    error.codigoPostgres = error.code;
    error.code = 'ER_DUP_ENTRY';
  }
  return error;
}

async function executar(cliente, sql, parametros) {
  try {
    const consulta = parametros === undefined && !sql.includes('?') ? sql : preparar(sql, parametros);
    return adaptarResultado(await cliente.query(consulta));
  } catch (error) {
    throw adaptarErro(error);
  }
}

const database = {
  execute: (sql, parametros) => executar(pool, sql, parametros),
  query: (sql, parametros) => executar(pool, sql, parametros),

  /** Conexão exclusiva, para transações. Libere sempre com `release()`. */
  async getConnection() {
    const cliente = await pool.connect();
    return {
      execute: (sql, parametros) => executar(cliente, sql, parametros),
      query: (sql, parametros) => executar(cliente, sql, parametros),
      beginTransaction: () => cliente.query('BEGIN'),
      commit: () => cliente.query('COMMIT'),
      rollback: () => cliente.query('ROLLBACK'),
      release: () => cliente.release(),
    };
  },

  end: () => pool.end(),
  pool,
  preparar,

  /**
   * Condição de busca por trecho de texto (o parâmetro é o padrão LIKE, com '!' como escape),
   * sem diferenciar maiúsculas nem acentos, como a colação utf8mb4_0900_ai_ci do MySQL.
   */
  contem: (coluna) => `public.unaccent(${coluna}) ILIKE public.unaccent(?) ESCAPE '!'`,
};

module.exports = database;
