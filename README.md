<p align="center"><img src="assets/logo-512.png" width="112" alt="TabBoard" /></p>

# TabBoard

Gerenciador visual de favoritos que substitui a **Nova Aba** do Chrome: boards e widgets arrastáveis, várias páginas, Quick Save com `Ctrl+B`, fundos personalizados e sincronização entre dispositivos pela conta Google.

Extensão **Manifest V3**, feita com React 19, TypeScript, Tailwind CSS v4 e dnd-kit. Funciona offline e não tem servidores.

![TabBoard](store-assets/screenshot-1-boards.png)

## Funcionalidades

| Recurso | Como usar |
|---|---|
| Quick Save | **Ctrl+B** (Mac: Cmd+B) ou clique no ícone. O badge mostra ✓ salvo, = já existia ou × página não salvável |
| Destino do Quick Save | ★ no cabeçalho do board |
| Novo board ou widget | Botão redondo **+**: boards (links ou ícones) e 9 widgets |
| Widget do Bitcoin | Preço atual, variação e gráfico (24h, 7d, 30d) em BRL, USD ou EUR. Passe o mouse para ver cada ponto. Dados da CoinGecko, atualizados a cada 5 min |
| Widget do Google | Gmail, Drive, Docs, Agenda, Meet… A engrenagem escolhe quais apps aparecem |
| Relógio, Calendário | Hora, data e segundo fuso; mês atual com navegação. Offline |
| Clima | Busque a cidade (sem usar a localização do navegador); agora e 5 dias (Open-Meteo) |
| Cotações | Moedas em reais com variação do dia (AwesomeAPI) |
| Notas | Salva sozinho e sincroniza entre dispositivos |
| Pomodoro | Foco e pausa configuráveis; aviso sonoro e badge "!" no ícone ao terminar, mesmo com a aba fechada |
| Pesquisa | Barra fixa centralizada abaixo das abas (uma por página). Usa o buscador padrão do Chrome ou Google, DuckDuckGo, Bing, Brave; o ✕ remove |
| Boards | Duplo clique no título renomeia, a bolinha muda a cor, ▾ recolhe, o ícone de grade alterna lista e ícones |
| Links | "+ Adicionar link" ou arraste um link da barra de endereços para o board. No widget, o botão direito edita |
| Drag-and-drop | Links entre boards e para outra página (solte na aba). Boards se movem pelo cabeçalho |
| Layouts | Botão de layout na barra direita: **laterais**, **grade** ou **livre**. No livre, posicione e redimensione (alça no canto) |
| Páginas | "+" cria, duplo clique renomeia, **Alt+1…9** alterna |
| Busca | **/** abre a busca. ↑/↓ navegam, Enter abre, Ctrl+Enter abre em nova aba |
| Aparência | 6 fundos prontos ou sua imagem. A cor de destaque é automática ou escolhida por você |
| Privacidade | **Alt+P** borra títulos e ícones |
| Importar favoritos | Barra esquerda (pede a permissão `bookmarks` só nesse momento) |
| Backup | Barra esquerda para exportar JSON. Restaurar fica em Preferências |
| Sincronização | Automática via Chrome Sync. O ícone de nuvem sincroniza na hora |

## Desenvolvimento

Requisitos: Node 22.18+ e Google Chrome.

```bash
npm install
npm run dev          # UI em http://localhost:5173/newtab.html (localStorage, sem APIs do Chrome)
npm run build        # dist/ para carregar sem compactação (inclui "key": ID fixo)
```

Para carregar no Chrome, abra `chrome://extensions`, ative o **Modo do desenvolvedor**, clique em **Carregar sem compactação** e selecione `dist/`. Depois de cada build, clique em ↻ no card da extensão.

| Script | O que faz |
|---|---|
| `npm run dev` | Servidor Vite com hot reload da Nova Aba |
| `npm run build` | Build de desenvolvimento, com `key` no manifest (ID `mjaeiajpbelemnhdmabdpbgkjkgakgfl`) |
| `npm run package` | Roda os testes, faz o build de produção **sem `key`** e gera `release/tabboard-<versão>.zip` |
| `npm run assets` | Gera ícones (`public/icons`) e imagens da loja (`store-assets/`) com o Chrome headless |
| `npm test` | Tipos + testes de segurança + verificação de CSP no Chrome headless |
| `npm run test:security` | Testes de validação, backup e sync contra entradas maliciosas |
| `npm run typecheck` | Verificação de tipos |

A versão da extensão vem do `package.json`. O manifest é gerado por [`manifest.config.ts`](manifest.config.ts).

## Publicar na Chrome Web Store

1. Atualize `version` no `package.json`.
2. Rode `npm run package` e envie `release/tabboard-<versão>.zip` no [Developer Dashboard](https://chrome.google.com/webstore/devconsole).
3. Preencha a ficha com os textos, imagens e justificativas de [`docs/STORE-LISTING.md`](docs/STORE-LISTING.md).
4. Política de privacidade: https://github.com/Fabriciope/tabboard-extension/blob/main/PRIVACY.md

**ID da extensão:** a Web Store atribui um ID próprio, diferente do ID de desenvolvimento. Os dados (inclusive os sincronizados) ficam associados ao ID. Para migrar de uma instalação local para a versão da loja, use **Exportar backup** na versão local e **Restaurar backup** na versão da loja.

## Sincronização

- Usa `chrome.storage.sync`. Exige Chrome logado com **Extensões** ativado em Configurações → Você e o Google → Sincronização.
- Merge por item: a edição mais recente vence, e exclusões propagam. Cabem cerca de 3.000 links (limite de 100 KB do Chrome Sync, com compressão).
- Não sincroniza a imagem de fundo própria nem a página aberta em cada dispositivo.

Detalhes em [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Segurança: [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md).

## Dicas

- **Rodapé "Customize Chrome" na Nova Aba:** é adicionado pelo próprio Chrome (138+) e a extensão não consegue removê-lo. Para esconder, clique com o botão direito nele e escolha **Ocultar rodapé**.
- **Foco ao abrir a Nova Aba:** com a barra de pesquisa ativa, o cursor vai para ela. O Chrome sempre dá o foco à barra de endereço em Novas Abas de extensão; para contornar, a aba é trocada por uma nova já com a página, e a barra de endereço passa a mostrar `chrome-extension://…/newtab.html?focus`. Desligue em Preferências → *Focar a pesquisa ao abrir* se preferir digitar na barra de endereço.
- **Ctrl+B não responde:** outro app ou extensão pode estar usando o atalho. Ajuste em `chrome://extensions/shortcuts`.

## Estrutura

```
assets/                 logo (icon.svg = fonte, logo-512.png) · identidade em docs/BRAND.md
docs/                    arquitetura e material da Web Store
manifest.config.ts       fonte do manifest.json
public/icons/            ícones gerados
scripts/                 assets.mjs (imagens) · package.mjs (zip)
src/background/          service worker (Quick Save, sync)
src/shared/              dados: types, storage, repo, sync, bookmarks
src/newtab/              interface da Nova Aba
store-assets/            capturas e banners da loja
```

## Licença

[MIT](LICENSE) © 2026 Fabriciope
