# 13. Testes, build, prévia e commit

## Servidor de desenvolvimento

```bash
cd experiencia-3d
npm install
nohup npx vite --host 127.0.0.1 --port 5173 > "$SCRATCH/vite.log" 2>&1 &
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:5173/     # 200
```

O servidor cai de vez em quando (`ERR_CONNECTION_REFUSED` no Playwright). É só subir de novo.

## Playwright sem GPU

- O Chromium e o Playwright já vêm instalados na sessão em nuvem: `require('playwright')`
  funciona de qualquer pasta. **Não rode `playwright install`.**
- WebGL via SwiftShader:
  `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
- **É lento**:
  - espere de 10 a 15 s depois de mudar fase ou luz;
  - viewport de 1000 × 640 para fluxos com clique;
  - tempos de espera de 150 a 240 s;
  - o amortecimento e as transições contam quadros, então o tempo de relógio varia.
- Não edite `src/` durante um teste: o HMR recarrega a página.
- Elementos que se mexem (a lâmpada balançando) dão "element is not stable": clique ou toque
  por coordenada.
- Screenshot de elemento também espera estabilidade. Por isso o `foto.cjs` recorta pela
  caixa do elemento (`ELEMENTO='.palco'`).
- Fotos que só você vai olhar: `deviceScaleFactor: 1`. Fotos para o usuário: 2.

## Scripts de teste (`../scripts/`)

| Script | O que confere |
|---|---|
| `foto.cjs <url> <saida> [js] [espera] [w] [h]` | foto de qualquer estado (`__solar.*`, `__apto505.*`; `CARTAO=<id>` espera o card certo), da página inteira ou de um elemento |
| `luz.sh <nome> "<js>"` | foto na pose do render, tabela por região e lado a lado (ver `calibracao.md`) |
| `abertura.cjs <url> <cenário> [pasta] [cel]` | a abertura em vídeo: `inteiro`, `meio` (toque no meio do vídeo), `cedo` (clique antes de o 3D estar pronto), `recusa` (autoplay recusado), `semvideo`, `reduzido`, `tema` e `trava` (prende a página por 8 s e filma a tela: as fases têm de seguir o vídeo); rode os cenários em paralelo, dois a dois |
| `fluxo_pagina.cjs [url] [pasta]` | página do projeto: o vídeo chega ao render e a maquete assume, tirar a 05 esconde o render, botão de cômodo, galeria, visor (seta, Esc, foco), "Ver na maquete" (rode uma vez por projeto) |
| `celular_tema.cjs [url] [pasta] [página]` | iPhone 13 (maquete e barra das fases cabendo, galeria), tema escuro pela lâmpada da página inicial, mantido depois de recarregar e na página do projeto, e o globo (`.luz`) voltando ao claro |

Com `?debug` a página começa com a maquete montada (sem a demonstração) e expõe
`window.__<id>`; sem ele, o vídeo da abertura mostra a montagem e a maquete assume no fim. No celular, o esperado é a
barra das fases com cerca de 93 px e o palco ocupando o resto da tela.

Resultado esperado do `fluxo_pagina.cjs` (505 e Solar):
- "montou sozinha até o render" com a contagem "7 de 7";
- sem a 05, o render some ("6 de 7");
- o botão de cômodo fica com `aria-pressed=true`;
- o visor abre na foto clicada ("02 / 15"), a seta avança ("03 / 15"), o Esc fecha e o
  foco volta para a foto;
- "Ver na maquete" deixa o topo da maquete perto de 0 px;
- nenhum erro na página.

Depois de mudar luz pelo console, chame `__<id>.recaptura()`: os cômodos só são
fotografados de novo quando a montagem muda (`luz.sh` e `lote.cjs` já chamam).

## Build

```bash
cd experiencia-3d
npx vite build                 # dist/ (estático; base './')
node ferramentas/previa.mjs    # dist-previa/: o .glb embutido em base64 num .js
```

O servidor de artefatos **não serve `.glb`**. O `previa.mjs`:
- copia `dist` para `dist-previa`;
- grava um `modelos/<arquivo>-glb.js` por modelo (`solar-glb.js` com `window.__solarGLB`, `505-glb.js` com `window.__apto505GLB`; a tabela é `MODELOS`);
- apaga o `.glb`;
- põe o `<script>` antes do módulo.

O `experiencia.js` usa o base64 quando ele existe (`P.glbGlobal`).

## Publicar a prévia (artefato)

1. Antes da primeira publicação da sessão, leia o `guide` do servidor de artefatos (tópico
   `pages`).
2. Liste os arquivos reais. **O nome do JS e do CSS muda a cada build.**
   ```bash
   find dist-previa -type f | sort
   ```
3. `get_artifact` (slug do artefato) devolve a versão atual e o modo de leitura.
4. `publish_files` com:
   - `slug`, `base_version` (a versão viva);
   - **`mode: "replace"`**, para os arquivos com o nome antigo saírem;
   - cada arquivo com `as` (o caminho servido, ex.: `assets/index-XXXX.js`) e `path` (o
     caminho absoluto no disco): `index.html`, `assets/*.js`, `assets/*.css`,
     `modelos/<projeto>-glb.js`, `renders/**/*.webp` e todos os `texturas/*.webp`;
   - se o artefato for público, `shared_live: "public"` e `artifact_title` com o título
     atual. Sem isso, o servidor responde 422.
5. Dê ao usuário o link do artefato.

O artefato do site (página inicial + Solar) se chama "Fernando Siqueira | Arquitetura e
interiores". O slug fica no histórico da sessão. Confira com `list_artifacts` se precisar.

## Commit e push

- Antes do commit, confira com `git status` que **não** entram:
  - `.dae`, `.skp`, `.ls12`;
  - `modelo/`, `dist/`, `dist-previa/`;
  - texturas de terceiros, fotos de teste.

  O `.gitignore` de `experiencia-3d/` já cobre `modelo/`, `dist/` e `dist-previa/`.
- Entram: o código, `public/modelos/<projeto>.glb` (o arquivo leve gerado),
  `public/texturas/*.webp` (procedurais), `public/renders/**/*.webp` (renders do escritório) e o
  README atualizado.
- Mensagem em português, curta, dizendo o que mudou para quem vê o site. Use as linhas de
  atribuição que a sessão indicar e nada de identificador de modelo.
- `git push -u origin <ramo da sessão>`. Se der erro de rede, tente de novo até 4 vezes.
  Pull request só se pedirem.
- Atualize o `experiencia-3d/README.md`: o que mudou, os números (triângulos, MB) e os
  ajustes rápidos.
