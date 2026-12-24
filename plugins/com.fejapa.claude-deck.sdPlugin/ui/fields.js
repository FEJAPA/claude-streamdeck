'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "clawd": {
    "help": "Anda enquanto há sessão trabalhando. Pressione para brincar."
  },
  "limit5h": {
    "help": "Os percentuais vêm de um mod do Claude Code ou de uma tarefa agendada. Veja docs/limites-do-plano.md."
  },
  "limitweek": {
    "help": "Os percentuais vêm de um mod do Claude Code ou de uma tarefa agendada. Veja docs/limites-do-plano.md."
  },
  "limitmodel": {
    "help": "Os percentuais vêm de um mod do Claude Code ou de uma tarefa agendada. Veja docs/limites-do-plano.md."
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
    "help": "Coloque de 3 a 5 teclas destas lado a lado. Elas dividem a lista de sessões. O contexto aparece a partir de 4."
  },
  "crew": {
    "help": "Quantos agentes estão rodando. Pressione para listá-los nas teclas de sessões."
  },
  "stats": {
    "help": "Conta o histórico que o Claude Code guarda neste PC. O período muda em todas as teclas de análise juntas.",
    "fields": [
      {
        "key": "view",
        "label": "O que mostrar",
        "type": "select",
        "options": [
          [
            "projects",
            "Projetos que mais usam"
          ],
          [
            "tools",
            "Ferramentas mais usadas"
          ],
          [
            "lines",
            "Linhas alteradas"
          ],
          [
            "time",
            "Tempo de uso"
          ],
          [
            "hours",
            "Horário de pico"
          ],
          [
            "week",
            "Dia da semana mais usado"
          ],
          [
            "change",
            "Comparação com a semana anterior"
          ],
          [
            "record",
            "Dia com mais tokens"
          ],
          [
            "period",
            "Período: 7 dias, 30 dias ou tudo"
          ]
        ]
      }
    ]
  }
};
