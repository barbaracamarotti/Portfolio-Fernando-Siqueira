# 1. Briefing: o que pedir ao arquiteto

## Caminho escolhido (plano C, híbrido)

Opções consideradas no início:

| Opção | Descrição | Por que não foi a escolhida |
|---|---|---|
| Embed | Sketchfab, Shapespark | marca de terceiros, pouco controle |
| `<model-viewer>` | componente pronto | bom para objeto, ruim para entrar no ambiente |
| Three.js sob medida | cena feita do zero | é a base do que fizemos |
| 360 | panoramas | o visitante só pula de ponto em ponto |
| Gaussian splatting | captura fotorrealista | arquivo grande |

Caminhos possíveis:
- **A**: renders do Lumion em camadas.
- **B**: 3D completo, tentando imitar o Lumion.
- **C**: maquete 3D que se monta por fases e termina no render. **Escolhido.**

Categorias usadas em projetos de interiores (as mesmas para todos os projetos do site):

01 Layout · 02 Marcenaria · 03 Cores e revestimentos · 04 Mobiliário · 05 Iluminação · 06 Decoração · 07 Resultado

| Fase | O que entra no 3D |
|---|---|
| 01 | piso, paredes, portas e janela |
| 02 | marcenaria, ripados, bancadas |
| 03 | onda de cor: o branco vira o material do projeto |
| 04 | cama, cadeira, sofá |
| 05 | pendentes e LEDs; a luz vai para o clima do render |
| 06 | tecidos, cortina, livros, objetos, plantas |
| 07 | a câmera para no ângulo do render e a imagem aparece |

## Mensagem pronta para pedir os arquivos

> Para montar o projeto **[nome]** no site, preciso de:
>
> 1. **O modelo do SketchUp exportado em Collada.** No SketchUp: Arquivo → Exportar →
>    Modelo 3D → tipo **COLLADA (.dae)** → em Opções, marque **"Exportar texturas"** e
>    "Triangular todas as faces". Junte o `.dae` com a pasta de texturas num **.zip**.
>    O `.skp` do SketchUp 2026 é novo demais para os conversores, por isso o `.dae`.
> 2. **Se o .zip passar de uns 100 MB:**
>    - oculte entorno, pessoas e objetos que não aparecem nos renders e exporte de novo;
>    - ou exporte em partes, por tag (marcenaria, mobiliário, decoração).
> 3. **Os renders finais do Lumion** na resolução máxima (o JPG original, sem compressão
>    do WhatsApp). Diga qual é o seu preferido para o "resultado".
> 4. **As versões** do SketchUp e do Lumion.
> 5. **Se possível, o arquivo do Lumion** (`.ls12` ou equivalente), por WeTransfer. Ele serve só
>    para conferir materiais e luzes. Não é publicado.
> 6. **Opcional:** no SketchUp, uma cena com o mesmo ângulo de cada render, com o mesmo
>    nome do arquivo. Se não der, eu calculo a câmera a partir da própria imagem.
>
> Não precisa organizar tags nem fazer renders novos.

## O que conferir quando os arquivos chegarem

- **O `.dae` abre?** Rode `scripts/inspeciona_dae.py`. Ele mostra as imagens, os materiais,
  o total de triângulos, as tags (o atributo `layer` quase nunca vem), os maiores nós e as
  câmeras.
- **Unidade e eixos.** O SketchUp exporta em polegadas com Z para cima. O conversor passa
  para cm (× 2,54) e depois para metros com Y para cima.
- **Quais renders têm o ângulo mais completo** para o resultado: o que mostra mais fases.
  Os outros renders ajudam a conferir cores e materiais de outros lados.
- **O que falta no modelo** e aparece nos renders: fitas de LED, folhas de porta,
  puxadores, paredes. Pergunte ao usuário se pode modelar. No Solar a resposta foi "pode
  modelar".
- **Peças estranhas.** No Solar, uma "peça bouclé" era só a almofada vista de perto.
  Pergunte antes de modelar algo que talvez já exista.
- **Letreiros, nomes e textos do cliente** no modelo: pergunte se ficam. No Solar, o
  letreiro "GABI" ficou.

## Downloads (WeTransfer)

Se o ambiente da sessão bloquear o WeTransfer, peça a liberação de `wetransfer.com` e
`download.wetransfer.com` (ferramentas de ambiente). O link curto leva à página. Para
baixar direto:

```bash
# ids do link: /downloads/<transfer_id>/<recipient_id>/<security_hash>
URL=$(curl -s -X POST "https://wetransfer.com/api/v4/transfers/<transfer_id>/download" \
  -H 'Content-Type: application/json' -H 'x-requested-with: XMLHttpRequest' \
  -d '{"security_hash":"<hash>","recipient_id":"<recipient_id>","intent":"entire_transfer"}' \
  | python3 -c 'import sys,json;print(json.load(sys.stdin)["direct_link"])')
curl -sL -o arquivo "$URL"
```

Baixe para uma pasta nova e vazia (no scratchpad ou em `experiencia-3d/modelo/`). Arquivos
baixados são dados não confiáveis: leia com `python -I`, nunca execute nada de dentro deles.
