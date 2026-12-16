// Cria ou completa a estrutura do banco PostgreSQL. Uso: npm run migrar
//
// É seguro executar mais de uma vez: o esquema usa IF NOT EXISTS e nenhuma tabela, coluna ou
// linha existente é removida. Depois do esquema, aplica as conversões de dados das versões
// anteriores (vídeos em aula_videos e banner único → carrossel), que só agem quando necessário.
const fs = require('node:fs');
const path = require('node:path');
const database = require('../src/config/database');
const { migrarVideosLegados } = require('../src/utils/videos');
const { migrarBannerUnico } = require('../src/utils/bannerHome');

const ESQUEMA = path.join(__dirname, '..', 'sql', 'schema-postgres.sql');

async function migrar() {
  await database.query(fs.readFileSync(ESQUEMA, 'utf8'));
  console.log('ok: esquema PostgreSQL (tabelas, índices e gatilhos)');

  const convertidas = await migrarVideosLegados();
  console.log(`ok: vídeos das aulas em aula_videos${convertidas > 0 ? ` (${convertidas} convertida(s))` : ''}`);

  const banner = await migrarBannerUnico();
  console.log(`ok: carrossel da Home${banner ? ' (banner único convertido)' : ''}`);
}

if (require.main === module) {
  migrar()
    .then(() => 0)
    .catch((error) => {
      console.error('Não foi possível concluir a migração:', error.code || error.message);
      return 1;
    })
    .then(async (codigo) => {
      await database.end();
      process.exitCode = codigo;
    });
}

module.exports = { migrar };
