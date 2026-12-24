# Mostrar os limites do plano

As teclas de limite mostram os mesmos percentuais que o app do Claude. O plugin não acessa a sua conta: quem consulta os números é o próprio Claude, no seu PC. Há dois jeitos, e o primeiro é o melhor:

| Jeito | Atualiza | Gasta do seu limite |
| --- | --- | --- |
| [Mod](#instalar-o-mod) | A cada mudança e de minuto em minuto, com uma sessão aberta | Não |
| [Tarefa agendada](#criar-a-tarefa) | De hora em hora, com o app aberto | Um pouco, a cada vez |

Sem nenhum dos dois, as três teclas de limite mostram "sem dados". As outras funcionam normalmente.

## Instalar o mod

O `deck-limits` é uma extensão pequena do Claude Code, testada na versão 2.1.355. Ele usa a consulta de uso do próprio app e não passa pelo modelo, por isso não gasta tokens.

1. Abra o Claude Code num terminal e digite:

   ```text
   /plugin install deck-limits --marketplace FEJAPA/streamdeck-plugins
   ```

2. Confirme e escolha o escopo de usuário, para valer em todas as sessões.
3. Feche e abra as sessões do Claude. Em cerca de um minuto as teclas mostram os números.

O limite por modelo só vem com uma sessão aberta no app do Claude para computador. Só com o terminal, o mod atualiza a janela de 5 horas e a semanal.

## Criar a tarefa

Use este jeito se não quiser instalar o mod. Você precisa do app do Claude para computador, com a aba Code.

1. No app, abra uma sessão na aba **Code** e peça: *"Crie uma tarefa agendada que roda de hora em hora, com o texto abaixo."*
2. Cole o texto. **Mantenha a primeira linha como está:** é por ela que o plugin reconhece as execuções da tarefa e não mostra aviso delas nas teclas.

   ```text
   [claude-deck-limits]
   Tarefa curta: consultar os limites do plano. O plugin Claude Deck lê a resposta no histórico desta sessão. Não grave arquivos, não rode comandos e não use subagentes.

   1. Carregue a ferramenta de uso com ToolSearch, query exata: select:mcp__ccd_session_mgmt__get_usage
   2. Chame mcp__ccd_session_mgmt__get_usage uma vez, sem argumentos.
   3. Responda em uma linha com os percentuais. Se plan.status não for "ok", diga qual foi o status.
   ```

3. Rode a tarefa uma vez pelo app. Ela só faz uma consulta e não grava nada, então não deve pedir permissão. Se pedir, escolha a opção de permitir sempre.
4. Em até 10 segundos as teclas mostram os números.

Qualquer sessão que consulte o uso do plano também atualiza as teclas. A tarefa só roda com o app aberto e gasta um pouco do seu limite a cada vez. Um intervalo maior economiza, mas depois de 100 minutos sem atualizar o número fica cinza.

## Como os números viram teclas

- O nome do limite decide a tecla: `5-hour` vai para a de 5 horas e `Weekly` para a semanal. Se houver um nome de modelo, vai para a tecla por modelo.
- Se o seu plano não tiver limite separado por modelo, essa tecla mostra "sem dados". É normal.
- Depois da hora de renovar, a tecla mostra "resetou" até a próxima consulta.

Se as três teclas mostrarem "sem dados":

- **Com o mod:** veja se o arquivo `%USERPROFILE%\.claude-deck\limits.json` existe. Se não existir, confira se o mod está ligado, em `/plugin`, e se há uma sessão aberta.
- **Com a tarefa:** abra a última execução no app e veja se ela respondeu com os percentuais.

## Usar outro programa

Se preferir outra fonte, grave o arquivo `%USERPROFILE%\.claude-deck\limits.json`. O campo `at`, opcional, é a hora da leitura; sem ele, vale a hora do arquivo. Entre o arquivo e o histórico das sessões, vale a leitura mais nova de cada limite. Os valores aqui são um exemplo:

```json
{
  "windows": [
    { "label": "5-hour limit", "percentUsed": 23, "resetsAt": "2026-01-10T18:00:00Z", "at": "2026-01-10T15:30:00Z" },
    { "label": "Weekly · all models", "percentUsed": 41, "resetsAt": "2026-01-14T12:00:00Z" }
  ]
}
```

Para guardá-lo em outro lugar, crie a variável de ambiente `CLAUDE_DECK_LIMITS` com o caminho completo e reinicie o Stream Deck. Se usa o mod, ponha o mesmo caminho na opção `file` dele.
