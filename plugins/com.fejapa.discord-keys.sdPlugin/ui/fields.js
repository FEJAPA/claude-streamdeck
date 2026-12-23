'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "toggle": {
    "help": "O mesmo atalho precisa estar cadastrado no Discord.",
    "fields": [
      {
        "key": "part",
        "label": "Esta tecla controla",
        "type": "select",
        "options": [
          [
            "mic",
            "Microfone"
          ],
          [
            "som",
            "Som"
          ]
        ]
      },
      {
        "key": "fkey",
        "label": "Atalho",
        "type": "select",
        "options": [
          [
            "",
            "Padrão: F13 (microfone), F14 (som)"
          ],
          [
            "13",
            "F13"
          ],
          [
            "14",
            "F14"
          ],
          [
            "15",
            "F15"
          ],
          [
            "16",
            "F16"
          ],
          [
            "17",
            "F17"
          ],
          [
            "18",
            "F18"
          ],
          [
            "19",
            "F19"
          ],
          [
            "20",
            "F20"
          ],
          [
            "21",
            "F21"
          ],
          [
            "22",
            "F22"
          ],
          [
            "23",
            "F23"
          ],
          [
            "24",
            "F24"
          ]
        ]
      }
    ]
  }
};
