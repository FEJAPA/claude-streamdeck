# deck-limits

Mod do Claude Code que mantém atualizados os limites do plano nas teclas do [Claude Deck](../../README.md#claude). Ele grava o arquivo `.claude-deck/limits.json` na pasta do seu usuário quando a janela de 5 horas ou a semanal muda, e também de minuto em minuto. Usa a consulta de uso do próprio app do Claude e não passa pelo modelo, então não gasta tokens. Nada sai do seu computador.

Para instalar, veja [Mostrar os limites do plano](../../docs/limites-do-plano.md). Para gravar em outro lugar, preencha a opção `file` do mod com o caminho completo.
