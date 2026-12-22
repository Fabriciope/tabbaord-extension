# Chrome Web Store — material da listagem

Tudo o que o Developer Dashboard pede, pronto para copiar.

## Pacote

```bash
npm run package        # gera release/tabboard-<versão>.zip (manifest sem "key")
```

## Ficha da loja (Store listing)

**Nome:** TabBoard

**Resumo** (máx. 132 caracteres, vem do manifest):
> Organize seus favoritos em boards e widgets arrastáveis na Nova Aba, com fundos personalizados e sincronização.

**Categoria:** Produtividade (Productivity → Tools)

**Idioma:** Português (Brasil)

**Descrição detalhada:**

```
TabBoard transforma a Nova Aba do Chrome em um painel visual para os seus links.

★ Boards e widgets
• Agrupe links em boards com título, cor e contador
• Widgets de ícones: só a logo dos sites, como na barra de favoritos
• Arraste e solte links entre boards e entre páginas

★ Layout do seu jeito
• Três layouts: laterais (centro livre para o fundo), grade ou livre
• No layout livre, posicione e redimensione cada widget onde quiser
• Várias páginas (Trabalho, Estudos, Lazer...) com atalhos Alt+1…9

★ Salve em um segundo
• Ctrl+B (Cmd+B no Mac) salva a aba atual no board escolhido
• Arraste um link da barra de endereços direto para um board
• Importe seus favoritos do Chrome (cada pasta vira um board)

★ Widgets
• Relógio com data e segundo fuso horário
• Clima atual e previsão de 5 dias
• Cotações do dólar, euro e outras moedas em reais
• Preço do Bitcoin com gráfico (24h, 7d, 30d)
• Calendário do mês
• Notas rápidas que sincronizam
• Pomodoro com aviso ao terminar
• Barra de pesquisa no seu buscador padrão
• Lançador dos apps do Google (Gmail, Drive, Docs, Agenda, Meet…)

★ Bonito e discreto
• Fundos prontos ou a sua própria imagem
• Cor de destaque extraída automaticamente do fundo
• Boards de vidro fosco
• Modo privacidade (Alt+P) borra títulos e ícones

★ Seus dados são seus
• Sem contas, sem servidores, sem anúncios, sem rastreamento
• Sincronização entre dispositivos pela sua própria conta Google (Chrome Sync)
• Backup e restauração em JSON a qualquer momento

Busca instantânea com "/" em todos os seus links.
```

## Imagens

Geradas por `npm run assets` em `store-assets/`:

| Campo | Arquivo | Tamanho |
|---|---|---|
| Ícone da loja | `public/icons/icon-128.png` | 128×128 |
| Capturas de tela (1 a 5) | `screenshot-1-boards.png` … `screenshot-4-appearance.png` | 1280×800 |
| Bloco promocional pequeno | `promo-small-440x280.png` | 440×280 |
| Bloco promocional grande (opcional) | `promo-marquee-1400x560.png` | 1400×560 |

## Práticas de privacidade (Privacy practices)

**Finalidade única (Single purpose):**
> Substituir a página Nova Aba por um painel para organizar e abrir links favoritos em boards e widgets.

**Justificativa das permissões:**

| Permissão | Justificativa |
|---|---|
| `storage` | Salvar localmente os boards, links e preferências do usuário e sincronizá-los entre dispositivos via chrome.storage.sync. |
| `unlimitedStorage` | Usuários com muitos links e uma imagem de fundo personalizada podem ultrapassar o limite padrão de 10 MB do armazenamento local. |
| `activeTab` | Ao pressionar o atalho Quick Save (Ctrl+B) ou clicar no ícone, ler o título e a URL da aba atual para salvá-la. Nenhuma outra aba é acessada. |
| `favicon` | Exibir o ícone de cada site salvo a partir do cache local de favicons do Chrome, sem requisições a serviços externos. |
| `alarms` | Avisar (badge no ícone) quando o timer do widget Pomodoro termina, mesmo com a Nova Aba fechada. |
| `search` | Widget de pesquisa: enviar a busca ao buscador padrão configurado pelo usuário no Chrome (`chrome.search.query`), sem alterar o buscador. |
| `bookmarks` (opcional) | Solicitada apenas quando o usuário clica em "Importar favoritos", para copiar uma vez os favoritos do Chrome para boards. |
| Substituição da Nova Aba (`chrome_url_overrides`) | É a função principal da extensão. |

**Código remoto:** Não, não uso código remoto. Todo o JavaScript está no pacote.

**Uso de dados:** marque que a extensão **não coleta** nenhuma das categorias de dados listadas. O widget opcional do Bitcoin consulta preços públicos na CoinGecko, mas não envia nenhum dado do usuário.

**Justificativa de rede (se a revisão perguntar):** só widgets opcionais, sem `host_permissions`. CSP `connect-src`: `https://api.coingecko.com` (Bitcoin), `https://api.open-meteo.com` e `https://geocoding-api.open-meteo.com` (clima), `https://economia.awesomeapi.com.br` (cotações); e imagens de `https://www.gstatic.com/images/branding/product/` (CSP `img-src`), os ícones oficiais dos apps no widget opcional do Google. Não usa `host_permissions`. Os dados ficam no navegador do usuário e, quando ele usa a sincronização, na conta Google dele via Chrome Sync. O desenvolvedor não recebe nenhum dado.

Marque também as três declarações: não vender dados a terceiros, não usar para fins não relacionados à finalidade única, não usar para avaliar crédito.

**URL da política de privacidade:** https://github.com/Fabriciope/tabboard-extension/blob/main/PRIVACY.md

**Site / Suporte:** https://github.com/Fabriciope/tabboard-extension (issues para suporte)

## Antes de enviar

- [ ] `npm run package` sem erros
- [ ] Testar o `.zip` descompactado em `chrome://extensions` → Carregar sem compactação
- [ ] `PRIVACY.md` enviado ao GitHub (a URL acima precisa abrir sem login)
- [ ] Conta de desenvolvedor da Chrome Web Store (taxa única de US$ 5)
- [ ] Preencher Ficha, Privacidade e Distribuição (público, países)
