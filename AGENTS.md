# Guia para assistentes de IA

Este arquivo é para o Claude, o ChatGPT ou qualquer assistente que vá instalar, configurar ou alterar este projeto. O projeto é focado no Claude: o plugin principal é o `claude-deck`, e os outros são extras opcionais.

## Instalar e configurar para alguém

1. Pergunte quais plugins a pessoa quer. Se ela não souber, comece pelo `claude-deck`.
2. Confira os requisitos no PC dela, só com leitura:

   | Plugin | Verificação |
   | --- | --- |
   | Todos | Windows 10 ou 11 e Stream Deck 8.0 ou mais novo |
   | claude-deck | Existe `%USERPROFILE%\.claude\projects`; `Get-StartApps Claude` mostra o app |
   | pc-monitor | `nvidia-smi` responde (só para GPU e VRAM) |
   | discord-keys | Discord instalado |
   | asus-fans | Existe `FanStore.xml` em `${env:ProgramFiles(x86)}\ASUS\AsusFanControlService\*` |

3. Peça para a pessoa fechar o Stream Deck, ou a autorização dela para você fechar.
4. Rode `tools\install.ps1`, com `-Plugin` se ela não quiser todos.
5. Peça para ela abrir o Stream Deck e arrastar as ações para as teclas. O app não oferece um jeito simples de fazer isso por fora: não edite os arquivos de perfil dele.
6. Ache os caminhos que ela vai colar no painel de cada tecla. [docs/configurar.md](docs/configurar.md) diz como achar cada um.
7. Para os limites do plano, siga [docs/limites-do-plano.md](docs/limites-do-plano.md).
8. Confira `logs\plugin.log` do plugin instalado: deve haver uma linha `connected` e nenhum erro depois dela. Uma tecla que mostra o triângulo de alerta escreve ali o motivo; um erro repetido só é escrito de novo depois de 10 minutos.

Se você não tem acesso ao PC da pessoa, como no ChatGPT pelo navegador, dê um passo por vez e peça para ela colar o resultado.

## Regras

- **Nunca faça uma tecla aprovar, confirmar ou responder algo no Claude.** Ela mostra o pedido e abre a sessão.
- **Nada sai do PC.** Não acrescente chamadas de rede, telemetria nem envio de transcrições.
- **Não leia credenciais**, como `~/.claude/.credentials.json` ou `~/.claude/sessions/*.key`. O plugin não precisa delas.
- **Não coloque caminhos, nomes ou dados pessoais no código.** O que muda de um PC para outro vai no painel da tecla.
- Não inclua artes de jogos ou logotipos de terceiros. Mantenha o aviso de licença dos personagens em `bin/sprites.LICENSE.txt`.

## Alterar o código

- JavaScript puro, sem dependências nem compilação. Comentários em inglês; textos das teclas e do painel em português.
- Edite `shared/`, nunca `bin/lib/` ou `ui/inspector.*` dentro de um plugin. Depois rode `node tools/sync.js`.
- Ações, painéis e ícones ficam na tabela de `tools/build-manifests.js`. Edite lá e rode `node tools/build-manifests.js`; não edite `manifest.json` nem `fields.js`.
- As teclas são SVG simples de 144 x 144. O Stream Deck não entende CSS, máscaras nem filtros.
- Os `.ps1` rodam no Windows PowerShell 5.1: use só ASCII dentro deles.
- [docs/arquitetura.md](docs/arquitetura.md) explica de onde vem cada dado.

Antes de entregar, rode os três. Precisa do Node 24 ou mais novo:

```powershell
node --test "test/*.test.js"
```

```powershell
node tools/sync.js --check
```

```powershell
node tools/check-private.js
```

Os testes usam um Stream Deck de mentira e pastas temporárias: não tocam no aparelho nem no `~/.claude` da pessoa. A aparência no aparelho e os cliques do `asus-fans` só dão para conferir de verdade com a pessoa.
