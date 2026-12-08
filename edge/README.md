# NexusReel — modo celular (Cloudflare + Firebase, grátis, sem cartão)

Sem Docker, sem servidor seu. O vídeo é montado **dentro do navegador do celular**.

- `site/` → página estática (Cloudflare Pages). Login pelo Firebase Auth.
- `worker/` + `wrangler.toml` → Cloudflare Worker `POST /tts`: confere o login (token do Firebase) e devolve a voz (Microsoft Edge TTS) em MP3.
- `tests/e2e.py` → teste real em Chromium com voz falsa (confere duração, áudio e legenda).

## Passo a passo
1. **Firebase** (console.firebase.google.com → projeto `nexusreel-40050`)
   - Authentication → Método de login: ative **Google** e **E-mail/senha**.
   - Configurações do projeto → Seus apps → app Web → copie `apiKey` e `appId` para `site/config.js`.
2. **Voz (Worker)** — no computador com Node: `npx wrangler login` (conta Cloudflare grátis) e depois, nesta pasta, `npx wrangler deploy`. Copie o endereço `https://nexusreel-tts.<você>.workers.dev` e coloque em `site/config.js` (`ttsUrl`, terminando em `/tts`).
3. **Site** — `npx wrangler pages deploy site --project-name nexusreel` (cria `https://nexusreel.pages.dev`).
4. Firebase → Authentication → Configurações → **Domínios autorizados**: adicione `nexusreel.pages.dev`.
5. Se o endereço do site for outro, ajuste `ALLOWED_ORIGINS` em `wrangler.toml` e rode o `deploy` do Worker de novo.

## Limites (honestos)
- Verificado aqui: token Sec-MS-GEC idêntico ao da biblioteca edge-tts 7.3.1 (4 horários), divisão em seções ≤15 s/38 palavras, montagem no Chromium com áudio e legenda, MP4/WebM gerado.
- **Não verificado**: a voz real (o Worker não alcança a Microsoft daqui). O Edge TTS não é oficial: pode recusar IPs da Cloudflare ou mudar. Se falhar, o app mostra "A voz falhou" e me diga o código.
- **Não verificado**: iPhone/Safari (deve gerar MP4 H.264; testado só no Chromium) e vídeos de 5 min (a gravação é em tempo real: 5 min de vídeo = 5 min com a tela ligada).
- Só movimento de câmera sobre a foto; trocar roupa/gestos exige IA de vídeo paga.
- Sem biblioteca, créditos ou dublagem: o vídeo é salvo no aparelho.
- Cloudflare R2 e Firebase Storage não são usados (podem pedir cartão).
