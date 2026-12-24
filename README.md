# Plugins para o Stream Deck

**Uma coleção de plugins independentes para o Stream Deck, no Windows.** Cada pasta é uma parte separada: instale uma, algumas ou todas. Uma não depende da outra.

| Parte | O que as teclas fazem | Precisa de | Usa a internet |
| --- | --- | --- | --- |
| [claude-deck](#claude) | Limites do plano, tokens, sessões, agentes e análise de uso do Claude | Claude Code; app do Claude para abrir as sessões | Não |
| [repos](#github-e-gitlab) | PRs e MRs abertos, revisões, testes e contribuições | GitHub CLI ou GitLab CLI, com login feito | GitHub ou GitLab |
| [launcher](#atalhos-e-projetos) | Abre programas, jogos e projetos; avisa o que falta enviar no Git; modo jogo | Nada (Git, VS Code, Wallpaper Engine e Discord são opcionais) | Não |
| [pc-monitor](#pc) | GPU, VRAM, CPU e RAM ao vivo | Placa NVIDIA para GPU e VRAM | Não |
| [asus-fans](#pc) | Troca o modo do Fan Xpert | Placa-mãe ASUS com Armoury Crate | Não |
| [steam](#jogos) | Amigos online e horas jogadas | Uma chave gratuita da Steam | Steam |
| [f1-telemetry](#jogos) | A corrida do F1 25 ao vivo | O jogo, com a telemetria ligada | Não |
| [nvidia-clip](#jogos) | Salva os últimos minutos do jogo | App da NVIDIA com o Replay instantâneo | Não |
| [memory-game](#jogos) | Jogo da memória nas teclas | De 4 a 12 teclas | Não |
| [discord-keys](#som-e-discord) | Liga e desliga o microfone e o som do Discord | Um atalho cadastrado no Discord | Não |
| [sound-output](#som-e-discord) | Troca por onde o som do Windows sai | Duas saídas de som | Não |

Projeto da comunidade, sem vínculo com a Elgato, a Anthropic, o GitHub, o GitLab, a Valve, a EA, a Fórmula 1, a NVIDIA, a ASUS ou o Discord.

## Instalar só o que você quer

Você precisa de Windows 10 ou 11 e do Stream Deck 8.0 ou mais novo. Não há nada para compilar nem dependências para baixar.

1. Baixe este repositório: no GitHub, clique em **Code > Download ZIP**. Depois clique com o botão direito no arquivo baixado e escolha **Extrair tudo**.
2. Feche o Stream Deck: clique com o botão direito no ícone perto do relógio e escolha **Quit Stream Deck**.
3. Abra a pasta extraída, onde está este `README.md`. Clique com o botão direito num espaço vazio e escolha **Abrir no Terminal**. No Windows 10, segure **Shift** ao clicar com o botão direito e escolha **Abrir janela do PowerShell aqui**.
4. Rode o instalador. Ele mostra a lista e pergunta quais você quer; responda com os números, como `2,5`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\tools\install.ps1
   ```

   Se já sabe o que quer, diga os nomes da primeira coluna da tabela, ou `tudo`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\tools\install.ps1 -Plugin claude-deck,steam
   ```

5. Abra o Stream Deck. Cada parte instalada aparece como uma categoria na lista da direita; arraste as ações para as teclas.
6. Clique em cada tecla para configurá-la no painel de baixo. O [guia de configuração](docs/configurar.md) mostra o que preencher em cada parte.

**Para acrescentar outra parte ou atualizar**, repita os passos. O que você preencheu nas teclas e a pasta `data` de cada plugin ficam; os arquivos do programa são trocados, então não faça ajustes neles.

**Para remover uma parte**, abra as preferências do Stream Deck, vá em **Plugins** e desinstale só ela.

**Prefere que uma IA faça?** Abra esta pasta no Claude Code, ou mande o repositório para o ChatGPT ou outro assistente, e peça: *"Leia o AGENTS.md e me ajude a instalar e configurar."*

## As partes

### Claude

Plugin `claude-deck`.

| Ação | Mostra | Ao pressionar |
| --- | --- | --- |
| Limite de 5 horas, semanal e por modelo | Uso em %, e quanto falta para renovar | Troca para o que resta e a hora em que renova |
| Tokens | Hoje, janela de 5 horas, 7 dias ou modelos | Mostra o detalhe |
| Clawd | Anda enquanto há sessão trabalhando e dorme quando está tudo parado | Brinca com ele |
| Aviso do Claude | Pensando, pronto ou esperando você | Abre a sessão que espera ou a que terminou por último |
| Sessões (3 a 5 lado a lado) | Uma sessão por tecla, com o pedido escrito quando ela espera você | Mostra os agentes dela e, a partir de 4 teclas, o contexto; segurar abre no app |
| Agentes | Quantos agentes estão rodando | Lista todos nas teclas de sessões |
| Análise de uso | Projetos, ferramentas, linhas alteradas, tempo, horário e dia de pico, comparação com a semana anterior e recorde | Troca entre 7 dias, 30 dias e tudo; nas listas, mostra mais |

Os limites ficam verdes até 59%, amarelos de 60% a 84% e vermelhos a partir de 85%. Eles precisam de um [mod do Claude Code ou de uma tarefa agendada](docs/limites-do-plano.md); o resto funciona assim que você instala.

**A tecla nunca aprova nada por você.** Ela mostra o que está sendo pedido e abre a sessão; a resposta você dá no app.

### GitHub e GitLab

Plugin `repos`. Uma tecla para cada um: quantos PRs ou MRs seus estão abertos, quantas revisões pediram a você, se os testes passaram e os quadradinhos de contribuição. O toque abre no navegador o que mais precisa de você. O GitLab pode ser o gitlab.com ou o da sua empresa ou faculdade.

### Atalhos e projetos

Plugin `launcher`.

- **Abrir programa:** um programa, jogo ou link, com texto ou imagem na tecla.
- **Projeto:** abre a pasta no editor e avisa o que só existe no seu PC: arquivos sem commit, commits sem push ou repositório sem remoto. Ela só avisa, nunca envia.
- **Modo jogo:** pausa o Wallpaper Engine e abre o Discord.

### PC

- **`pc-monitor`:** uso e temperatura da GPU, VRAM, CPU e RAM, em número ou gráfico, ou GPU, CPU e RAM numa tecla só. A temperatura da CPU aparece enquanto o MSI Afterburner está aberto.
- **`asus-fans`:** troca o modo das ventoinhas em placas-mãe ASUS.

### Jogos

- **`steam`:** quem está online e jogando o quê, e as suas horas por jogo.
- **`f1-telemetry`:** marcha, velocidade, posição, pneus, combustível, bandeira e outros dados do F1 25, um por tecla.
- **`nvidia-clip`:** um toque salva o clipe; segurar liga ou desliga o Replay instantâneo.
- **`memory-game`:** jogo da memória.

### Som e Discord

- **`sound-output`:** troca entre caixa, fone ou qualquer saída ligada.
- **`discord-keys`:** microfone e som do Discord.

## Privacidade

- Não há telemetria, e nenhuma parte envia dados para mim ou para este projeto.
- Só duas partes usam a internet, e só para ler: `repos`, pelos programas `gh` e `glab` com o login que você já fez neles, e `steam`, direto na Steam com a sua chave. A chave fica no seu PC, criptografada pelo Windows para o seu usuário.
- O `claude-deck` lê, sem alterar, as pastas `sessions` e `projects` de `%USERPROFILE%\.claude`, que é onde o Claude Code guarda as sessões. Os limites do plano vêm de `%USERPROFILE%\.claude-deck\limits.json`, gravado pelo mod. Ele não lê suas credenciais, e nada disso sai do PC.
- Nomes de sessões, de projetos e de amigos, e o começo dos comandos pedidos, aparecem nas teclas. Lembre disso se for mostrar o aparelho em vídeo ou live.

## Limitações

- Só Windows. A versão pessoal que deu origem a estes plugins roda no Stream Deck 8.0, num MK.2 de 15 teclas.
- Os textos das teclas estão em português.
- Só as sessões abertas pelo app do Claude abrem com um toque. Uma sessão iniciada no terminal aparece nas teclas, mas o toque abre só o app.
- O formato dos arquivos do Claude Code não é uma interface oficial: uma atualização dele pode exigir ajuste aqui. O mesmo vale para os atalhos do app da NVIDIA e para a troca da saída de som do Windows.
- O Discord não informa se o microfone está mudo. Se você mudar por lá, segure a tecla para corrigir o desenho.
- Só um programa por vez recebe a telemetria do F1 25. Se outro já estiver usando, a tecla avisa.

## Créditos

Os personagens das teclas de sessões e agentes vêm do **Clawd Plus**, projeto do qual sou contribuinte. O projeto e o dono estão aqui: [github.com/F-F-Bukharin/Claude-Mods](https://github.com/F-F-Bukharin/Claude-Mods). Os personagens seguem a [licença MIT](plugins/com.fejapa.claude-deck.sdPlugin/bin/sprites.LICENSE.txt) dele.

## Licença

[MIT](LICENSE): use, modifique e compartilhe, mantendo o aviso de licença.

## Mais

- [Como configurar cada parte](docs/configurar.md)
- [Mostrar os limites do plano do Claude](docs/limites-do-plano.md)
- [Como funciona por dentro](docs/arquitetura.md)
- [Guia para assistentes de IA](AGENTS.md)
