'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "clawd": {
    "help": "Anda enquanto há sessão trabalhando. Pressione para brincar."
  },
  "limit5h": {
    "help": "Os percentuais vêm de uma tarefa agendada. Veja docs/limites-do-plano.md."
  },
  "limitweek": {
    "help": "Os percentuais vêm de uma tarefa agendada. Veja docs/limites-do-plano.md."
  },
  "limitmodel": {
    "help": "Os percentuais vêm de uma tarefa agendada. Veja docs/limites-do-plano.md."
  },
  "tokens": {
    "help": "Tokens das sessões deste PC. Pressione para ver o detalhe.",
    "fields": [
      {
        "key": "view",
        "label": "O que mostrar",
        "type": "select",
        "options": [
          [
            "today",
            "Hoje"
          ],
          [
            "window",
            "Janela de 5 horas"
          ],
          [
            "week",
            "7 dias"
          ],
          [
            "models",
            "Modelos"
          ]
        ]
      }
    ]
  },
  "alert": {
    "help": "Pensando, pronto ou esperando você. Pressione para abrir a sessão certa."
  },
  "session": {
    "help": "Coloque de 3 a 5 teclas destas lado a lado. Elas dividem a lista de sessões."
  },
  "crew": {
    "help": "Quantos agentes estão rodando. Pressione para listá-los nas teclas de sessões."
  }
};
