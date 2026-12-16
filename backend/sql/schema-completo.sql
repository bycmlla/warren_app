-- ESQUEMA COMPLETO DO APP JOANALIA - MySQL 8.0
-- Conferido com o código do projeto em 14/12/2026.
-- Para criar um BANCO NOVO. Não é uma migração de tabelas preexistentes.
-- Se já houver tabelas em joanalia, revise-as antes de executar este arquivo.
-- Não remove tabelas nem dados e não cria contas ou senhas de acesso ao MySQL.
-- Origem: backend/scripts/migrar.js, schemaAulas.js e consultas dos controllers.
-- Os IDs relacionados usam INT (com sinal), como as chaves estrangeiras das migrações.
-- Tipos e tamanhos das tabelas-base foram definidos para os campos aceitos pela API.
-- PK = PRIMARY KEY; UNIQUE = valor único; NULL = opcional; DEFAULT = valor padrão.
-- ENUM limita os valores possíveis. TINYINT(1) representa 0/não e 1/sim no app.
-- Nenhuma view, trigger, procedure ou evento agendado é exigido pelo código atual.
--
-- Como usar: abra este arquivo no Workbench (File > Open SQL Script),
-- conecte-se ao servidor MySQL e execute o arquivo inteiro. Depois atualize SCHEMAS.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS joanalia
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE joanalia;

-- 01. usuarios: Contas de alunos e administradoras. senha armazena hash bcrypt, nunca texto puro.
CREATE TABLE usuarios (
  id INT NOT NULL AUTO_INCREMENT,
  nome VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL,
  senha VARCHAR(255) NOT NULL,
  telefone VARCHAR(30) NULL,
  foto_perfil VARCHAR(500) NULL,
  tipo ENUM('aluno', 'admin') NULL DEFAULT 'aluno',
  status ENUM('ativo', 'inativo', 'bloqueado') NULL DEFAULT 'ativo',
  PRIMARY KEY (id),
  UNIQUE KEY usuarios_email_unique (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 02. categorias: Categorias de cursos e sua ordem de apresentação.
CREATE TABLE categorias (
  id INT NOT NULL AUTO_INCREMENT,
  nome VARCHAR(100) NOT NULL,
  descricao VARCHAR(500) NULL,
  icone VARCHAR(40) NULL,
  mostrar_home TINYINT(1) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY categorias_nome_unique (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 03. cursos: Conteúdo, publicação, acesso e condições comerciais. Valores monetários em centavos.
CREATE TABLE cursos (
  id INT NOT NULL AUTO_INCREMENT,
  titulo VARCHAR(200) NOT NULL,
  subtitulo VARCHAR(255) NULL,
  descricao TEXT NULL,
  instrutora VARCHAR(150) NULL,
  imagem_capa VARCHAR(500) NULL,
  imagem_banner VARCHAR(500) NULL,
  categoria VARCHAR(100) NULL,
  categoria_id INT NULL,
  secao ENUM('para-voce', 'metodo', 'praticas', 'modulos') NULL,
  destaque TINYINT(1) NOT NULL DEFAULT 0,
  gratuito TINYINT(1) NOT NULL DEFAULT 0,
  tipo_acesso ENUM('gratuito', 'pago', 'restrito') NOT NULL DEFAULT 'restrito',
  preco_centavos INT UNSIGNED NULL,
  pix_habilitado TINYINT(1) NOT NULL DEFAULT 0,
  pix_desconto_percentual DECIMAL(5,2) NOT NULL DEFAULT 0,
  cartao_habilitado TINYINT(1) NOT NULL DEFAULT 0,
  cartao_max_parcelas TINYINT UNSIGNED NOT NULL DEFAULT 1,
  cartao_parcelas_sem_juros TINYINT UNSIGNED NOT NULL DEFAULT 1,
  prazo_acesso_meses SMALLINT UNSIGNED NULL,
  progressao_sequencial TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('rascunho', 'publicado', 'arquivado') NULL DEFAULT 'rascunho',
  total_aulas INT NOT NULL DEFAULT 0,
  duracao_minutos INT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT cursos_categoria_fk FOREIGN KEY (categoria_id) REFERENCES categorias (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 04. modulos: Módulos de cada curso.
CREATE TABLE modulos (
  id INT NOT NULL AUTO_INCREMENT,
  curso_id INT NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  descricao TEXT NULL,
  ordem INT NOT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY modulos_curso_ordem (curso_id, ordem),
  CONSTRAINT modulos_curso_fk FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 05. aulas: Aulas de vídeo, áudio ou Spotify. Arquivos físicos ficam no storage, fora do MySQL.
CREATE TABLE aulas (
  id INT NOT NULL AUTO_INCREMENT,
  modulo_id INT NOT NULL,
  titulo VARCHAR(200) NOT NULL,
  descricao TEXT NULL,
  imagem_capa VARCHAR(255) NULL,
  tipo ENUM('video', 'audio', 'spotify') NOT NULL,
  arquivo VARCHAR(255) NULL,
  link_externo VARCHAR(500) NULL,
  duracao_segundos INT NULL,
  demonstrativa TINYINT(1) NOT NULL DEFAULT 0,
  ordem INT NOT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY aulas_modulo_ordem (modulo_id, ordem),
  CONSTRAINT aulas_modulo_fk FOREIGN KEY (modulo_id) REFERENCES modulos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 06. aula_videos: Vídeos de cada aula, com título, duração em segundos e ordem.
CREATE TABLE aula_videos (
  id INT NOT NULL AUTO_INCREMENT,
  aula_id INT NOT NULL,
  titulo VARCHAR(200) NULL,
  arquivo VARCHAR(255) NOT NULL,
  duracao_segundos INT NULL,
  ordem INT NOT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY aula_videos_aula_ordem (aula_id, ordem),
  CONSTRAINT aula_videos_aula_fk FOREIGN KEY (aula_id) REFERENCES aulas (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 07. progresso_aulas: Progresso de cada aluno em cada aula e último vídeo selecionado.
CREATE TABLE progresso_aulas (
  usuario_id INT NOT NULL,
  aula_id INT NOT NULL,
  posicao_segundos INT NOT NULL DEFAULT 0,
  ultimo_video_id INT NULL,
  concluida TINYINT(1) NOT NULL DEFAULT 0,
  concluida_em DATETIME NULL,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, aula_id),
  KEY progresso_aula (aula_id),
  CONSTRAINT progresso_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT progresso_aula_fk FOREIGN KEY (aula_id) REFERENCES aulas (id) ON DELETE CASCADE,
  CONSTRAINT progresso_ultimo_video_fk FOREIGN KEY (ultimo_video_id) REFERENCES aula_videos (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 08. progresso_videos: Progresso de cada aluno em cada vídeo.
CREATE TABLE progresso_videos (
  usuario_id INT NOT NULL,
  video_id INT NOT NULL,
  posicao_segundos INT NOT NULL DEFAULT 0,
  concluido TINYINT(1) NOT NULL DEFAULT 0,
  concluido_em DATETIME NULL,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, video_id),
  KEY progresso_videos_video (video_id),
  CONSTRAINT progresso_videos_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT progresso_videos_video_fk FOREIGN KEY (video_id) REFERENCES aula_videos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 09. documentos_legais: Versões publicadas dos Termos de Uso e da Política de Privacidade.
CREATE TABLE documentos_legais (
  id INT NOT NULL AUTO_INCREMENT,
  tipo ENUM('termos', 'privacidade') NOT NULL,
  versao VARCHAR(20) NOT NULL,
  vigente_desde DATE NOT NULL,
  texto MEDIUMTEXT NOT NULL,
  hash CHAR(64) NOT NULL,
  exige_novo_aceite TINYINT(1) NOT NULL DEFAULT 1,
  publicado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY documentos_tipo_versao (tipo, versao)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 10. aceites_termos: Aceite de uma versão de documento por usuário.
CREATE TABLE aceites_termos (
  id INT NOT NULL AUTO_INCREMENT,
  usuario_id INT NOT NULL,
  documento_id INT NOT NULL,
  versao VARCHAR(20) NOT NULL,
  hash CHAR(64) NOT NULL,
  aceito_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY aceites_usuario_documento (usuario_id, documento_id),
  CONSTRAINT aceites_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
  CONSTRAINT aceites_documento_fk FOREIGN KEY (documento_id) REFERENCES documentos_legais (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 11. cupons: Estrutura de cupons preparada no backend; ainda sem telas ou rotas próprias.
CREATE TABLE cupons (
  id INT NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(40) NOT NULL,
  tipo ENUM('percentual', 'fixo') NOT NULL,
  percentual DECIMAL(5,2) NULL,
  valor_centavos INT UNSIGNED NULL,
  valido_de DATETIME NULL,
  valido_ate DATETIME NULL,
  limite_usos INT UNSIGNED NULL,
  usos INT UNSIGNED NOT NULL DEFAULT 0,
  acumula_com_pix TINYINT(1) NOT NULL DEFAULT 0,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY cupons_codigo_unique (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 12. cupons_cursos: Vincula cupons a cursos. Sem vínculos, o cupom vale para todos os cursos pagos.
CREATE TABLE cupons_cursos (
  cupom_id INT NOT NULL,
  curso_id INT NOT NULL,
  PRIMARY KEY (cupom_id, curso_id),
  CONSTRAINT cupons_cursos_cupom_fk FOREIGN KEY (cupom_id) REFERENCES cupons (id) ON DELETE CASCADE,
  CONSTRAINT cupons_cursos_curso_fk FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 13. pedidos: Compras e condições contratadas. aberto_chave é calculada pelo MySQL; não preencher.
CREATE TABLE pedidos (
  id INT NOT NULL AUTO_INCREMENT,
  usuario_id INT NOT NULL,
  curso_id INT NOT NULL,
  curso_titulo VARCHAR(200) NOT NULL,
  status ENUM('pendente', 'em_processamento', 'aprovado', 'recusado', 'cancelado', 'expirado', 'reembolsado', 'contestado')
    NOT NULL DEFAULT 'pendente',
  forma_pagamento ENUM('pix', 'cartao') NOT NULL,
  parcelas TINYINT UNSIGNED NOT NULL DEFAULT 1,
  preco_centavos INT UNSIGNED NOT NULL,
  desconto_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  juros_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  total_centavos INT UNSIGNED NOT NULL,
  valor_parcela_centavos INT UNSIGNED NOT NULL,
  prazo_acesso_meses SMALLINT UNSIGNED NULL,
  aceite_id INT NOT NULL,
  cupom_id INT NULL,
  provedor VARCHAR(30) NOT NULL,
  provedor_pagamento_id VARCHAR(100) NULL,
  pix_copia_cola TEXT NULL,
  pix_qr_base64 MEDIUMTEXT NULL,
  checkout_url VARCHAR(1000) NULL,
  recibo_url VARCHAR(1000) NULL,
  expira_em DATETIME NULL,
  aprovado_em DATETIME NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  aberto_chave VARCHAR(30) GENERATED ALWAYS AS
    (IF(status IN ('pendente', 'em_processamento'), CONCAT(usuario_id, '-', curso_id), NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY pedidos_um_aberto (aberto_chave),
  UNIQUE KEY pedidos_pagamento (provedor, provedor_pagamento_id),
  KEY pedidos_usuario (usuario_id, criado_em),
  KEY pedidos_status (status, criado_em),
  CONSTRAINT pedidos_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
  CONSTRAINT pedidos_curso_fk FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE RESTRICT,
  CONSTRAINT pedidos_aceite_fk FOREIGN KEY (aceite_id) REFERENCES aceites_termos (id) ON DELETE RESTRICT,
  CONSTRAINT pedidos_cupom_fk FOREIGN KEY (cupom_id) REFERENCES cupons (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 14. transacoes: Eventos de pagamento recebidos do provedor; únicos por provedor e evento.
CREATE TABLE transacoes (
  id INT NOT NULL AUTO_INCREMENT,
  pedido_id INT NOT NULL,
  provedor VARCHAR(30) NOT NULL,
  evento_id VARCHAR(150) NOT NULL,
  status VARCHAR(30) NOT NULL,
  valor_centavos INT UNSIGNED NULL,
  detalhe VARCHAR(255) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY transacoes_evento (provedor, evento_id),
  KEY transacoes_pedido (pedido_id),
  CONSTRAINT transacoes_pedido_fk FOREIGN KEY (pedido_id) REFERENCES pedidos (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 15. matriculas: Direitos de acesso com origem, início, vencimento e revogação.
CREATE TABLE matriculas (
  usuario_id INT NOT NULL,
  curso_id INT NOT NULL,
  origem ENUM('manual', 'compra') NOT NULL DEFAULT 'manual',
  pedido_id INT NULL,
  concedido_por INT NULL,
  inicio_em DATETIME NULL,
  expira_em DATETIME NULL,
  revogado_em DATETIME NULL,
  revogado_por INT NULL,
  motivo_revogacao VARCHAR(255) NULL,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (usuario_id, curso_id),
  KEY matriculas_curso (curso_id),
  CONSTRAINT matriculas_usuario_fk FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT matriculas_curso_fk FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 16. historico_acessos: Histórico permanente de concessões e revogações; relações controladas pelo backend.
CREATE TABLE historico_acessos (
  id INT NOT NULL AUTO_INCREMENT,
  usuario_id INT NOT NULL,
  curso_id INT NOT NULL,
  acao ENUM('liberacao_manual', 'liberacao_compra', 'revogacao') NOT NULL,
  admin_id INT NULL,
  pedido_id INT NULL,
  inicio_em DATETIME NULL,
  expira_em DATETIME NULL,
  observacao VARCHAR(255) NULL,
  criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY historico_usuario_curso (usuario_id, curso_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 17. configuracoes: Configurações do aplicativo em JSON.
CREATE TABLE configuracoes (
  chave VARCHAR(60) NOT NULL,
  valor JSON NOT NULL,
  atualizado_por INT NULL,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (chave),
  CONSTRAINT configuracoes_usuario_fk FOREIGN KEY (atualizado_por) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 18. banners_home: Banners do carrossel da Home, seus textos e enquadramento.
CREATE TABLE banners_home (
  id INT NOT NULL AUTO_INCREMENT,
  nome VARCHAR(80) NOT NULL,
  imagem VARCHAR(255) NOT NULL,
  enq_x TINYINT UNSIGNED NOT NULL DEFAULT 50,
  enq_y TINYINT UNSIGNED NOT NULL DEFAULT 50,
  texto_superior VARCHAR(160) NOT NULL DEFAULT '',
  texto_superior_visivel TINYINT(1) NOT NULL DEFAULT 1,
  titulo VARCHAR(240) NOT NULL DEFAULT '',
  titulo_visivel TINYINT(1) NOT NULL DEFAULT 1,
  botao ENUM('champagne', 'white', 'dark') NOT NULL DEFAULT 'champagne',
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  ordem INT NOT NULL DEFAULT 0,
  criado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY banners_home_ordem (ordem)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Verificação final: devem aparecer 18 tabelas.
SHOW TABLES;

-- Catálogo completo de colunas, tipos, obrigatoriedade, padrões e geração automática.
SELECT TABLE_NAME AS tabela, ORDINAL_POSITION AS ordem, COLUMN_NAME AS coluna,
       COLUMN_TYPE AS tipo, IS_NULLABLE AS aceita_null, COLUMN_DEFAULT AS valor_padrao,
       COLUMN_KEY AS chave, EXTRA AS extra
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
ORDER BY TABLE_NAME, ORDINAL_POSITION;
