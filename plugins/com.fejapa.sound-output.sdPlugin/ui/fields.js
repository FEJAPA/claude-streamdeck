'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "output": {
    "help": "Sem nada preenchido, cada toque passa para a próxima saída ligada.",
    "fields": [
      {
        "key": "first",
        "label": "Primeira saída",
        "type": "text",
        "help": "O nome que a tecla mostra quando ela está em uso."
      },
      {
        "key": "firstLabel",
        "label": "Nome curto da primeira",
        "type": "text",
        "placeholder": "CAIXA"
      },
      {
        "key": "second",
        "label": "Segunda saída",
        "type": "text"
      },
      {
        "key": "secondLabel",
        "label": "Nome curto da segunda",
        "type": "text",
        "placeholder": "FONE"
      }
    ]
  }
};
