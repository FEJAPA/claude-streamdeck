# Como funciona por dentro

Cada pasta em `plugins/` é um plugin completo do Stream Deck. O app inicia `bin/plugin.js` com o Node que vem com ele e os dois conversam por um WebSocket local. Não há dependências de npm.

```text
shared/              base comum, copiada para cada plugin
  deck.js            conexão, teclas na tela, toque e segurar, log, estados salvos
  draw.js            formas básicas das teclas, em SVG
  system.js          abrir programas e consultar processos do Windows
  inspector.*        painel de configuração, montado a partir do ui/fields.js de cada plugin
plugins/com.fejapa.<nome>.sdPlugin/
  manifest.json      gerado
  bin/plugin.js      comportamento das teclas
  bin/faces.js       desenho das teclas
  bin/lib/           cópia de shared/
  ui/fields.js       gerado
  imgs/              gerado
mods/deck-limits/    mod do Claude Code que grava os limites do plano
.claude-plugin/      catálogo que permite instalar o mod
tools/
  build-manifests.js gera manifest.json, fields.js e ícones, a partir de uma tabela
  sync.js            copia shared/ para os plugins
  install.ps1        instala no Stream Deck
  harness.js         Stream Deck, pastas e programas de mentira, para os testes
  check-private.js   procura dados pessoais antes de publicar
test/                testes
```

A base é copiada, e não importada de fora, porque cada `.sdPlugin` precisa funcionar sozinho depois de instalado.

## De onde vêm os dados do Claude Deck

| Dado | Origem |
| --- | --- |
| Sessões abertas, nome e estado | `~/.claude/sessions/<pid>.json` |
| Tokens, modelo, contexto e compactações | `~/.claude/projects/<projeto>/<sessão>.jsonl` |
| Agentes | `subagents/**/agent-*.jsonl` e o `.meta.json` ao lado |
| Limites do plano | `~/.claude-deck/limits.json`, gravado pelo [mod](limites-do-plano.md), ou a resposta da consulta de uso no histórico |

As transcrições só crescem, então o plugin lê apenas o que foi acrescentado desde a última vez. As sessões são lidas a cada 2 segundos e os tokens a cada 10, e só enquanto há teclas na tela.

**Quando uma sessão espera você.** O estado vem do arquivo da sessão (`waiting`). Perguntas e planos também são reconhecidos pela chamada de ferramenta que ficou aberta.

**"confirmar?".** Quem usa o mod Blast Radius, que segura comandos arriscados até a pessoa confirmar, vê esse aviso. Ele é reconhecido pelos processos `sleep.exe` curtos que o mod inicia a partir da própria sessão. Sem o mod, isso nunca aparece.

**Abrir a sessão.** A tecla abre o link `claude://code/continue?session=<id>`. Links são abertos por `rundll32 url.dll,FileProtocolHandler`, porque o Explorer abre a pasta Documentos quando o link tem `?` ou `=`.

## Por que a tecla não aprova

Aprovar exigiria mandar uma tecla às cegas para a janela da frente, e isso poderia aprovar a coisa errada. Por isso a tecla só mostra o pedido e abre a sessão. Mantenha assim ao mudar o código.
