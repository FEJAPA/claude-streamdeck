'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "sensor": {
    "help": "GPU e VRAM precisam de placa NVIDIA. A temperatura da CPU aparece enquanto o MSI Afterburner está aberto.",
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
          ],
          [
            "all",
            "GPU, CPU e RAM numa tecla"
          ]
        ]
      }
    ]
  }
};
