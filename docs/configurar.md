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
- **Sessões:** coloque de 3 a 5 teclas dessa ação lado a lado. Com menos de 3, o toque abre a sessão direto no app.
- **Limites:** precisam do [mod ou da tarefa agendada](limites-do-plano.md).

Para deixar tudo numa tela só, crie uma pasta no Stream Deck e coloque as teclas dentro. Há imagens animadas para as teclas de pasta em `icons\pastas`.

Se o toque não abrir o app do Claude, confira se ele está instalado. O comando deve mostrar uma linha com o nome `Claude`:

```powershell
Get-StartApps Claude
```

## Monitor do PC

Escolha no painel entre GPU, VRAM, CPU e RAM. Para saber se GPU e VRAM vão funcionar, rode:

```powershell
nvidia-smi
```

Se aparecer uma tabela com a sua placa, está tudo certo. Se o comando não existir, sua placa não é NVIDIA ou falta o driver.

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

Se a pasta for um repositório Git, a tecla mostra quantos arquivos mudaram desde o último commit.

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
