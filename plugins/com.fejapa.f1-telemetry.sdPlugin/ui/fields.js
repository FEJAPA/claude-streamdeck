'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "data": {
    "help": "No jogo, ligue a telemetria UDP, na porta 20777. Veja docs/configurar.md.",
    "fields": [
      {
        "key": "view",
        "label": "O que mostrar",
        "type": "select",
        "options": [
          [
            "gear",
            "Marcha"
          ],
          [
            "speed",
            "Velocidade"
          ],
          [
            "pos",
            "Posição"
          ],
          [
            "gap",
            "Distância para o da frente"
          ],
          [
            "lap",
            "Volta atual"
          ],
          [
            "last",
            "Última volta"
          ],
          [
            "tyre",
            "Pneu"
          ],
          [
            "wheels",
            "Temperatura ou desgaste das rodas"
          ],
          [
            "fuel",
            "Combustível"
          ],
          [
            "ers",
            "Bateria (ERS)"
          ],
          [
            "wing",
            "Asa móvel (DRS)"
          ],
          [
            "damage",
            "Danos"
          ],
          [
            "flag",
            "Bandeira"
          ]
        ]
      }
    ]
  }
};
