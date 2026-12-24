'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "github": {
    "help": "Usa o login do GitHub CLI (gh auth login)."
  },
  "gitlab": {
    "help": "Usa o login do GitLab CLI (glab auth login).",
    "fields": [
      {
        "key": "host",
        "label": "Servidor",
        "type": "text",
        "placeholder": "gitlab.com",
        "help": "Vazio: gitlab.com. Para o da sua empresa ou faculdade, só o endereço, sem https://"
      }
    ]
  }
};
