// Redefine a senha de uma conta administrativa existente.
//
// Uso: npm run redefinir-senha-admin
//
// Pede o e-mail e a nova senha no terminal. A senha nunca é exibida nem registrada.
// Só altera contas do tipo admin; contas comuns não são afetadas.
const bcrypt = require('bcrypt');
const database = require('../src/config/database');
const { CUSTO_BCRYPT } = require('../src/config/auth');
const { criarPrompt } = require('./prompt-terminal');

const SENHA_MINIMA = 12;

async function lerDados() {
  if (!process.stdin.isTTY) {
    throw new Error('Execute este comando em um terminal interativo.');
  }

  const { perguntar, fechar } = criarPrompt();
  try {
    const email = (await perguntar('E-mail da conta administrativa: ')).trim();
    const senha = await perguntar(`Nova senha (mínimo de ${SENHA_MINIMA} caracteres): `, { oculto: true });
    const confirmacao = await perguntar('Confirme a nova senha: ', { oculto: true });
    if (senha !== confirmacao) throw new Error('As senhas não conferem. Nenhuma alteração foi feita.');
    return { email, senha };
  } finally {
    fechar();
  }
}

function validarSenha(senha) {
  if ([...senha].length < SENHA_MINIMA) {
    throw new Error(`A senha deve ter pelo menos ${SENHA_MINIMA} caracteres. Nenhuma alteração foi feita.`);
  }
  if (Buffer.byteLength(senha, 'utf8') > 72) {
    throw new Error('A senha é longa demais. Use uma senha mais curta. Nenhuma alteração foi feita.');
  }
}

async function redefinirSenha() {
  const { email, senha } = await lerDados();
  validarSenha(senha);

  const [contas] = await database.execute('SELECT id, tipo FROM usuarios WHERE LOWER(email) = LOWER(?) LIMIT 1', [email]);
  if (!contas[0]) {
    console.error(`Nenhuma conta encontrada com o e-mail ${email}. Nenhuma alteração foi feita.`);
    return 1;
  }
  if (contas[0].tipo !== 'admin') {
    console.error(`A conta ${email} não é administrativa. Nenhuma alteração foi feita.`);
    return 1;
  }

  const senhaHash = await bcrypt.hash(senha, CUSTO_BCRYPT);
  await database.execute("UPDATE usuarios SET senha = ? WHERE id = ? AND tipo = 'admin'", [senhaHash, contas[0].id]);
  console.log(`Senha da conta administrativa ${email} redefinida.`);
  return 0;
}

redefinirSenha()
  .catch((error) => {
    console.error('Não foi possível redefinir a senha:', error.code || error.message);
    return 1;
  })
  .then(async (codigo) => {
    await database.end();
    process.exitCode = codigo;
  });
