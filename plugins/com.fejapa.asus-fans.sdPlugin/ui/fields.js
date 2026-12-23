'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "mode": {
    "help": "Só para placas-mãe ASUS com Fan Xpert no Armoury Crate.",
    "fields": [
      {
        "key": "mode",
        "label": "Modo",
        "type": "select",
        "default": "standard",
        "options": [
          [
            "silent",
            "Silencioso"
          ],
          [
            "standard",
            "Padrão"
          ],
          [
            "turbo",
            "Turbo"
          ],
          [
            "full",
            "Velocidade máxima"
          ]
        ]
      }
    ]
  }
};
