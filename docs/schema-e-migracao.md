# Aureon — política de schema, backup e migração

## Versões aceitas
- Schema atual: **5**. Backups de schema **4 e 5** são aceitos e normalizados na restauração.
- Backup de schema **futuro (> 5)** é recusado com aviso para atualizar o Aureon antes de restaurar; nada é alterado.
- Arquivo inválido, adulterado ou com senha incorreta (backup criptografado) é recusado sem tocar nos dados atuais.

## Normalização de versões antigas
- `normalizeData` completa campos ausentes com padrões seguros, regenera IDs duplicados/ausentes e arredonda valores para centavos.
- Registro inválido não é apagado: vai para `meta.quarantine` (incluído no backup) e o usuário é avisado.
- Identificadores internos legados (banco `FinanSmartPersonal`, chave `FinanSmartPersonal_v2`) são preservados para compatibilidade.

## Falha de migração/restauração
- Antes de substituir dados, o estado atual entra no diário de operações (desfazível).
- Se nenhuma cópia puder ser lida na abertura, o salvamento é bloqueado para não sobrescrever o que existe com estado vazio.
- Cópia divergente do fallback é guardada em snapshot e avisada, sem mescla automática.
- A página `recuperacao.html` exporta os dados crus (legíveis e corrompidos) sem alterar nada.

## Preservar os originais
- Antes de atualizar o app ou restaurar um backup: exporte um backup (aba Backup) ou os dados crus (`recuperacao.html`) e guarde fora do aparelho.
- Snapshots locais rotativos (7) e o diário (10 operações) são rede de segurança no aparelho, não substituem backup externo.
