'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "sensor": {
    "help": "GPU e VRAM precisam de placa NVIDIA.",
    "fields": [
      {
        "key": "view",
        "label": "O que mostrar",
        "type": "select",
        "options": [
          [
            "gpu",
            "GPU: temperatura"
          ],
          [
            "vram",
            "VRAM"
          ],
          [
            "cpu",
            "CPU"
          ],
          [
            "ram",
            "RAM"
          ]
        ]
      }
    ]
  }
};
