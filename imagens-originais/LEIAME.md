# Imagens originais (backup)

Cópia, com o mesmo caminho de `public/`, das imagens que foram recomprimidas no lugar em 02/12/2026 (branch `perf/otimizacao-imagens`). O nome, o formato e o endereço continuam os mesmos.

| Arquivo | Antes | Depois |
|---|---|---|
| `legado/img/plu.jpg` | 3000×4000, 5,8 MB | 1440×1920, JPG q80, 547 kB |
| `legado/img/flu.jpg` | 3000×4000, 6,9 MB | 1440×1920, JPG q80, 757 kB |
| `legado/img/monitoramento/Pluvimetrica.png` | 929 kB | mesmas dimensões, PNG com paleta, 278 kB |
| `legado/img/monitoramento/Fluviomerica.png` | 1,5 MB | mesmas dimensões, PNG com paleta, 413 kB |
| `legado/img/monitoramento/Piziometrica.png` | 1,9 MB | mesmas dimensões, PNG com paleta, 519 kB |
| `legado/img/sibh.png` | 518 kB | mesmas dimensões, PNG com paleta, 168 kB |
| `legado/img/protocolo_escassez.png` | 348 kB | mesmas dimensões, PNG com paleta, 149 kB |

Para voltar um arquivo, copie-o daqui para o mesmo caminho em `public/`.

Esta pasta não entra na imagem Docker (`.dockerignore`) e não é servida pelo site. Os arquivos são idênticos aos que já estão no histórico do git, então versioná-los não aumenta o repositório.
