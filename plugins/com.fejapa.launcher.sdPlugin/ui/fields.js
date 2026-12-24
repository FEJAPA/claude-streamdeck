'use strict';
// Written by tools/build-manifests.js.
window.FIELDS = {
  "launch": {
    "help": "Abre um programa, um jogo ou um link.",
    "fields": [
      {
        "key": "target",
        "label": "Programa ou link",
        "type": "text",
        "placeholder": "C:\\...\\programa.exe",
        "help": "Caminho do .exe, steam://rungameid/NÚMERO ou shell:AppsFolder\\ID"
      },
      {
        "key": "args",
        "label": "Argumentos (um por linha)",
        "type": "lines"
      },
      {
        "key": "big",
        "label": "Texto grande",
        "type": "text",
        "placeholder": "F1"
      },
      {
        "key": "label",
        "label": "Nome embaixo",
        "type": "text"
      },
      {
        "key": "color",
        "label": "Cor",
        "type": "color",
        "default": "#d97757"
      },
      {
        "key": "image",
        "label": "Imagem no lugar do texto",
        "type": "text",
        "placeholder": "C:\\...\\icone.png",
        "help": "PNG, JPG ou GIF, de preferência com 144x144."
      }
    ]
  },
  "project": {
    "help": "Abre a pasta no editor e avisa o que falta: mudanças sem commit e commits sem push. Não envia nada.",
    "fields": [
      {
        "key": "path",
        "label": "Pasta do projeto",
        "type": "text",
        "placeholder": "C:\\...\\meu-projeto"
      },
      {
        "key": "name",
        "label": "Nome na tecla",
        "type": "text",
        "help": "Vazio: o nome da pasta."
      },
      {
        "key": "editor",
        "label": "Editor",
        "type": "text",
        "placeholder": "C:\\...\\editor.exe",
        "help": "Vazio: VS Code."
      }
    ]
  },
  "gamemode": {
    "help": "Pausa o Wallpaper Engine e abre o Discord. Pressione de novo para voltar.",
    "fields": [
      {
        "key": "discord",
        "label": "Abrir o Discord ao ligar",
        "type": "check",
        "default": true
      }
    ]
  }
};
