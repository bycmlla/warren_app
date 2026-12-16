// Executa os testes de integração num esquema PostgreSQL temporário e confirma que nenhum dado
// do esquema principal (public) foi alterado. Uso: npm run test:integracao:isolada
//
// O esquema temporário é criado vazio no mesmo banco de DATABASE_URL, recebe a estrutura de
// sql/schema-postgres.sql, os testes rodam nele (DB_SCHEMA) e ele é apagado ao final.
const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

// Todos os testes de integração, ou apenas os arquivos informados na linha de comando.
const ARQUIVOS = process.argv.slice(2).length > 0
  ? process.argv.slice(2)
  : ['integracao/comercial.js', 'integracao/restritos.js', 'integracao/aulas.js', 'integracao/foto.js', 'integracao/banner.js'];

async function main() {
  const esquema = `joanalia_it_${process.pid}_${randomBytes(6).toString('hex')}`;
  assert.match(esquema, /^joanalia_it_\d+_[a-f0-9]{12}$/);
  const armazenamento = fs.mkdtempSync(path.join(os.tmpdir(), 'joanalia-integracao-'));
  const database = require('../src/config/database');
  let criado = false;
  try {
    const [tabelas] = await database.execute(
      "SELECT table_name AS nome FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1",
    );
    const nomes = tabelas.map((linha) => linha.nome);
    const retrato = async () => {
      const resultado = {};
      for (const tabela of nomes) {
        const [linhas] = await database.execute(`SELECT * FROM public.${tabela}`);
        resultado[tabela] = {
          total: linhas.length,
          hash: createHash('sha256').update(JSON.stringify(linhas.map((linha) => JSON.stringify(linha)).sort())).digest('hex'),
        };
      }
      return resultado;
    };
    const antes = await retrato();

    await database.query(`CREATE SCHEMA ${esquema}`);
    criado = true;
    const preparo = spawnSync(process.execPath, ['scripts/migrar.js'], {
      cwd: path.resolve(__dirname, '..'), env: { ...process.env, DB_SCHEMA: esquema }, stdio: 'inherit',
    });
    assert.equal(preparo.status, 0, 'Não foi possível criar a estrutura no esquema temporário.');
    console.log(`Esquema temporário ${esquema} criado, sem copiar dados.`);

    const execucao = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...ARQUIVOS], {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env, DB_SCHEMA: esquema, STORAGE_DIR: armazenamento },
      stdio: 'inherit',
    });

    assert.deepEqual(await retrato(), antes, 'Os dados do esquema principal mudaram durante a validação.');
    console.log(`Preservação confirmada: conteúdo e contagem das ${nomes.length} tabelas do esquema public permanecem iguais.`);
    if (execucao.error) throw execucao.error;
    process.exitCode = execucao.status ?? 1;
  } finally {
    try {
      if (criado) await database.query(`DROP SCHEMA ${esquema} CASCADE`);
    } finally {
      await database.end();
      const resolvido = fs.realpathSync(armazenamento);
      assert.equal(path.dirname(resolvido), fs.realpathSync(os.tmpdir()));
      assert.ok(path.basename(resolvido).startsWith('joanalia-integracao-'));
      fs.rmSync(resolvido, { recursive: true, force: true });
    }
  }
}

main().catch((error) => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});
