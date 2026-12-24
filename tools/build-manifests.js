'use strict';
// Writes manifest.json, ui/fields.js and the icons of every plugin from the
// table below.   node tools/build-manifests.js
const fs = require('node:fs');
const path = require('node:path');

const AUTHOR = 'Fejapa';
const VERSION = '1.1.0.0';
const GLYPHS = {
  clawd: '<path d="M4 4h12v8H4zM2 7h2v3H2zM16 7h2v3h-2zM5 12h2v3H5zM8 12h1v3H8zM11 12h1v3h-1zM13 12h2v3h-2z"/><path fill="#000" fill-opacity="0.75" d="M6 6h2v3H6zM12 6h2v3h-2z"/>',
  chart: '<path d="M2 11h3v7H2zM7 6h3v12H7zM12 9h3v9h-3zM17 3h2v15h-2z"/>',
  play: '<path d="M4 2l13 8-13 8z"/>',
  mic: '<path d="M8 2h4v9H8zM4 9h2v4h8V9h2v6h-5v2h3v2H6v-2h3v-2H4z"/>',
  fan: '<path d="M9 9h2v2H9zM8 1h5v6H9zM13 8h6v5h-6zM7 13h4v6H6zM1 7h6v4H1z"/>',
  branch: '<path d="M4 2h4v4H7v8h1v4H4v-4h1V6H4zM12 4h4v4h-1v4H9v-2h4V8h-1z"/>',
  pad: '<path d="M4 5h12l3 9-3 2-3-3H7l-3 3-3-2zM5 7v2H4v1h1v1h1v-1h1V9H6V7zM13 7h2v2h-2z"/>',
  flag: '<path d="M3 2h2v16H3zM6 3h4v3H6zM10 6h4v3h-4zM14 3h4v3h-4zM6 9h4v3H6zM14 9h4v3h-4z"/>',
  sound: '<path d="M2 7h4l5-5v16l-5-5H2zM13 6h2v8h-2zM16 3h2v14h-2z"/>',
  clip: '<path d="M2 4h11v12H2zM14 8l4-3v10l-4-3z"/>',
  cards: '<path d="M2 3h7v6H2zM11 3h7v6h-7zM2 11h7v6H2zM11 11h7v6h-7z"/>',
};
const VIEW = (options) => ({ key: 'view', label: 'O que mostrar', type: 'select', options });

const PLUGINS = {
  'claude-deck': {
    name: 'Claude Deck', glyph: 'clawd', color: '#D97757', description: 'Limites do plano, tokens, sessões e agentes do Claude Code nas teclas.',
    actions: {
      clawd: ['Clawd', 'Anda enquanto há sessão trabalhando. Pressione para brincar.'],
      limit5h: ['Limite de 5 horas', 'Uso do limite de 5 horas. Pressione para ver quanto resta.'],
      limitweek: ['Limite semanal', 'Uso do limite semanal. Pressione para ver quanto resta.'],
      limitmodel: ['Limite semanal por modelo', 'Uso do modelo que o plano limita à parte. Pressione para ver quanto resta.'],
      tokens: ['Tokens', 'Tokens das sessões deste PC. Pressione para ver o detalhe.', { fields: [VIEW([['today', 'Hoje'], ['window', 'Janela de 5 horas'], ['week', '7 dias'], ['models', 'Modelos']])] }],
      alert: ['Aviso do Claude', 'Pensando, pronto ou esperando você. Pressione para abrir a sessão certa.'],
      session: ['Sessões', 'Use de 3 a 5 lado a lado. Pressione uma para ver os agentes e, com 4 ou mais, o contexto; segure para abrir no app.', { help: 'Coloque de 3 a 5 teclas destas lado a lado. Elas dividem a lista de sessões. O contexto aparece a partir de 4.' }],
      crew: ['Agentes', 'Quantos agentes estão rodando. Pressione para listá-los nas teclas de sessões.'],
      stats: ['Análise de uso', 'Como você usa o Claude. Pressione para trocar o período; nas listas, para ver mais.', { help: 'Conta o histórico que o Claude Code guarda neste PC. O período muda em todas as teclas de análise juntas.', fields: [VIEW([['projects', 'Projetos que mais usam'], ['tools', 'Ferramentas mais usadas'], ['lines', 'Linhas alteradas'], ['time', 'Tempo de uso'], ['hours', 'Horário de pico'], ['week', 'Dia da semana mais usado'], ['change', 'Comparação com a semana anterior'], ['record', 'Dia com mais tokens'], ['period', 'Período: 7 dias, 30 dias ou tudo']])] }],
    },
    limits: true,
  },
  'pc-monitor': {
    name: 'Monitor do PC', glyph: 'chart', color: '#6FBF73', description: 'GPU, VRAM, CPU e RAM ao vivo.',
    actions: { sensor: ['Sensor', 'Pressione para trocar entre o número e o gráfico.', { help: 'GPU e VRAM precisam de placa NVIDIA. A temperatura da CPU aparece enquanto o MSI Afterburner está aberto.', fields: [VIEW([['gpu', 'GPU: temperatura'], ['vram', 'VRAM'], ['cpu', 'CPU'], ['ram', 'RAM'], ['all', 'GPU, CPU e RAM numa tecla']])] }] },
  },
  launcher: {
    name: 'Atalhos', glyph: 'play', color: '#A78BFA', description: 'Abre programas, jogos e projetos, e liga um modo jogo.',
    actions: {
      launch: ['Abrir programa', 'Abre um programa, um jogo ou um link.', { fields: [
        { key: 'target', label: 'Programa ou link', type: 'text', placeholder: 'C:\\...\\programa.exe', help: 'Caminho do .exe, steam://rungameid/NÚMERO ou shell:AppsFolder\\ID' },
        { key: 'args', label: 'Argumentos (um por linha)', type: 'lines' },
        { key: 'big', label: 'Texto grande', type: 'text', placeholder: 'F1' },
        { key: 'label', label: 'Nome embaixo', type: 'text' },
        { key: 'color', label: 'Cor', type: 'color', default: '#d97757' },
        { key: 'image', label: 'Imagem no lugar do texto', type: 'text', placeholder: 'C:\\...\\icone.png', help: 'PNG, JPG ou GIF, de preferência com 144x144.' },
      ] }],
      project: ['Projeto', 'Abre a pasta no editor e avisa o que falta: mudanças sem commit e commits sem push. Não envia nada.', { fields: [
        { key: 'path', label: 'Pasta do projeto', type: 'text', placeholder: 'C:\\...\\meu-projeto' },
        { key: 'name', label: 'Nome na tecla', type: 'text', help: 'Vazio: o nome da pasta.' },
        { key: 'editor', label: 'Editor', type: 'text', placeholder: 'C:\\...\\editor.exe', help: 'Vazio: VS Code.' },
      ] }],
      gamemode: ['Modo jogo', 'Pausa o Wallpaper Engine e abre o Discord. Pressione de novo para voltar.', { fields: [{ key: 'discord', label: 'Abrir o Discord ao ligar', type: 'check', default: true }] }],
    },
  },
  repos: {
    name: 'GitHub e GitLab', glyph: 'branch', color: '#A78BFA', description: 'Pull requests, merge requests, testes e contribuições.',
    actions: {
      github: ['GitHub', 'PRs abertos, revisões, testes e contribuições. Pressione para abrir o que precisa de você.', { help: 'Usa o login do GitHub CLI (gh auth login).' }],
      gitlab: ['GitLab', 'MRs abertos, revisões, testes e atividade. Pressione para abrir o que precisa de você.', { help: 'Usa o login do GitLab CLI (glab auth login).', fields: [{ key: 'host', label: 'Servidor', type: 'text', placeholder: 'gitlab.com', help: 'Vazio: gitlab.com. Para o da sua empresa ou faculdade, só o endereço, sem https://' }] }],
    },
  },
  steam: {
    name: 'Steam', glyph: 'pad', color: '#66C0F4', description: 'Amigos online e horas jogadas.',
    actions: { steam: ['Steam', 'Pressione os amigos para abrir a lista; as horas, para ver os jogos.', { help: 'Precisa de uma chave gratuita da Steam. Sem ela, pressione a tecla para guardar a sua.', fields: [VIEW([['friends', 'Amigos online'], ['hours', 'Horas jogadas']])] }] },
  },
  'f1-telemetry': {
    name: 'F1 25 ao vivo', glyph: 'flag', color: '#E5534B', description: 'A corrida do F1 25 nas teclas.',
    actions: { data: ['Dado da corrida', 'Um dado ao vivo por tecla.', { help: 'No jogo, ligue a telemetria UDP, na porta 20777. Veja docs/configurar.md.', fields: [VIEW([['gear', 'Marcha'], ['speed', 'Velocidade'], ['pos', 'Posição'], ['gap', 'Distância para o da frente'], ['lap', 'Volta atual'], ['last', 'Última volta'], ['tyre', 'Pneu'], ['wheels', 'Temperatura ou desgaste das rodas'], ['fuel', 'Combustível'], ['ers', 'Bateria (ERS)'], ['wing', 'Asa móvel (DRS)'], ['damage', 'Danos'], ['flag', 'Bandeira']])] }] },
  },
  'sound-output': {
    name: 'Saída de som', glyph: 'sound', color: '#6FBF73', description: 'Troca por onde o som do Windows sai.',
    actions: { output: ['Saída de som', 'Mostra a saída em uso. Pressione para trocar.', { help: 'Sem nada preenchido, cada toque passa para a próxima saída ligada.', fields: [
      { key: 'first', label: 'Primeira saída', type: 'text', help: 'O nome que a tecla mostra quando ela está em uso.' },
      { key: 'firstLabel', label: 'Nome curto da primeira', type: 'text', placeholder: 'CAIXA' },
      { key: 'second', label: 'Segunda saída', type: 'text' },
      { key: 'secondLabel', label: 'Nome curto da segunda', type: 'text', placeholder: 'FONE' },
    ] }] },
  },
  'nvidia-clip': {
    name: 'Clipe da NVIDIA', glyph: 'clip', color: '#6FBF73', description: 'Salva os últimos minutos do jogo.',
    actions: { clip: ['Salvar clipe', 'Salva os últimos minutos. Segure para ligar ou desligar o replay.', { help: 'Precisa do app da NVIDIA com o Replay instantâneo.' }] },
  },
  'discord-keys': {
    name: 'Discord', glyph: 'mic', color: '#6CB6FF', description: 'Liga e desliga o microfone e o som do Discord.',
    actions: { toggle: ['Microfone ou som', 'Pressione para trocar. Segure para corrigir só o desenho.', { help: 'O mesmo atalho precisa estar cadastrado no Discord.', fields: [
      { key: 'part', label: 'Esta tecla controla', type: 'select', options: [['mic', 'Microfone'], ['som', 'Som']] },
      { key: 'fkey', label: 'Atalho', type: 'select', options: [['', 'Padrão: F13 (microfone), F14 (som)'], ...Array.from({ length: 12 }, (_, i) => [String(13 + i), `F${13 + i}`])] },
    ] }] },
  },
  'asus-fans': {
    name: 'Ventoinhas ASUS', glyph: 'fan', color: '#6CB6FF', description: 'Troca o modo do Fan Xpert no Armoury Crate.',
    actions: { mode: ['Modo das ventoinhas', 'Abre o Armoury Crate, escolhe o modo e volta para onde você estava.', { help: 'Só para placas-mãe ASUS com Fan Xpert no Armoury Crate.', fields: [{ key: 'mode', label: 'Modo', type: 'select', default: 'standard', options: [['silent', 'Silencioso'], ['standard', 'Padrão'], ['turbo', 'Turbo'], ['full', 'Velocidade máxima']] }] }] },
  },
  'memory-game': {
    name: 'Jogo da memória', glyph: 'cards', color: '#EC6FA9', description: 'Ache os pares nas teclas.',
    actions: { card: ['Carta', 'Use de 4 a 12 teclas.', { help: 'Coloque um número par de teclas, de 4 a 12.' }] },
  },
};
const LIMITS_HELP = 'Os percentuais vêm de um mod do Claude Code ou de uma tarefa agendada. Veja docs/limites-do-plano.md.';

const svg = (size, body, back = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 20 20">${back}<g fill="#FFFFFF">${body}</g></svg>\n`;

const check = process.argv.includes('--check'); // only says what differs
let different = 0;

for (const [id, p] of Object.entries(PLUGINS)) {
  const uuid = `com.fejapa.${id}`;
  const dir = path.join(__dirname, '..', 'plugins', `${uuid}.sdPlugin`);
  const fields = {};
  const actions = Object.entries(p.actions).map(([kind, [name, tooltip, panel = {}]]) => {
    fields[kind] = p.limits && kind.startsWith('limit') ? { help: LIMITS_HELP } : { help: panel.help || tooltip, ...(panel.fields ? { fields: panel.fields } : {}) };
    return { Name: name, UUID: `${uuid}.${kind}`, Icon: 'imgs/action', Tooltip: tooltip, Controllers: ['Keypad'], UserTitleEnabled: false, States: [{ Image: 'imgs/key' }] };
  });
  const manifest = {
    Name: p.name, Version: VERSION, Author: AUTHOR, Description: p.description, UUID: uuid, Icon: 'imgs/plugin', Category: p.name, CategoryIcon: 'imgs/action',
    CodePath: 'bin/plugin.js', PropertyInspectorPath: 'ui/inspector.html', SDKVersion: 2, Software: { MinimumVersion: '8.0' }, OS: [{ Platform: 'windows', MinimumVersion: '10' }], Nodejs: { Version: '24', Debug: 'disabled' }, Actions: actions,
  };
  const put = (file, body) => {
    const old = fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file), 'utf8').replaceAll('\r\n', '\n') : '';
    if (old === body) return;
    different += 1;
    console.log(`${check ? 'differs' : 'written'}: ${uuid}/${file}`);
    if (check) return;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), body);
  };
  put('manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
  put('ui/fields.js', `'use strict';\n// Written by tools/build-manifests.js.\nwindow.FIELDS = ${JSON.stringify(fields, null, 2)};\n`);
  put('imgs/action.svg', svg(20, GLYPHS[p.glyph]));
  const back = `<rect width="20" height="20" fill="${p.color}"/>`;
  put('imgs/key.svg', svg(144, `<g transform="translate(4 4) scale(0.6)">${GLYPHS[p.glyph]}</g>`, back));
  put('imgs/plugin.svg', svg(144, `<g transform="translate(4 4) scale(0.6)">${GLYPHS[p.glyph]}</g>`, back));
}
if (!different) console.log('every manifest is up to date');
process.exit(check && different ? 1 : 0);
