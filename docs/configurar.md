# Como configurar cada tecla

Clique na tecla no app do Stream Deck e preencha o painel de baixo. As mudanças valem na hora.

## Como copiar o caminho de um arquivo ou pasta

1. Ache o arquivo ou a pasta no Explorador de Arquivos.
2. Segure **Shift**, clique com o botão direito e escolha **Copiar como caminho**.
3. Cole no painel da tecla. As aspas que vêm junto não atrapalham.

Também dá para usar variáveis do Windows, como `%LOCALAPPDATA%\Programs\...`.

**Não sabe onde o programa está?** Procure por ele no menu Iniciar, clique com o botão direito, escolha **Abrir local do arquivo** e, no atalho que aparecer, clique com o botão direito e escolha **Abrir local do arquivo** de novo. O `.exe` estará lá.

## Claude Deck

Funciona sem configurar caminho nenhum: o Claude Code guarda as sessões sempre em `%USERPROFILE%\.claude`.

- **Tokens:** escolha no painel o que a tecla mostra.
- **Sessões:** coloque de 3 a 5 teclas dessa ação lado a lado. A partir de 4, o toque também mostra o contexto da sessão. Com menos de 3, ele abre a sessão direto no app.
- **Limites:** precisam do [mod ou da tarefa agendada](limites-do-plano.md).
- **Análise de uso:** coloque uma tecla para cada número que quiser ver e escolha no painel. O período é o mesmo em todas. Os projetos levam o nome da pasta em que você abriu o Claude. Para trocar um nome, ou para uma pasta que só guarda projetos não contar como um, crie `data\projects.json` na pasta do plugin:

  ```json
  { "skip": ["trabalhos"], "names": { "app-novo-v2": "App" } }
  ```

Para deixar tudo numa tela só, crie uma pasta no Stream Deck e coloque as teclas dentro. Há imagens animadas para as teclas de pasta em `icons\pastas`.

Se o toque não abrir o app do Claude, confira se ele está instalado. O comando deve mostrar uma linha com o nome `Claude`:

```powershell
Get-StartApps Claude
```

## GitHub e GitLab

As teclas usam o login dos programas oficiais de linha de comando. Instale só o que você usa, faça o login uma vez e siga as perguntas na tela. Depois de instalar, feche e abra o Stream Deck, para ele achar o programa.

**GitHub:**

```powershell
winget install GitHub.cli
```

```powershell
gh auth login
```

**GitLab:**

```powershell
winget install GLab.GLab
```

```powershell
glab auth login
```

Se o GitLab for o da sua empresa ou faculdade, escolha o servidor próprio no login e coloque o mesmo endereço em **Servidor**, no painel da tecla. Endereço com porta, como `git.exemplo.com:8443`, não funciona: o programa do GitLab não aceita.

Se você usa um token na variável `GITLAB_TOKEN` em vez do login, ele só é enviado ao servidor dele: o de `GITLAB_HOST` ou, sem essa variável, o servidor padrão do `glab`.

## Monitor do PC

Escolha no painel entre GPU, VRAM, CPU, RAM ou as três principais (GPU, CPU e RAM) numa tecla. Para saber se GPU e VRAM vão funcionar, rode:

```powershell
nvidia-smi
```

Se aparecer uma tabela com a sua placa, está tudo certo. Se o comando não existir, sua placa não é NVIDIA ou falta o driver.

O Windows só mostra a temperatura da CPU a programas com permissão de administrador. Por isso a tecla usa a leitura do [MSI Afterburner](https://www.msi.com/Landing/afterburner), que é opcional: com ele aberto, mesmo em segundo plano, a temperatura aparece.

## Atalhos

### Abrir programa

O que colocar em **Programa ou link**:

| Para abrir | Use | Onde achar |
| --- | --- | --- |
| Programa comum | `C:\...\programa.exe` | Copie o caminho, como explicado acima |
| Jogo da Steam | `steam://rungameid/NÚMERO` | O número está no endereço da página do jogo na loja: `store.steampowered.com/app/NÚMERO` |
| Jogo de outra loja | O link do atalho | Crie um atalho na área de trabalho, abra as **Propriedades** dele e copie o campo **URL** ou **Destino** |
| App da Microsoft Store | `shell:AppsFolder\ID` | Veja o comando abaixo |

```powershell
Get-StartApps | Sort-Object Name | Format-List
```

O comando lista os programas do menu Iniciar. Ache o seu e coloque o que aparece em `AppID` no lugar de `ID`.

Se o destino do atalho tiver algo depois do `.exe`, coloque isso em **Argumentos**, um por linha.

Um programa que exige administrador também abre: o Windows pede a sua confirmação a cada vez.

### Imagem da tecla

Em **Imagem no lugar do texto**, coloque o caminho de um PNG, JPG ou GIF. Para criar uma imagem no tamanho certo a partir do ícone de um programa, abra o Terminal na pasta do repositório, como na instalação, e rode:

```powershell
powershell -ExecutionPolicy Bypass -File .\tools\make-key-image.ps1 -Out icone.png -Logo "C:\...\programa.exe" -Label "Nome"
```

Os jogos da Steam que você tem já deixam a arte no PC, em `<pasta da Steam>\appcache\librarycache\NÚMERO`. Use o arquivo `logo` em `-Logo` e o `library_hero` em `-Back`. As artes pertencem aos donos dos jogos: use-as no seu aparelho, mas não as publique.

### Projeto

- **Pasta do projeto:** a pasta que você abre no editor.
- **Editor:** vazio usa o VS Code. Para outro editor, coloque o caminho do `.exe` dele.

Se a pasta for um repositório Git, ou tiver um só dentro dela, a tecla mostra o que ainda está só no seu PC:

| Na tecla | Significa |
| --- | --- |
| sem commit | Arquivos que mudaram desde o último commit |
| sem push | Commits que o servidor ainda não tinha na última vez que o Git falou com ele |
| sem remoto | O repositório não está ligado a nenhum servidor |
| em dia | Não falta nada |
| abrir | A pasta não é um repositório Git, ou tem mais de um dentro |
| sem pasta | A pasta não existe mais nesse lugar |
| git não leu | O Git não está instalado ou não respondeu |

Os branches `worktree-*`, rascunhos dos agentes do Claude Code, só contam se for o que está aberto na pasta.

### Modo jogo

Não precisa de caminho. Ao ligar, pausa o Wallpaper Engine, se ele estiver aberto, e abre o Discord, se estiver instalado. Ao desligar, o papel de parede volta. Desmarque a opção no painel se não quiser o Discord.

Se o Wallpaper Engine estiver rodando como administrador, a tecla mostra um alerta: o Windows não deixa pausá-lo por fora.

## Discord

A tecla aperta um atalho que quase nenhum teclado tem, então ele não atrapalha nada. Cadastre-o uma vez:

1. Coloque duas teclas **Microfone ou som** no Stream Deck. Numa escolha **Microfone** e, na outra, **Som**.
2. No Discord, abra **Configurações do usuário > Atalhos de teclado** e clique em **Adicionar um atalho**.
3. Em **Ação**, escolha **Ativar/desativar mudo**.
4. Clique em **Gravar atalho** e aperte a tecla do microfone no Stream Deck. Deve aparecer `F13`.
5. Repita com **Ativar/desativar ensurdecer** e a tecla do som. Deve aparecer `F14`.
6. Se o desenho ficar trocado, segure a tecla por um segundo: isso corrige só o desenho.

Se F13 ou F14 já tiverem outro uso no seu PC, escolha outro atalho no painel.

## Saída de som

Funciona sem preencher nada: cada toque passa para a próxima saída ligada. Para alternar só entre duas:

1. Toque na tecla até aparecer a primeira saída, e copie o nome para **Primeira saída**.
2. Faça o mesmo com a outra, em **Segunda saída**.
3. Se quiser, dê um nome curto para cada uma, como `CAIXA` e `FONE`.

Os nomes completos também estão em **Configurações do Windows > Sistema > Som > Saída**.

## Steam

As teclas precisam de uma chave gratuita, que é só sua:

1. Entre em [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) com a sua conta. Em domínio, escreva `localhost`.
2. Coloque uma tecla da Steam no Stream Deck e pressione-a. Abre uma janela.
3. Cole a chave na janela com o botão direito do mouse e aperte Enter. Na tela só aparecem asteriscos.

Nunca mande essa chave para ninguém. Ela fica em `data\steam.key`, na pasta do plugin, criptografada pelo Windows para o seu usuário, e só é enviada para a própria Steam. Para trocar ou apagar, revogue a chave na mesma página da Steam e apague esse arquivo.

**A tecla de amigos diz que a lista é privada?** Na Steam, abra **Editar perfil > Privacidade** e deixe **Lista de amigos** como pública. É a única forma de a chave ler a lista. Se preferir manter privada, use só a tecla de horas.

## F1 25

1. No jogo, abra as **configurações de telemetria**.
2. Ligue a **telemetria UDP** e deixe a porta em `20777`. O endereço é `127.0.0.1`, e o formato, `2025`.
3. Coloque uma tecla para cada dado e escolha no painel.

Os dados aparecem quando você está na pista. Se a tecla avisar que a porta está em uso, outro programa de telemetria está aberto: feche-o.

## Clipe da NVIDIA

1. Instale o app da NVIDIA e ligue a sobreposição do jogo.
2. Na sobreposição, ligue o **Replay instantâneo** e escolha quantos minutos ele guarda.
3. Coloque a tecla. Um toque durante o jogo salva o clipe na pasta que o app já usa; segurar liga ou desliga o replay.

A tecla aperta os mesmos atalhos definidos no app da NVIDIA. Se você mudar um atalho por lá, ela acompanha.

## Ventoinhas ASUS

A ASUS não oferece um jeito oficial de trocar o modo por fora. Por isso a tecla abre o Armoury Crate, clica no botão do modo e devolve você para onde estava. Leva alguns segundos, e o mouse não deve ser usado enquanto isso.

Antes de usar:

1. Abra o Armoury Crate e confira se existe a página **Fan Xpert**, com os botões Silencioso, Padrão, Turbo e Velocidade máxima.
2. Confira se o serviço de ventoinhas está instalado. O comando deve mostrar pelo menos um arquivo:

   ```powershell
   Get-ChildItem "${env:ProgramFiles(x86)}\ASUS\AsusFanControlService\*\FanStore.xml"
   ```

**Se a tecla mostrar "falhou"**, veja o motivo em `logs\plugin.log`, dentro da pasta do plugin:

| Motivo | O que fazer |
| --- | --- |
| `no FanStore.xml` | O serviço de ventoinhas da ASUS não está instalado. |
| `no Armoury Crate` | O Armoury Crate não está no menu Iniciar. Instale-o. |
| `no window` | O Armoury Crate demorou para abrir. Abra-o uma vez e tente de novo. |
| `spots.json is not valid` | O arquivo de posições tem erro de escrita. Compare com o exemplo abaixo. |
| `no Fan Xpert page` | A sua versão do Armoury Crate não tem essa página, ou ela tem outro nome. |
| `window not in front` | Outra janela ficou na frente. Tente de novo. |
| `no change` | O clique não acertou o botão, ou o modo já estava ativo. Ajuste a posição, como abaixo. |

**Ajustar a posição dos botões.** O script clica por posição, porque a página não expõe os botões. As posições que vêm com o plugin foram medidas numa janela maximizada de 1456 x 819. Se o seu layout for diferente:

1. Maximize o Armoury Crate na página Fan Xpert e tire um print da janela.
2. Meça, em pixels, o centro de cada botão a partir do canto de cima, à esquerda.
3. Converta: `x = X medido × 1456 ÷ largura do print` e `y = Y medido × 819 ÷ altura do print`.
4. Crie o arquivo `spots.json` na pasta `%APPDATA%\Elgato\StreamDeck\Plugins\com.fejapa.asus-fans.sdPlugin\data` com os seus números. Se a pasta `data` não existir, crie. Estes são os valores que vêm com o plugin:

   ```json
   { "silent": [763, 117], "standard": [814, 117], "turbo": [866, 117], "full": [917, 117] }
   ```

O ajuste vale no toque seguinte e continua depois de atualizar o plugin.

O script só clica se o Armoury Crate estiver mesmo na frente.

## Jogo da memória

Coloque de 4 a 12 teclas da ação **Carta**, em número par. O primeiro toque embaralha.

## Quando algo não funciona

Cada plugin escreve os erros em `%APPDATA%\Elgato\StreamDeck\Plugins\com.fejapa.<plugin>.sdPlugin\logs\plugin.log`. Se a tecla mostrar um triângulo de alerta, procure o motivo nas últimas linhas. Um erro repetido só é escrito de novo depois de 10 minutos.
