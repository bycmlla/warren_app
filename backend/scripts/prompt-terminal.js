// Perguntas no terminal, com entrada oculta para senhas.
const readline = require('node:readline');

function criarPrompt() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const linhas = [];
  let aguardando = null;
  let encerrado = false;
  let oculto = false;

  // Enquanto uma senha é digitada, nada do que o readline ecoaria chega ao terminal.
  const escrever = rl._writeToOutput.bind(rl);
  rl._writeToOutput = (texto) => {
    if (!oculto) escrever(texto);
  };

  rl.on('line', (linha) => {
    if (!aguardando) return linhas.push(linha);
    const { resolve } = aguardando;
    aguardando = null;
    return resolve(linha);
  });
  rl.on('close', () => {
    encerrado = true;
    aguardando?.reject(new Error('A entrada foi encerrada antes de concluir. Nenhuma alteração foi feita.'));
  });

  async function perguntar(pergunta, { oculto: ocultar = false } = {}) {
    rl.setPrompt(pergunta);
    rl.prompt();
    oculto = ocultar;
    try {
      if (linhas.length > 0) return linhas.shift();
      if (encerrado) throw new Error('A entrada foi encerrada antes de concluir. Nenhuma alteração foi feita.');
      return await new Promise((resolve, reject) => {
        aguardando = { resolve, reject };
      });
    } finally {
      oculto = false;
      if (ocultar) process.stdout.write('\n');
    }
  }

  return { perguntar, fechar: () => rl.close() };
}

module.exports = { criarPrompt };
