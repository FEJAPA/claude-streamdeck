# Mostrar os limites do plano

As teclas de limite mostram os mesmos percentuais que o app do Claude. O plugin não acessa a sua conta: quem anota os números é o próprio Claude, numa tarefa agendada que grava um arquivo no seu PC. O plugin só lê esse arquivo.

Sem isso, as três teclas de limite mostram "sem dados". As outras funcionam normalmente.

## Criar a tarefa

Você precisa do app do Claude para computador, com a aba Code.

1. No app, abra uma sessão na aba **Code** e peça: *"Crie uma tarefa agendada que roda de hora em hora, com o texto abaixo."*
2. Cole o texto. **Mantenha a primeira linha como está:** é por ela que o plugin reconhece as execuções da tarefa e não mostra aviso delas nas teclas.

   ```text
   [claude-deck-limits]
   Tarefa curta e mecânica: atualizar o arquivo de limites que o plugin Claude Deck lê. Não faça nada além dos passos abaixo e não use subagentes.

   1. Carregue a ferramenta de uso com ToolSearch, query exata: select:mcp__ccd_session_mgmt__get_usage
   2. Chame mcp__ccd_session_mgmt__get_usage sem argumentos.
   3. Se plan.status não for "ok", pare sem tocar em nenhum arquivo e responda em uma linha qual foi o status.
   4. Se for "ok", grave o arquivo .claude-deck\limits.json dentro da pasta do meu usuário do Windows, em UTF-8, com exatamente este formato:
      { "windows": [ { "label": "<label>", "percentUsed": <percentUsed>, "resetsAt": "<resetsAt>" } ] }
      Inclua todas as entradas de plan.windows, na mesma ordem e com os valores iguais aos recebidos. Se o arquivo já existir, leia antes de sobrescrever.
   5. Responda em uma linha com os percentuais gravados. Não edite nenhum outro arquivo.
   ```

3. Rode a tarefa uma vez pelo app e aprove a gravação do arquivo quando ele pedir.
4. Em até 10 segundos as teclas mostram os números.

A tarefa só roda com o app aberto e gasta um pouco do seu limite a cada vez. Um intervalo maior economiza, mas depois de 100 minutos sem atualizar o número fica cinza.

## Conferir

```powershell
Get-Content "$env:USERPROFILE\.claude-deck\limits.json"
```

O arquivo deve ter este formato. Os valores aqui são um exemplo:

```json
{
  "windows": [
    { "label": "5-hour limit", "percentUsed": 23, "resetsAt": "2026-01-10T18:00:00Z" },
    { "label": "Weekly · all models", "percentUsed": 41, "resetsAt": "2026-01-14T12:00:00Z" }
  ]
}
```

- O texto de `label` decide a tecla: `5-hour` vai para a de 5 horas e `Weekly` para a semanal. Se houver um nome de modelo, vai para a tecla por modelo.
- Se o seu plano não tiver limite separado por modelo, essa tecla mostra "sem dados". É normal.
- Depois da hora de `resetsAt`, a tecla mostra "resetou" até a próxima gravação.

Qualquer programa pode gravar esse arquivo. Para guardá-lo em outro lugar, crie a variável de ambiente `CLAUDE_DECK_LIMITS` com o caminho completo e reinicie o Stream Deck.
