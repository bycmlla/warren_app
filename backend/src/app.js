const express = require('express');
const cors = require('cors');
const usuarioRoutes = require('./routes/usuarioRoutes');
const adminRoutes = require('./routes/adminRoutes');
const catalogoRoutes = require('./routes/catalogoRoutes');
const { servirImagem } = require('./config/storage');
const database = require('./config/database');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Backend funcionando!' });
});

// Verificação de saúde (API + banco), usada para acordar o serviço e nos testes de produção.
app.get('/api/saude', async (req, res) => {
  try {
    await database.execute('SELECT 1');
    res.json({ api: 'ok', banco: 'ok' });
  } catch (error) {
    console.error('Banco indisponível na verificação de saúde:', error.code || error.name);
    res.status(503).json({ api: 'ok', banco: 'indisponivel', message: 'Banco de dados indisponível.' });
  }
});

app.use('/api/usuarios', usuarioRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', catalogoRoutes);

// Capas e banners são públicos; vídeos e áudios só saem por /api/aulas/:id/midia.
// As imagens ficam no banco (o disco do Render não é permanente) com cache em disco.
app.get('/arquivos/imagens/:nome', servirImagem);

app.use((error, req, res, next) => {
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'O corpo da requisição deve conter um JSON válido.' });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'O corpo da requisição excede o tamanho permitido.' });
  }

  console.error('Erro na requisição:', error.code || error.name);
  return res.status(500).json({ message: 'Erro interno do servidor.' });
});

module.exports = app;
