# Where the fonts of the text feature come from

All of them are under the SIL Open Font License 1.1: they may be used, changed and passed on, also in something that is sold, as long as the copyright notice and the licence go with them (`site/licenses.txt`) and a changed one does not carry a name that its makers keep for themselves.
So the files in `site/type/` are called `Darkroom …` inside. They are cut down: fewer characters, no hints, one weight, the Latin ones a little larger where they stand beside Chinese, and the forms for writing from top to bottom have an address of their own (`columns()` in `build.py`). The handwriting is drawn anew, with fewer points and without the stray hairlines that some 80 of its characters have (`refit.py`).

`build.py <folder>` wants the files in these places under `<folder>`. Each address below names one fixed state (commit) of its source.

## Bodoni Moda 2.005

- used for: didone, italic, heavy (Latin)
- home: https://github.com/indestructible-type/Bodoni
- Copyright 2020 The Bodoni Moda Project Authors
- `latin/bodonimoda/BodoniModa-opsz-wght.ttf`, 162,104 bytes, sha256 `550f5e34ee0a828d7941b1fe9bc58b34e5260d3f33a61532e6d0a0114e79a5cf`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bodonimoda/BodoniModa%5Bopsz%2Cwght%5D.ttf
- `latin/bodonimoda/BodoniModa-Italic-opsz-wght.ttf`, 176,300 bytes, sha256 `dfff1619f8f6871c6372f8855b67211f9a73b4e93d45aca868cd8f46a48622de`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/bodonimoda/BodoniModa-Italic%5Bopsz%2Cwght%5D.ttf

## Cormorant Garamond 4.001

- used for: serif (Latin beside 明體)
- home: https://github.com/CatharsisFonts/Cormorant
- Copyright 2015 The Cormorant Project Authors
- `latin/cormorantgaramond/CormorantGaramond-wght.ttf`, 1,195,560 bytes, sha256 `b20b7d9626dd956b2c5e558692ad328b1f19e3275e2782db4fa07670d83f35e0`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/cormorantgaramond/CormorantGaramond%5Bwght%5D.ttf

## Jost 3.710

- used for: sans, light (Latin beside 中黑 and 黑體)
- home: https://github.com/indestructible-type/Jost
- Copyright 2020 The Jost Project Authors
- `latin/jost/Jost-wght.ttf`, 134,996 bytes, sha256 `6343b70971000b04c5d401c96ae08ce371086135e999d5e1e1413039c0213076`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/jost/Jost%5Bwght%5D.ttf

## Archivo Black 1.006

- used for: black (Latin)
- home: https://github.com/Omnibus-Type/ArchivoBlack
- Copyright 2017 The Archivo Black Project Authors
- `latin/archivoblack/ArchivoBlack-Regular.ttf`, 90,988 bytes, sha256 `dd9a89a019b4849f66ab75455fe7bdf931311042cbb0f0f97acc061539703180`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/archivoblack/ArchivoBlack-Regular.ttf

## Anton 2.116

- used for: narrow (Latin)
- home: https://github.com/googlefonts/AntonFont
- Copyright 2020 The Anton Project Authors
- `latin/anton/Anton-Regular.ttf`, 170,812 bytes, sha256 `a4ba3a92350ebb031da0cb47630ac49eb265082ca1bc0450442f4a83ab947cab`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/anton/Anton-Regular.ttf

## GenRyuMin2 TW 2.100 (源流明體)

- used for: ming-m, ming-h
- home: https://github.com/ButTaiwan/genryu-font
- But Ko, out of Source Han Serif, Copyright 2014-2019 Adobe, with Reserved Font Name "Source"
- `mincho/genryu/GenRyuMin2TW-M.otf`, 16,404,408 bytes, sha256 `0b973e3b84b973ec280c9545cc3e70df3af771019a0911b071001fd0d3f054aa`
  https://raw.githubusercontent.com/ButTaiwan/genryu-font/030cd4fa3dd6b0607c5e7f35f13977a2e0a10522/otf/TW/GenRyuMin2TW-M.otf
- `mincho/genryu/GenRyuMin2TW-H.otf`, 16,022,096 bytes, sha256 `921295896e780b306d79580a8dcacf8ea6c0e1bd29e1853f3eed18264fa6d44a`
  https://raw.githubusercontent.com/ButTaiwan/genryu-font/030cd4fa3dd6b0607c5e7f35f13977a2e0a10522/otf/TW/GenRyuMin2TW-H.otf

## GenYoGothic2 TW 2.100 (源樣黑體)

- used for: goth-m, goth-b, goth-h
- home: https://github.com/ButTaiwan/genyog-font
- But Ko, out of Source Han Sans, Copyright 2014-2019 Adobe, with Reserved Font Name "Source"
- `gothic/genyog/GenYoGothic2TW-M.otf`, 10,726,468 bytes, sha256 `7f0b3856b79bb254c0deabad6fac9ae8fe00c8bef3c2330ec74efa142473c21a`
  https://raw.githubusercontent.com/ButTaiwan/genyog-font/1f06b99e2ca9ba1aa06dc26701e1a900ffa57a91/otf/TW/GenYoGothic2TW-M.otf
- `gothic/genyog/GenYoGothic2TW-B.otf`, 10,946,596 bytes, sha256 `3aec8c192dc49bef72875b370ff8cdffc2fd242185a43bab3db2733a24debff3`
  https://raw.githubusercontent.com/ButTaiwan/genyog-font/1f06b99e2ca9ba1aa06dc26701e1a900ffa57a91/otf/TW/GenYoGothic2TW-B.otf
- `gothic/genyog/GenYoGothic2TW-H.otf`, 11,673,872 bytes, sha256 `a65c7e84c5adf8d497983f702505709c7438c8326edaa88525281d85239d24b9`
  https://raw.githubusercontent.com/ButTaiwan/genyog-font/1f06b99e2ca9ba1aa06dc26701e1a900ffa57a91/otf/TW/GenYoGothic2TW-H.otf

## Huninn 1.003 (粉圓)

- used for: round
- home: https://github.com/justfont/Huninn
- Copyright 2025 The Huninn Project Authors
- `hand/huninn/Huninn-Regular.ttf`, 4,683,972 bytes, sha256 `1bd770a5ffc0c06723b567686f8b5db5abf9ab54227f3bbc4e6fd648f4698805`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/huninn/Huninn-Regular.ttf

## ChenYuluoyan 2.0 Thin 2.100 (辰宇落雁體)

- used for: hand
- home: https://github.com/Chenyu-otf/chenyuluoyan_thin
- Copyright (c) 2022, Wang, Li-Yu and Liu, Wei-Chen, with Reserved Font Name "辰宇落雁" and "Chenyuluoyan"
- `hand/chenyuluoyan/ChenYuluoyan-2.0-Thin.ttf`, 9,522,140 bytes, sha256 `1289e42a6d1ec995d0cb23aee89efc69fc95749fbd54a610057a3e992dc453db`
  https://raw.githubusercontent.com/Chenyu-otf/chenyuluoyan_thin/6e36815b0bec9f4f948298698d00b27a5f0b65c1/ChenYuluoyan-2.0-Thin.ttf

## Zen Kurenaido 1.001

- used for: hand (kana, signs and a few rare characters that ChenYuluoyan has not got)
- home: https://github.com/googlefonts/zen-kurenaido
- Copyright 2021 The Zen Kurenaido Project Authors
- `hand/zenkurenaido/ZenKurenaido-Regular.ttf`, 4,303,112 bytes, sha256 `58b8d930d9fc10c8a5810c085bae378dacb98d0779073ee6d53d919f19ee6a4f`
  https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/zenkurenaido/ZenKurenaido-Regular.ttf

## Which characters

`characters.txt` is what the whole Chinese files hold, where the source has it (8,692 characters):

- the 5,401 common characters of Big5 and the 4,808 of the 常用國字標準字體表 of the Ministry of Education (Taiwan)
- the core set and the pack for names of the jf 7000 當務字集, https://github.com/justfont/jf7000 (state `af8f31a1eb0aa2121f2939deef504ea260e8a480`), by justfont and its editors, Creative Commons Attribution-ShareAlike 4.0, https://creativecommons.org/licenses/by-sa/4.0/. It is there for the names of people and places that the lists of the state do not know
- the first level of JIS X 0208 and the 常用漢字 and 人名用漢字 of Japan, both kana with their marks, 注音
- Latin letters with all marks of Europe, of Vietnamese, 漢語拼音 and 台羅, punctuation, forms for writing from top to bottom, arrows, stars, hearts, numbers in circles

These lists were put together into one and sorted. Because of the jf 7000 this list, `characters.txt`, is under the same licence (CC BY-SA 4.0).

The small files (`…-0.woff2`) hold only what the ready-made layouts say: `words.mjs` reads that out of `site/js/film/sheets.js`.
