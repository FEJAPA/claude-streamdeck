# Guia para assistentes de IA

Este arquivo é para o Claude, o ChatGPT ou qualquer assistente que vá instalar, configurar ou alterar este projeto. É uma coleção de plugins independentes: cada pasta de `plugins/` se instala sozinha.

## Instalar e configurar para alguém

1. Pergunte quais plugins a pessoa quer. Se ela não souber, mostre a tabela do [README](README.md) e pergunte o que ela usa no PC. Instale só os escolhidos.
2. Confira os requisitos no PC dela, só com leitura:

   | Plugin | Verificação |
   | --- | --- |
   | Todos | Windows 10 ou 11 e Stream Deck 8.0 ou mais novo |
   | claude-deck | Existe `%USERPROFILE%\.claude\projects`; `Get-StartApps Claude` mostra o app |
   | repos | `gh auth status` ou `glab auth status` mostra o login (não peça nem copie o token) |
   | launcher | Nada; para a tecla de projeto, `git --version` responde |
   | pc-monitor | `nvidia-smi` responde (só para GPU e VRAM) |
   | steam | A Steam está instalada e a pessoa entrou na conta |
   | f1-telemetry | O F1 25 está instalado |
   | nvidia-clip | O app da NVIDIA está instalado, com o Replay instantâneo |
   | sound-output | Há duas saídas de som ligadas |
   | discord-keys | Discord instalado |
   | asus-fans | Existe `FanStore.xml` em `${env:ProgramFiles(x86)}\ASUS\AsusFanControlService\*` |

3. Peça para a pessoa fechar o Stream Deck, ou a autorização dela para você fechar.
4. Rode `tools\install.ps1 -Plugin nome1,nome2`, com os escolhidos. Sem `-Plugin`, ele pergunta no terminal; `-List` só mostra a lista.
5. Peça para ela abrir o Stream Deck e arrastar as ações para as teclas. O app não oferece um jeito simples de fazer isso por fora: não edite os arquivos de perfil dele.
6. Ache os caminhos que ela vai colar no painel de cada tecla. [docs/configurar.md](docs/configurar.md) diz como achar cada um.
7. Para os limites do plano, siga [docs/limites-do-plano.md](docs/limites-do-plano.md).
8. Confira `logs\plugin.log` do plugin instalado: deve haver uma linha `connected` e nenhum erro depois dela. Uma tecla que mostra o triângulo de alerta escreve ali o motivo; um erro repetido só é escrito de novo depois de 10 minutos.

Se você não tem acesso ao PC da pessoa, como no ChatGPT pelo navegador, dê um passo por vez e peça para ela colar o resultado.

## Regras

- **Nunca faça uma tecla aprovar, confirmar ou responder algo no Claude.** Ela mostra o pedido e abre a sessão.
- **Rede só onde ela é a função da tecla.** Hoje são duas partes, e as duas só leem: `repos`, pelo `gh` e pelo `glab`, e `steam`, em `api.steampowered.com`. As outras não usam a internet. Não acrescente telemetria nem envio de transcrições, e não faça uma parte escrever em serviço nenhum.
- **A tecla de projeto e as do GitHub e GitLab só avisam.** Elas não fazem commit, push, merge nem aprovação.
- **Não leia credenciais**, como `~/.claude/.credentials.json` ou `~/.claude/sessions/*.key`. Os plugins não precisam delas. Nunca peça para a pessoa colar um token ou a chave da Steam na conversa: ela digita a chave na janela que a própria tecla abre.
- **Não coloque caminhos, nomes ou dados pessoais no código.** O que muda de um PC para outro vai no painel da tecla.
- Não inclua artes de jogos ou logotipos de terceiros. Mantenha o aviso de licença dos personagens em `bin/sprites.LICENSE.txt`.

## Alterar o código

- JavaScript puro, sem dependências nem compilação. Comentários em inglês; textos das teclas e do painel em português.
- Edite `shared/`, nunca `bin/lib/` ou `ui/inspector.*` dentro de um plugin. Depois rode `node tools/sync.js`.
- Ações, painéis e ícones ficam na tabela de `tools/build-manifests.js`. Edite lá e rode `node tools/build-manifests.js`; não edite `manifest.json` nem `fields.js`.
- As teclas são SVG simples de 144 x 144. O Stream Deck não entende CSS, máscaras nem filtros.
- Os `.ps1` rodam no Windows PowerShell 5.1: use só ASCII dentro deles.
- [docs/arquitetura.md](docs/arquitetura.md) explica de onde vem cada dado.

Antes de entregar, rode os quatro. Precisa do Node 24 ou mais novo:

```powershell
node --test "test/*.test.js"
```

```powershell
node tools/sync.js --check
```

```powershell
node tools/build-manifests.js --check
```

```powershell
node tools/check-private.js
```

Os testes usam um Stream Deck de mentira e pastas temporárias: não tocam no aparelho nem no `~/.claude` da pessoa. A aparência no aparelho, os cliques do `asus-fans`, a troca real da saída de som e o clipe da NVIDIA só dão para conferir de verdade com a pessoa.
