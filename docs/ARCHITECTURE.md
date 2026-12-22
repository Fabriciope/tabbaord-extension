# Arquitetura

## Visão geral

```
┌────────────── Nova Aba (React) ──────────────┐      ┌──── Service worker ────┐
│ useStore ← chrome.storage.onChanged          │      │ Ctrl+B / clique ícone  │
│ App (dnd-kit) · Rails · SearchPalette        │      │  → quickSave()         │
│        │ escreve via repo.ts                 │      │ sync (debounce 3 s)    │
└────────┼─────────────────────────────────────┘      └──────────┬─────────────┘
         ▼                                                        ▼
   chrome.storage.local  ◄──── merge LWW por entidade ────►  chrome.storage.sync
   (fonte da verdade)                                        (conta Google)
```

- **Local-first:** `chrome.storage.local` é a fonte da verdade. Toda escrita passa por `src/shared/repo.ts`.
- **Reativo:** a Nova Aba escuta `chrome.storage.onChanged`, então um Ctrl+B, outra aba ou outro dispositivo atualizam a tela sem recarregar.
- **Fora da extensão** (`npm run dev`), `src/shared/storage.ts` usa `localStorage` com a mesma interface.

## Modelo de dados

Cada entidade fica numa chave própria, para que service worker e UI nunca sobrescrevam o estado inteiro.

| Chave | Conteúdo |
|---|---|
| `meta` | `{ schemaVersion, deviceId }` |
| `settings` | `lastPageId` (local), `quickSaveBoardId`, `privacy`, `openInNewTab`, `wallpaper`, `accent`, `layout`, `updatedAt` |
| `wallpaper` | Imagem de fundo própria `{ dataUrl, accent }` (nunca sincroniza) |
| `syncStatus` | Último resultado da sincronização |
| `p:<id>` | Página `{ title, order }` |
| `b:<id>` | Board `{ pageId, title, color, collapsed, view: 'list'│'icons', pos?: {x,y} (0–1), size?: {w,h} (px), order }` |
| `c:<id>` | Card `{ boardId, title, url, note, order }` |

Todas as entidades têm `createdAt`, `updatedAt` e `deletedAt`. Excluir grava um tombstone (`deletedAt`), que é podado depois de 30 dias.

- **Ordem:** ordenação fracionária (`order` = média dos vizinhos), assim mover um item grava só esse item.
- **Seed:** a página Home e o board Inbox usam IDs fixos e `updatedAt = 0`. Um dispositivo novo nunca duplica nem sobrescreve dados já sincronizados.

## Sincronização (`src/shared/sync.ts`)

1. Lê o estado local e o remoto.
2. Merge por chave: vence o maior `updatedAt`. Preferências usam o `updatedAt` de `settings`, e `lastPageId` nunca sincroniza.
3. Grava localmente o que veio de fora e poda tombstones antigos.
4. Serializa em JSON canônico (chaves ordenadas), comprime com gzip e codifica em base64.
5. Compara o hash com o remoto e só regrava se mudou. O texto é dividido em blocos `c0…cN` de 8 KB, mais um `m` com os metadados.

O limite do `chrome.storage.sync` é de 100 KB, o que dá cerca de 3.000 links. Acima disso o status fica "quota".

## Foco ao abrir

`src/newtab/focus.ts`: o Chrome sempre entrega o foco à barra de endereço em Novas Abas de extensão. Com a barra de pesquisa ativa e `settings.focusSearch`, a página cria uma aba nova no mesmo lugar já com `newtab.html?focus` (`chrome.tabs.create`) e fecha a original (`chrome.tabs.remove`), sem permissão extra: em abas criadas com URL o Chrome foca o conteúdo (confirmado no Chrome instalado). Reabrir na mesma aba (`chrome.tabs.update`) foi testado e não move o foco. Só acontece quando `document.hasFocus()` é falso, para não repetir em recargas.

## Validação (fronteiras de confiança)

`src/shared/validate.ts` centraliza as regras, e todo dado de fora passa por elas:

| Entrada | Onde é validada |
|---|---|
| URL digitada ou solta no board | `normalizeUrl` usa `safeUrl` (só http, https, ftp e file, sem credenciais, até 4096 caracteres) |
| Título e URL da aba (Quick Save) | `quickSave` usa `safeUrl` e `cleanText` |
| Favoritos importados | `bookmarks.ts` usa `safeUrl`, `cleanText` e `sanitizeEntity` |
| Arquivo de backup | `parseBackup`, que valida tudo **antes** de apagar qualquer dado |
| Payload do `chrome.storage.sync` | `sanitizePayload` / `sanitizeKeyedEntity`, com teto de 32 MB descomprimido |
| Leitura do storage local | `applyChange` (entidades e preferências são revalidadas a cada leitura) |
| Escrita | `put()` recusa entidade inválida |
| CSS (cor e fundo) | `isHexColor` / `isSafeImageDataUrl` antes de `setProperty` / `url()` |

## Permissões

| Permissão | Uso |
|---|---|
| `storage`, `unlimitedStorage` | Dados locais e Chrome Sync |
| `activeTab` | Ler título e URL da aba atual no Quick Save (concedida pelo atalho ou clique) |
| `favicon` | `chrome-extension://<id>/_favicon/?pageUrl=…`, a partir do cache local do Chrome |
| `bookmarks` (opcional) | Importação, pedida em tempo de execução |

Sem `host_permissions`, sem content scripts, sem código remoto. Rede (só widgets opcionais): CoinGecko (Bitcoin, cache 5 min), Open-Meteo (clima 30 min, geocodificação), AwesomeAPI (cotações 5 min) via `fetchJson` com allowlist de host em `src/newtab/widgets/remote.ts`, e imagens de `https://www.gstatic.com/images/branding/product/` (ícones do Google). Caches em chaves `cache:*` (não sincronizam).

## Widgets

Um widget é um board com `widget: <tipo>` e `config` validada por `sanitizeWidgetConfig` (`src/shared/widgets.ts`). O registro em `src/newtab/widgets/registry.tsx` liga cada tipo ao componente. Tipos: `clock`, `search`, `weather`, `calendar`, `notes`, `pomodoro`, `fx`, `bitcoin`, `google`. Widgets não recebem cards. O Pomodoro guarda `endsAt` na config; o service worker agenda `chrome.alarms` a partir do storage e mostra um badge "!" ao terminar. Alterações de config usam `updateWidgetConfig` (fila + compare-and-set opcional). CSP explícita (`script-src 'self'`, `object-src 'none'`, `img-src 'self' data:`, `connect-src 'self'`…); sem `onMessageExternal` e sem `externally_connectable` (nenhuma página web pode se conectar).

## Estrutura

```
manifest.config.ts       fonte do manifest (gerado no build; `key` só fora do modo store)
dev-key.txt              chave pública que fixa o ID nas instalações locais
assets/icon.svg          fonte do ícone
scripts/assets.mjs       gera ícones, banners e capturas (Chrome headless)
scripts/package.mjs      empacota dist/ em release/*.zip
src/
  background/index.ts    service worker: Quick Save, sync, mensagens
  shared/                types, storage, repo, sync, bookmarks, order, ids
  newtab/                App, useStore, theme, favicon, components/
```
