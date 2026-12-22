# Privacy Policy — TabBoard

_Last updated: December 22, 2026 (widgets)_

TabBoard is a Chrome extension that replaces the New Tab page with boards of bookmarks. This policy explains what data the extension handles and where it goes.

## Summary

- TabBoard **does not collect, sell or share** any personal data.
- TabBoard **has no servers**. The developer never receives your data.
- Everything you create is stored **in your own browser**, and optionally synchronized through **your own Google account** using Chrome's built-in sync.

## Data the extension handles

| Data | Why | Where it is stored |
|---|---|---|
| Links you save (title and URL), pages, boards and their layout | Core functionality: show your boards on the New Tab page | `chrome.storage.local` on your device |
| Preferences (background, accent color, layout, privacy mode) | Remember your settings | `chrome.storage.local` on your device |
| Custom background image you upload | Show it as the New Tab background | `chrome.storage.local` on your device only (never synced) |
| Copy of your boards and preferences (compressed) | Synchronize between your devices | `chrome.storage.sync`, i.e. your Google account via Chrome Sync |

## Permissions

- **storage / unlimitedStorage**: save your boards locally and synchronize them with Chrome Sync.
- **activeTab**: when you press the Quick Save shortcut (Ctrl+B) or click the toolbar icon, read the **title and URL of the current tab only** to save it. The extension does not read your browsing history or other tabs.
- **favicon**: display website icons from Chrome's local favicon cache. No request is made to third-party services.
- **bookmarks** (optional, requested only when you click "Import bookmarks"): read your Chrome bookmarks once to copy them into boards.
- **alarms**: notify you (badge on the toolbar icon) when a Pomodoro timer ends, even if the New Tab is closed.
- **search**: let the search widget use the search engine you configured in Chrome.

## Third parties

TabBoard does not use analytics, advertising, tracking or remote code. Chrome Sync is provided by Google and governed by [Google's Privacy Policy](https://policies.google.com/privacy).

**Bitcoin price widget (optional).** Only if you add this widget, the extension requests public Bitcoin price data from the [CoinGecko API](https://www.coingecko.com/en/privacy) (`api.coingecko.com`) at most once every 5 minutes. The request contains only the chosen currency and period. No personal data, cookies or saved links are sent, but, as with any web request, CoinGecko can see your IP address. Prices are cached locally.

**Weather widget (optional).** When you search for a city, the name you type is sent to the [Open-Meteo](https://open-meteo.com/en/terms) geocoding service. The chosen city's coordinates are then used to request the forecast from `api.open-meteo.com`, at most every 30 minutes. Your browser location is never used.

**Currency widget (optional).** Requests exchange rates from [AwesomeAPI](https://docs.awesomeapi.com.br/) (`economia.awesomeapi.com.br`) at most every 5 minutes, sending only the chosen currency codes.

**Clock, calendar, notes, Pomodoro and search widgets.** They work locally. Notes are stored like your boards (local storage plus Chrome Sync). The search widget sends what you type only to the search engine you choose (by default, the search engine configured in Chrome, through the `chrome.search` API).

For every online widget, requests carry no cookies and no referrer, but the services can see your IP address. Responses are cached locally.

**Google apps widget (optional).** It contains links to Google services and shows their official icons, loaded from Google's own image server (`www.gstatic.com/images/branding/product/`). Browsers cache these images for up to a year, so they are normally downloaded only once. No personal data is sent with these requests (no referrer).

## Your control

- Export or restore all your data at any time (left bar, then Export/Restore backup).
- Uninstalling the extension deletes its local data. Synchronized data is removed by Chrome according to your Google account sync settings.

## Contact

Questions about this policy can be opened as an issue at https://github.com/Fabriciope/tabboard-extension/issues or sent through the support link on the extension's Chrome Web Store page.

---

# Política de Privacidade — TabBoard (Português)

O TabBoard **não coleta, vende nem compartilha** dados pessoais e **não possui servidores**. Os links, boards e preferências ficam salvos no seu navegador (`chrome.storage.local`) e, opcionalmente, são sincronizados pela **sua própria conta Google** através da sincronização nativa do Chrome (`chrome.storage.sync`). A imagem de fundo personalizada nunca sai do seu dispositivo.

A permissão `activeTab` só é usada quando você aciona o Quick Save (Ctrl+B ou clique no ícone), para ler o título e a URL da aba atual. A permissão `bookmarks` é opcional e só é pedida quando você clica em "Importar favoritos". Os ícones dos sites vêm do cache local do Chrome, sem requisições a terceiros. Não há analytics, anúncios, rastreamento nem código remoto.

O widget opcional de preço do Bitcoin consulta a API pública da CoinGecko (`api.coingecko.com`) no máximo a cada 5 minutos, enviando apenas a moeda e o período escolhidos. Como em qualquer requisição, a CoinGecko vê o seu endereço IP. Os widgets de clima (Open-Meteo: nome da cidade digitada e coordenadas, nunca a localização do navegador) e de cotações (AwesomeAPI: só os códigos das moedas) também consultam serviços públicos. Relógio, calendário, notas, Pomodoro e pesquisa funcionam localmente; a pesquisa envia o texto só ao buscador escolhido. O widget de apps do Google contém links e exibe os ícones oficiais, carregados do servidor de imagens do próprio Google (`www.gstatic.com`), normalmente uma única vez graças ao cache do navegador.

Você pode exportar ou restaurar seus dados a qualquer momento, e desinstalar a extensão remove os dados locais.
