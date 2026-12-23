# Claude Deck

**O Claude no seu Stream Deck.** Este é um projeto focado no [Claude](https://claude.ai): as teclas mostram quanto do seu plano você já usou, o que cada sessão do Claude Code está fazendo, quais agentes estão rodando e quando algo está esperando a sua resposta. Um toque abre a sessão certa.

O plugin principal é o **Claude Deck**. Os outros são extras independentes, que nasceram junto com ele: use só os que quiser.

| Plugin | O que faz | Precisa de |
| --- | --- | --- |
| **claude-deck** | Limites do plano, tokens, Clawd, sessões, agentes e avisos | Claude Code; app do Claude para abrir as sessões |
| pc-monitor | GPU, VRAM, CPU e RAM ao vivo, com gráfico | Placa NVIDIA para GPU e VRAM |
| launcher | Abre programas, jogos e projetos; tem um modo jogo | Nada (Git, VS Code, Wallpaper Engine e Discord são opcionais) |
| discord-keys | Liga e desliga o microfone e o som do Discord | Um atalho cadastrado no Discord |
| asus-fans | Troca o modo do Fan Xpert | Placa-mãe ASUS com Armoury Crate |
| memory-game | Jogo da memória nas teclas | De 4 a 12 teclas |

Projeto da comunidade, sem vínculo com a Anthropic, a Elgato, o Discord ou a ASUS.

## Instalar

Você precisa de Windows 10 ou 11 e do Stream Deck 8.0 ou mais novo. Não há nada para compilar nem dependências para baixar.

1. Baixe este repositório: no GitHub, clique em **Code > Download ZIP**. Depois clique com o botão direito no arquivo baixado e escolha **Extrair tudo**.
2. Feche o Stream Deck: clique com o botão direito no ícone perto do relógio e escolha **Quit Stream Deck**.
3. Abra a pasta extraída, onde está este `README.md`. Clique com o botão direito num espaço vazio e escolha **Abrir no Terminal**. No Windows 10, segure **Shift** ao clicar com o botão direito e escolha **Abrir janela do PowerShell aqui**. Rode um dos comandos: o primeiro instala tudo, e o segundo, só o plugin que você escolher:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\tools\install.ps1
   ```

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\tools\install.ps1 -Plugin claude-deck
   ```

4. Abra o Stream Deck. As categorias novas aparecem na lista da direita; arraste as ações para as teclas.
5. Clique em cada tecla para configurá-la no painel de baixo. O [guia de configuração](docs/configurar.md) mostra como achar cada caminho no seu PC.

Para atualizar, repita os passos. O que você preencheu nas teclas e a pasta `data` de cada plugin ficam; os arquivos do programa são trocados, então não faça ajustes neles.

**Prefere que uma IA faça?** Abra esta pasta no Claude Code, ou mande o repositório para o ChatGPT ou outro assistente, e peça: *"Leia o AGENTS.md e me ajude a instalar e configurar."*

## As teclas do Claude

| Ação | Mostra | Ao pressionar |
| --- | --- | --- |
| Limite de 5 horas, semanal e por modelo | Uso em %, e quanto falta para renovar | Troca para o que resta e a hora em que renova |
| Tokens | Hoje, janela de 5 horas, 7 dias ou modelos | Mostra o detalhe |
| Clawd | Anda enquanto há sessão trabalhando e dorme quando está tudo parado | Brinca com ele |
| Aviso do Claude | Pensando, pronto ou esperando você | Abre a sessão que espera ou a que terminou por último |
| Sessões (3 a 5 lado a lado) | Uma sessão por tecla, com o pedido escrito quando ela espera você | Mostra o contexto e os agentes dela; segurar abre no app |
| Agentes | Quantos agentes estão rodando | Lista todos nas teclas de sessões |

Os limites ficam verdes até 59%, amarelos de 60% a 84% e vermelhos a partir de 85%. Eles precisam de um [mod do Claude Code ou de uma tarefa agendada](docs/limites-do-plano.md); o resto funciona assim que você instala.

**A tecla nunca aprova nada por você.** Ela mostra o que está sendo pedido e abre a sessão; a resposta você dá no app.

## Privacidade

Os plugins leem arquivos do seu PC e só conversam com o próprio Stream Deck, dentro da máquina. Nada é enviado para a internet. O Claude Deck lê, sem alterar, as pastas `sessions` e `projects` de `%USERPROFILE%\.claude`, que é onde o Claude Code guarda as sessões. Ele não lê suas credenciais.

O nome das sessões e o começo dos comandos pedidos aparecem nas teclas. Lembre disso se for mostrar o aparelho em vídeo ou live.

## Limitações

- Só Windows. A versão pessoal que deu origem a estes plugins roda no Stream Deck 8.0, num MK.2 de 15 teclas.
- Só as sessões abertas pelo app do Claude abrem com um toque. Uma sessão iniciada no terminal aparece nas teclas, mas o toque abre só o app.
- Os textos das teclas estão em português.
- O formato dos arquivos do Claude Code não é uma interface oficial: uma atualização dele pode exigir ajuste aqui.
- O Discord não informa se o microfone está mudo. Se você mudar por lá, segure a tecla para corrigir o desenho.

## Créditos

Os personagens das teclas de sessões e agentes vêm do **Clawd Plus**, projeto do qual sou contribuinte. O projeto e o dono estão aqui: [github.com/F-F-Bukharin/Claude-Mods](https://github.com/F-F-Bukharin/Claude-Mods). Os personagens seguem a [licença MIT](plugins/com.fejapa.claude-deck.sdPlugin/bin/sprites.LICENSE.txt) dele.

## Licença

[MIT](LICENSE): use, modifique e compartilhe, mantendo o aviso de licença.

## Mais

- [Como achar e configurar cada caminho](docs/configurar.md)
- [Mostrar os limites do plano](docs/limites-do-plano.md)
- [Como funciona por dentro](docs/arquitetura.md)
- [Guia para assistentes de IA](AGENTS.md)
