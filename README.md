# SCC stranice

24 gotove demo stranice za radnje u Sarajevo City Centru. Običan HTML, CSS i JS. Nema instalacije ni builda.

## Kako objaviti

1. Preuzmi repozitorij: **Code → Download ZIP** ili `git clone`.
2. Prebaci **sav sadržaj** u korijen poddomene. Bilo koji obični hosting je dovoljan.
3. Otvori `https://PODDOMENA/` za pregled svih stranica, ili `https://PODDOMENA/gameshop-creed/` za jednu.

Kod Netlifyja, Vercela, Cloudflare Pagesa i sličnih: poveži repozitorij, polje za build komandu ostavi prazno, a kao izlazni folder stavi korijen (`.` ili `/`).

Stranice rade i u podfolderu, npr. `https://domena.ba/scc/gameshop-creed/`.

Može se objaviti i samo jedna stranica: dovoljan je njen folder.

## Prije objave

- **HTTPS** treba biti uključen.
- Uključi gzip ili brotli za `.html` ako hosting to nudi. Stranice su od 2 do 7 MB jer su slike i pisma u istom fajlu.
- Stranice su zasad skrivene od Googlea (`robots.txt` i oznaka `noindex` u stranicama). To su prijedlozi, a ne zvanične stranice radnji.
- QR kodovi nisu ovdje. Prave se kad se zna konačna adresa.

## Stranice

| Radnja | Folder |
|---|---|
| Mama Burgers | `mama-burgers/` |
| Kimono Sushi Bar | `kimono/` |
| GameShop Creed | `gameshop-creed/` |
| Express Change | `express-change/` |
| Hemijska čistiona Boos | `cistiona-boos/` |
| Nargila Shop Coco | `nargila-shop-coco/` |
| Mobitel Studio Group | `mobitel-studio/` |
| PlayLand | `playland/` |
| Cheese Wheel Pasta | `cheese-wheel-pasta/` |
| Stretto Caffe & Restaurant | `stretto/` |
| Madam’Choco | `madam-choco/` |
| Food Gallery | `food-gallery/` |
| CityIce | `cityice-scc/` |
| Kiss Kiss Coffee & Tea Bar | `kiss-kiss/` |
| Tea and Coffee Corner | `tea-coffee-corner/` |
| Quraishi | `quraishi/` |
| Star Time | `star-time/` |
| Pashalook | `pashalook/` |
| Behar Silver Shop | `behar-silver/` |
| Neki Nakit | `neki-nakit/` |
| Butik Viva | `butik-viva/` |
| Family S | `family-s/` |
| OKO Loccole | `oko-loccole/` |
| En Studio | `en-studio/` |

## Posebno

- `food-gallery/urednik.html` pravi dnevni meni. Preuzeti fajl `dnevni-meni.json` zamijeni isti fajl u folderu `food-gallery/`.
- `index.html` u korijenu i folder `slike/` služe samo za pregled svih stranica.