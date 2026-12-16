const http = require('node:http');
const app = require('./app');
const database = require('./config/database');
const { garantirPastas } = require('./config/storage');
const port = process.env.PORT || 3000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET ausente ou curto no .env: o login não emitirá sessões até ser configurado.');
}

database.execute('SELECT 1')
  .then(() => {
    console.log('Conexão com PostgreSQL estabelecida.');
  })
  .catch((error) => {
    console.error('Erro ao conectar ao PostgreSQL:', error.code || error.name);
  });

garantirPastas();

// Por padrão o Node encerra (408) qualquer requisição que leve mais de 5 minutos para chegar
// inteira, o que interrompe o envio de vídeos grandes em conexões lentas. O prazo passa a ser de
// 2 horas (ajustável por UPLOAD_TIMEOUT_MIN). Ele precisa ser informado na criação do servidor:
// alterá-lo depois não tem efeito. O prazo dos cabeçalhos, que protege contra conexões abertas
// sem enviar nada, continua o padrão.
const minutos = Number(process.env.UPLOAD_TIMEOUT_MIN);
const requestTimeout = (Number.isFinite(minutos) && minutos > 0 ? minutos : 120) * 60 * 1000;

const servidor = http.createServer({ requestTimeout }, app);
// Atrás do proxy do Render, conexões reaproveitadas não podem ser fechadas antes do proxy fechá-las
// (o padrão do Node, 5 s, causa respostas 502 esporádicas).
servidor.keepAliveTimeout = 65 * 1000;
servidor.headersTimeout = 66 * 1000;

servidor.listen(port, () => {
  console.log(`Backend rodando na porta ${port}`);
}).on('error', (error) => {
  console.error('Erro ao iniciar o backend:', error.message);
  process.exitCode = 1;
});
