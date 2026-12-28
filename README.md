# Aureon

Aplicativo web de finanças pessoais (PWA), offline-first e sem servidor:
os dados ficam somente no seu aparelho.

**App publicado:** https://index-match-svg.github.io/aureon/

## O que ele faz

- Movimentações, contas e transferências
- Cartões de crédito com faturas por competência, parcelas e limite
- Recorrências, orçamento mensal e projeção de fluxo de caixa
- Metas, patrimônio e relatórios
- Importação CSV/OFX com prévia antes de gravar
- Backup exportável (inclusive criptografado) e restauração
- Funciona offline depois da primeira abertura; instalável como app

## Privacidade e dados

- Nenhum dado financeiro sai do aparelho: o armazenamento é local
  (IndexedDB, com cópia de segurança no navegador).
- Não há login, conta ou sincronização automática.
- O backup exportado é a sua garantia: guarde-o em local seguro e
  exporte com frequência, principalmente antes de trocar de aparelho.

## Navegadores suportados

O Aureon depende de IndexedDB, Service Worker e Web Crypto
(`crypto.subtle`, para o backup criptografado).

### Suporte completo

| Navegador | Plataforma | Observações |
|---|---|---|
| Chrome (versões recentes) | Android, Windows, macOS, Linux | Instalação como app, offline e backup criptografado completos |
| Edge (versões recentes) | Windows, Android | Mesmo motor Chromium; comportamento equivalente ao Chrome |
| Samsung Internet (versões recentes) | Android | PWA e offline suportados |

### Suporte com ressalvas

| Navegador | Plataforma | Ressalvas |
|---|---|---|
| Safari | iOS/iPadOS | Sem prompt de instalação: use Compartilhar → "Adicionar à Tela de Início". O iOS pode limpar dados de sites não usados por longos períodos — exporte backup com frequência. |
| Safari | macOS | Funciona no navegador; instalação como app limitada. |
| Firefox | Windows, macOS, Linux, Android | App e dados funcionam; instalação como PWA não é oferecida da mesma forma que no Chromium. |

### Não suportados

- Internet Explorer e navegadores sem IndexedDB/Service Worker.
- Modo anônimo/privado para uso contínuo: os dados podem ser apagados ao
  fechar a janela. Use uma janela normal e mantenha backup exportado.

Para uso diário no celular, a recomendação é o Chrome no Android,
instalado como app.

## Desenvolvimento

- Sem build e sem dependências: HTML/CSS/JavaScript nativos, módulos em
  `js/` e testes em `tests/`.
- Rodar os testes: `node --test tests/*.test.js` e
  `node tests/html-modules-integration.test.js`.
