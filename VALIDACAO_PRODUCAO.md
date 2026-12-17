# Validação de produção — 16/12/2026

API: https://nxs-api-01.onrender.com

Conta administrativa criada: `admin@gmail.com`, nome `Administrador`, perfil `ADMIN`, status ativo. A senha solicitada foi gravada como hash bcrypt e validada por login na API. Ela não foi incluída em arquivos do projeto ou no bundle Android.

## Fluxos verificados

- Login administrativo na API de produção e consulta da própria sessão: HTTP 200 e perfil `ADMIN`.
- Listagem administrativa de cursos, categorias e indicadores: HTTP 200.
- Criação de curso em rascunho, edição, criação de aula e consulta: HTTP 201/200.
- Acesso administrativo sem sessão: HTTP 401.
- Frontend web no Chrome do emulador Android 17, conectado à API real do Render: login, Home, perfil administrativo, painel e criação de curso em rascunho.
- Os dois cursos temporários usados nos testes de produção foram removidos pela API. Os cursos anteriores foram mantidos.

## Verificações automatizadas

| Verificação | Resultado |
| --- | --- |
| Backend: `npm test` | 53 testes aprovados |
| Frontend: `node --test test/lesson-progress.test.cjs test/course-lessons.test.cjs` | 11 testes aprovados |
| Backend: `npm run test:integracao:isolada` | 84 testes aprovados |
| Frontend: `npm run lint` | Aprovado |
| Frontend: `npm run typecheck` | Aprovado |
| Frontend: `npx expo-doctor` | 21/21 verificações aprovadas |
| Frontend: exportação Android com Expo | Bundle Hermes gerado |

Os testes de integração usaram um esquema temporário. Ao final, contagens e hashes das 19 tabelas do esquema `public` permaneceram iguais, e o esquema de teste foi removido. Foram verificados progresso e sequência das aulas, arquivos de mídia, banners, foto de perfil, permissões e fluxos comerciais com provedor simulado. Isso não representa uma cobrança real com um provedor de pagamentos.

## Preparação do APK

- Projeto: https://expo.dev/accounts/devcmlla/projects/joanalia
- Compilação: https://expo.dev/accounts/devcmlla/projects/joanalia/builds/7a7fd250-fe77-4d95-bf94-57cbec78be88
- Perfil: `preview`, distribuição interna, APK assinado.
- Pacote Android: `com.joanalia.app`, versão 1.0.0.
- API incluída no bundle: `https://nxs-api-01.onrender.com`.
- A conta e a senha administrativas não aparecem no bundle Android exportado.
- O APK inclui JavaScript e assets e não depende de Metro ou Expo Go. Login e acesso ao conteúdo exigem internet.

Foi instalado `expo-asset`, exigido pelo `expo-audio`, e atualizados os patches recomendados para o SDK Expo 57. O projeto foi vinculado à conta Expo já conectada e a chave de assinatura foi criada no Expo.

Instalação e execução do APK final: aguardando a conclusão da compilação na nuvem.

## Observações

Na web em desenvolvimento apareceu um aviso do React sobre `accessible={false}` nos SVGs de `brand-icon.tsx`, além da depreciação de `props.pointerEvents`. Os fluxos de login e criação de curso foram concluídos mesmo com esses avisos.

A auditoria npm das dependências sem as de desenvolvimento ainda reporta 13 apontamentos (8 moderados, 4 altos e 1 crítico), incluindo ferramentas de build transitivas e dependências do roteador. Não foi aplicada uma atualização principal do SDK/roteador nesta validação. A aprovação dos testes funcionais não equivale à ausência de vulnerabilidades nas dependências.
