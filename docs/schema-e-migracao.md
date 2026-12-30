# Aureon — ciclo de armazenamento, schema, backup e migração

Este documento descreve o caminho dos dados entre uma abertura normal do Aureon, a atualização de versões, a exportação e a restauração de backups. O objetivo é preservar dados existentes: nenhuma divergência é mesclada ou descartada silenciosamente.

## 1. Duas versões diferentes

- **Versão do app** identifica a versão publicada do Aureon (por exemplo, `14.0.0`). Ela é registrada em `meta.appVersion` quando os dados são salvos.
- **Schema** identifica o formato dos dados financeiros. O schema atual é **5** e é registrado em `data.schema`.
- Atualizar o app não significa, por si só, executar uma migração destrutiva. O Aureon lê o conteúdo existente, normaliza a estrutura em memória e mantém a compatibilidade com dados legados.

A versão do banco IndexedDB continua sendo **1**. O schema financeiro do Aureon é um campo do objeto de dados, não a versão de upgrade do IndexedDB.

## 2. Abertura do app e escolha da cópia

1. O app tenta abrir o banco IndexedDB `FinanSmartPersonal` e lê a cópia principal (`id: "main"`). Se IndexedDB não estiver disponível, usa localStorage como armazenamento primário.
2. Com IndexedDB disponível, o localStorage é normalmente um cache carimbado da cópia principal. O Aureon também reconhece cópias legadas e cópias gravadas quando o fallback localStorage era a fonte primária.
3. A escolha considera a origem e a revisão das cópias. Um cache identificado como espelho do IndexedDB não vence a fonte principal. Uma cópia primária mais recente do fallback pode ser escolhida na migração.
4. Se uma cópia divergente do fallback puder conter dados que não estão na cópia principal, ela é preservada em snapshot e sinalizada. Não há mescla automática.
5. Depois da escolha, o app verifica a soma de controle quando ela existe e normaliza os dados em memória. A normalização atribui o schema atual (5).
6. Quando a abertura identificou uma migração de fonte, o app grava a cópia escolhida no armazenamento primário. Nos demais casos, a normalização em memória não força, sozinha, uma gravação imediata; o próximo salvamento normal persiste os dados normalizados.

**Proteção contra falha:** se havia dados gravados, mas nenhuma cópia pôde ser lida, o Aureon marca a carga como falha e bloqueia salvamentos. Isso impede que um estado vazio substitua dados que podem continuar recuperáveis. Se o armazenamento estiver bloqueado pelo navegador, o app também informa que não poderá salvar.

## 3. Normalização e compatibilidade

A lógica está centralizada em `js/storage/backup.js`, exposta pelo módulo `AureonBackup`. A normalização é usada tanto na abertura quanto na restauração e no desfazer de operações.

- Backups de schema **4 e 5** são aceitos. Campos opcionais ausentes recebem padrões seguros.
- IDs ausentes ou duplicados são regenerados durante a normalização.
- Valores monetários são validados e normalizados para duas casas decimais.
- Registros que não passam pelos critérios de normalização são isolados em `meta.quarantine`, com limite de retenção de 200 itens. Eles não são simplesmente descartados sem registro; o app informa quantos foram isolados.
- Referências legadas a formas de pagamento são reconciliadas com contas existentes ou com uma conta válida; contas fantasma antigas sem saldo são removidas, mas contas com saldo são preservadas.
- O formato de dados resultante recebe `schema: 5`.

A validação de backup é uma etapa separada da normalização. Ela verifica a estrutura, tipos, datas, valores, IDs duplicados e campos conhecidos antes que o arquivo seja aceito. A validação não substitui a normalização: um arquivo aceito ainda pode precisar de preenchimento de campos e ajustes de compatibilidade.

## 4. Exportação e teste de backup

- O backup JSON contém o envelope de exportação (`version`, `exportedAt` e `data`). A versão do envelope indica o schema exportado.
- A exportação criptografada protege o conteúdo com AES-GCM-256 e deriva a chave com PBKDF2-SHA-256. A senha não é armazenada no app.
- A exportação atualiza a data do último backup e tenta salvar antes de baixar. Se o salvamento falhar, o app ainda tenta oferecer uma cópia dos dados que estão em memória; nesse caso, o arquivo exportado deve ser tratado como uma cópia de contingência e o erro de gravação não deve ser ignorado.
- **Testar backup** descriptografa (quando necessário), verifica a versão, valida e gera um resumo em uma cópia isolada. Não substitui nem altera os dados atuais.

## 5. Restauração de backup

1. O arquivo é lido e interpretado como JSON. Se estiver criptografado, é descriptografado antes de continuar.
2. Se o schema do envelope for maior que o schema suportado pelo app, a restauração é recusada. Atualize o Aureon para uma versão compatível; não tente forçar a importação.
3. O conteúdo é validado por `validateBackup`. Arquivo inválido, adulterado ou com senha incorreta é recusado sem substituir os dados atuais.
4. O app apresenta uma confirmação com o resumo básico do conteúdo e possíveis conflitos.
5. Após a confirmação, o estado atual é registrado no diário de operações. Só então os dados recebidos passam por normalização e substituem o estado em memória.
6. O Aureon salva o novo estado pelo fluxo normal de persistência e atualiza a interface. Se a gravação falhar, o app informa a falha e tenta recarregar o estado persistido; a confirmação da restauração não deve ser interpretada como sucesso antes de a gravação terminar.

A restauração substitui o conjunto de dados atual; não é uma mescla. O estado anterior fica disponível no diário quando o registro do diário foi gravado com sucesso.

## 6. Diário, snapshots e recuperação

- O diário mantém até **10 operações** anteriores e permite desfazer. Antes de desfazer, o estado atual também é registrado para permitir voltar novamente.
- Snapshots locais mantêm até **7 cópias**, incluindo snapshots diários e manuais. Eles são armazenados separadamente dos dados financeiros principais.
- No IndexedDB, diário e snapshots usam registros próprios; no fallback, usam chaves próprias do localStorage. Não fazem parte do JSON de backup exportado.
- Uma cópia divergente do fallback pode ser preservada como snapshot para inspeção, sem mesclar automaticamente seus lançamentos.
- `recuperacao.html` é uma ferramenta independente para exportar dados crus, inclusive conteúdo que o app principal não consiga interpretar. A leitura/exportação de recuperação não deve criar stores nem modificar o banco.

Diário e snapshots são proteções locais contra erros operacionais, não substituem um backup externo.

## 7. Antes de atualizar ou restaurar

1. Exporte um backup JSON e guarde-o fora do aparelho. Se usar backup criptografado, mantenha a senha em local seguro e separado do arquivo.
2. Não limpe os dados do navegador nem desinstale o app antes de confirmar que o backup externo está íntegro e acessível.
3. Se o app não conseguir abrir os dados, evite tentar salvar ou apagar o armazenamento. Use `recuperacao.html` para exportar os dados crus e preserve o arquivo original.
4. Depois de uma restauração, confira lançamentos, contas, cartões e metas. Verifique também a área de integridade/quarentena na aba Backup.

## 8. Identificadores legados preservados

Para compatibilidade com instalações anteriores, o Aureon mantém os identificadores internos legados do armazenamento: banco IndexedDB `FinanSmartPersonal` e chave localStorage `FinanSmartPersonal_v2`. Não renomeie esses identificadores como parte de uma alteração comum de schema ou de módulos.
