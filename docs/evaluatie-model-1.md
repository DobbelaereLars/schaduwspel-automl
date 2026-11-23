# Evaluatie: public/model

Testset: `../dataset/test` (700 beelden die het model nooit zag), drempel 90%.

| Meting | Resultaat |
|---|---|
| Nauwkeurigheid (hoogste voorspelling juist) | **83.3%** (583/700) |
| Figuur telt in het spel (juist én ≥ 90%) | 72.2% (361/500) |
| Onterechte punten (verkeerde figuur ≥ 90%) | 19 van 700 beelden (2.7%) |

## Per klasse

| Klasse | Juist | Telt in spel (≥ drempel) |
|---|---|---|
| hond | 74.0% (74/100) | 63.0% |
| konijn | 74.0% (74/100) | 63.0% |
| vogel | 88.0% (88/100) | 73.0% |
| slak | 69.0% (69/100) | 64.0% |
| zwaan | 99.0% (99/100) | 98.0% |
| lege-muur | 100.0% (100/100) | n.v.t. (controleklasse) |
| geen-figuur | 79.0% (79/100) | n.v.t. (controleklasse) |

## Confusion matrix

Rij = echte klasse, kolom = voorspelling.

| echt ↓ / voorspeld → | hond | konijn | vogel | slak | zwaan | lege-muur | geen-figuur |
|---|---|---|---|---|---|---|---|
| **hond** | **74** | · | 12 | 3 | · | · | 11 |
| **konijn** | 1 | **74** | 6 | 1 | · | · | 18 |
| **vogel** | 6 | · | **88** | 3 | · | · | 3 |
| **slak** | 1 | · | 8 | **69** | 5 | · | 17 |
| **zwaan** | · | · | · | · | **99** | · | 1 |
| **lege-muur** | · | · | · | · | · | **100** | · |
| **geen-figuur** | 2 | 2 | 6 | 5 | 6 | · | **79** |

## Meest zekere fouten

Kandidaten voor de fouttabel: het model was hier zeker, maar fout.

| Beeld | Echt | Voorspeld | Zekerheid |
|---|---|---|---|
| `geen-figuur/snake_snake_3052.jpg` | geen-figuur | zwaan | 100.0% |
| `slak/snail_snail_760.jpg` | slak | geen-figuur | 100.0% |
| `slak/snail_snail_763.jpg` | slak | geen-figuur | 100.0% |
| `hond/dog_dog_779.jpg` | hond | geen-figuur | 100.0% |
| `slak/snail_snail_734.jpg` | slak | geen-figuur | 100.0% |
| `hond/dog_dog_942.jpg` | hond | geen-figuur | 99.9% |
| `hond/dog_dog_582.jpg` | hond | vogel | 99.9% |
| `slak/snail_snail_769.jpg` | slak | geen-figuur | 99.9% |
| `geen-figuur/snake_snake_280.jpg` | geen-figuur | zwaan | 99.9% |
| `slak/snail_snail_718.jpg` | slak | geen-figuur | 99.8% |
