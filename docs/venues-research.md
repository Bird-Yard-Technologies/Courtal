# Venue research for Cluj-Napoca, Florești and Apahida

Collected on 2026-12-14 for COURTAL-85, from public web pages. It is the source for `VENUES` in `kit/data/seed.json`. **Nothing here has been confirmed with a venue yet.** Decision D25 says every venue found goes in and the team cleans the details afterwards; this file is the list to clean from.

## How it was collected

- **Details** (name, address, booking, phones) come from each venue's own site or booking page where one exists, and from directories otherwise. Every venue lists its sources. Facebook pages could only be read through search results.
- **Locations** come from OpenStreetMap only (Overpass and Nominatim, data of 2026-12-14), under the ODbL licence. Wherever a location is shown, the credit "OpenStreetMap contributors" must be shown too. No coordinate was taken from Google Maps. Each venue names the OpenStreetMap element used and how exact it is.
- **Second check.** After collecting, every source page was fetched again and searched for the venue's phone numbers and street. All matched except the ones a plain fetch cannot read: the city hall's booking site (its two phones match OpenStreetMap's), Playtomic and Sportya pages, Facebook pages, Cylex, and unirea-cluj.ro, which was down. So these numbers were seen once only: Unirea's 0741 631 085 and 0752 138 464, CMC's 0740 318 838, both Panoramic numbers, both Teren Borhanci numbers, Brâncuși's 0742 912 245 and Clujana football's 0751 505 223.
- **Phones.** The seed's `phone` is the number the venue gives for bookings. Other numbers found are in `other_phones` with what they are for. The API returns only `phone`.
- **Texts.** The booking lines (`how`, `how_ro`) of the new venues are new. The Romanian ones need the team's Romanian review (decision D4).

## Summary

- 47 venues in the seed: the 7 from the interviews, with details added, and 40 new ones. All have city `cluj`; the Florești and Apahida ones carry the locality in the address (D25).
- By sport: tennis 20, football 27, volleyball 6, padel 9, basketball 7.
- 43 have a map location; 4 have none yet.
- 45 have a phone; 17 have more than one number.

## Answers to the story's questions

- **Match Ball** exists: 5 clay courts at Str. Alexandru Vaida Voevod 51, booked online or by phone. It is now in the seed (`matchball`). Why the interviews missed it is not known.
- **Hoia Tenis Club** left Clujana on 1 September 2026 for its own 4 courts at Str. Oradiei 21. It is a separate venue (`hoia`).
- **Club Transilvania** and **Smash Sports Center** are added (`transilvania`, `smash`). **Cotton** was not found on 11 December and was not searched again.
- **Casa de Padel** is two clubs now. `casapadel` is the one on Calea Turzii; `casapadelorastiei` is new.
- **Aceline** runs the tennis courts at Baza Sportivă Unirea, so it stays one venue (`unirea`).

## To confirm with the venues

- **No location yet:** Best Tenis (`besttenis`), Colina Padel (`colina`), Iulian Pătrașcu (`iulianpatrascu`), MAT Padel (`matpadel`).
- **Rough location** (street, village or a probable match): Făget Sport Arena (`faget`), Hoia (`hoia`), Teren Rebreanu (`rebreanu`), Stadion Florești (`unireafloresti`), Teren Luna de Sus (`lunadesus`), Denis Arena (`denisarena`), Teren Sânnicoară (`sannicoara`), Teren Pata (`pata`), Teren Corpadea (`corpadea`).
- **Low confidence**, may be closed or not take bookings: Baza Napoca (`bazanapoca`), Panoramic (`panoramic`), Tenis Titulescu (`titulescu`), Brâncuși (`brancusi`), Teren Borhanci (`borhancifotbal`), Arena Zorilor (`arenazorilor`), Teren Rebreanu (`rebreanu`), Teren Mogoșoaia (`mogosoaia`), Sport Time Arena (`sporttime`).
- **More than one phone**, to settle which is the booking number: Clujana (`clujana`), Unirea (`unirea`), CMC (`cmc`), Hoia (`hoia`), Winners (`winners`), Marc Tenis (`marctenis`), Napoca Tenis (`napocatenis`), Parcul Iuliu Hațieganu (`ubb`), Panoramic (`panoramic`), Iulian Pătrașcu (`iulianpatrascu`), Tenis Titulescu (`titulescu`), Clujana fotbal (`clujanafotbal`), Brâncuși (`brancusi`), Teren Borhanci (`borhancifotbal`), Teren Rebreanu (`rebreanu`), OH Sport (`ohsport`), UTCN Natație (`utcnnatatie`).
- **No phone found:** Paragon Padel (`paragon`), Colina Padel (`colina`).
- **Personal-looking numbers.** Many football pitches and small clubs give a mobile number, and some are named coaches' numbers (Napoca Tenis Club, Iulian Pătrașcu). D25 puts every number in; check each is meant for the public.
- **Public access.** TCI Social Club and Winners may favour members; Napoca Tenis Club shows enrolment only; Baza Sportivă Napoca is marked private in OpenStreetMap.
- **Names.** The 7 interview venues keep their seed names. Official names differ for some (see their notes), and both Casa de Padel clubs need names people can tell apart.
- **Clujana** books online and by phone, but the seed still says `online`; its football pitches are a separate venue (`clujanafotbal`).
- **Photos** are still placeholders. None were collected; they need each venue's permission.

## Venues

### Terenuri tenis Clujana (`clujana`)

- **Sports:** tennis
- **Address:** Str. Tăbăcarilor 15B
- **Booking:** online. "Online, card payment" / "Online, plata cu cardul"
- **Booking page:** https://complexclujana.ro/terenuri-tenis/
- **Phones:** 0752 253 650; 0744 187 111 (the complex, also WhatsApp)
- **Location:** 46.789972, 23.611365 from OpenStreetMap `way/283751548`: a court or pitch at the address
- **Confidence:** high
- **Notes:** Official name Baza de agrement Clujana; tennis section branded Clujana Racquet Club. 8 courts. Booking widget on the tennis page plus phone or WhatsApp, so in practice mixed; the seed says online. Also has football pitches (complexclujana.ro/terenuri-fotbal/), not in the seed's sports. 0744 886 699 on teniscluj.ro is Hoia's old number here, left out. Location: unnamed tennis court next to Ștrand Clujana.
- **Sources:** https://complexclujana.ro/terenuri-tenis/, https://complexclujana.ro/contact/

### Baza Sportivă Unirea (`unirea`)

- **Sports:** tennis, football
- **Address:** Drumul Sfântul Ioan 2
- **Booking:** mixed. "Tennis online, football by phone" / "Tenis online, fotbal la telefon"
- **Booking page:** https://www.sportya.net/clubs/61217456ef15eb0048127b22
- **Phones:** 0754 052 000; 0741 631 085 (football, on the owner's site); 0787 232 322 (tennis (Aceline)); 0752 138 464 (tennis (Aceline, on Sportya))
- **Location:** 46.749411, 23.54112 from OpenStreetMap `way/107942908`: the venue itself, by name
- **Confidence:** high for tennis, medium for the link between Aceline and Unirea
- **Notes:** The tennis courts are run by Aceline Tennis Club (5 or 6 clay courts, booked on Sportya). Aceline is not a separate venue. Address conflict: aceline.ro says Drumul Sfântul Ioan 2 (OpenStreetMap agrees), Sportya and clubulcopiilor.ro say Aleea Clăbucet, teniscluj.ro says Drumul Sfântul Ioan 1. Football: 4 or 5 synthetic pitches, booked by phone or by email (rezervari@bsu.ro). Phone conflict: 0754 052 000 is on the base's Facebook page and two directories; 0741 631 085 is on the owner's site, which was down on 14 December 2026. The base's Facebook page gives the address as Aleea Clăbucet, no number.
- **Sources:** https://aceline.ro/contact/, https://www.sportya.net/en/clubs/61217456ef15eb0048127b22, https://www.clubulcopiilor.ro/locatie/baza-sportiva-unirea/, https://www.facebook.com/BazaSportivaUnirea/about, https://terenplay.ro/terenuri/teren-fotbal-cluj-unirea/, https://unirea-cluj.ro/baza-sportiva-unirea/

### Tenis Club „Ciprian Porumb” (`porumb`)

- **Sports:** tennis
- **Address:** Str. Augustin Bunea 1
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0722 671 889
- **Location:** 46.775633, 23.577303 from OpenStreetMap `way/276212105`: a court or pitch at the address
- **Confidence:** high
- **Notes:** Official name Tenis Club Cluj Ciprian Porumb. 2 clay courts. Mainly a children's school, so free hours may be few. Location: unnamed tennis court on Str. Augustin Bunea.
- **Sources:** https://tenisclubcluj.ro/, https://teniscluj.ro/cluburi/porumb

### Clubul de Tenis „Enjoy” (`enjoy`)

- **Sports:** tennis
- **Address:** Aleea Valeriu Bologa 55A
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0740 135 865
- **Location:** 46.770424, 23.631182 from OpenStreetMap `way/242460424`: the venue itself, by name
- **Confidence:** high
- **Notes:** Official name Enjoy Tenis Club. 5 clay courts, 3 covered in winter. Address conflict: own site says Aleea Valeriu Bologa 55A; teniscluj.ro and OpenStreetMap say Aleea I. T. Stan 63.
- **Sources:** https://enjoytenisclub.ro/, https://teniscluj.ro/cluburi/enjoy

### Casa de Padel (`casapadel`)

- **Sports:** padel
- **Address:** Calea Turzii 160
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/casa-de-padel-cluj-napoca
- **Phones:** 0743 626 463
- **Location:** 46.750989, 23.593789 from OpenStreetMap `way/202407374`: the street number
- **Confidence:** high
- **Notes:** Casa de Padel is now two clubs. This entry is the one on Calea Turzii (CDP9, 9 indoor courts); the one on Str. Orăștiei is casapadelorastiei. The name in the seed is still just Casa de Padel. The phone is WhatsApp only; no call number is published.
- **Sources:** https://casadepadel.ro/cdp9, https://playtomic.com/clubs/casa-de-padel-cluj-napoca, https://casadepadel.ro

### CMC, teren sintetic (`cmc`)

- **Sports:** football
- **Address:** Str. Augustin Bunea 1
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0749 867 285; 0740 318 838 (on an unofficial Facebook place page)
- **Location:** 46.775754, 23.576902 from OpenStreetMap `way/276212107`: a court or pitch at the address
- **Confidence:** medium
- **Notes:** Directories only, no own site. The county football association lists it as Baza Sportivă TCI (fosta CMC). One floodlit synthetic pitch, 41 x 22 m. Which of the two phones is current needs a call.
- **Sources:** https://www.fasport.ro/fotbal/Cluj-Napoca/BAZA-SPORTIVA-CMC.html, https://www.clubulcopiilor.ro/locatie/baza-sportiva-cmc/, https://www.frf-ajf.ro/cluj/terenuri

### Făget Sport Arena (`faget`)

- **Sports:** football
- **Address:** Drumul Sfântul Ioan, Făget
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0747 593 746
- **Location:** 46.722162, 23.572594 from OpenStreetMap `way/356903911`: a probable match, see the note
- **Confidence:** medium
- **Notes:** One floodlit synthetic pitch, 21 x 42 m. No street number published. Location: the only football pitch OpenStreetMap has on Drumul Sfântul Ioan in Făget, so probable, not certain. Last Facebook post 16 October 2025.
- **Sources:** https://www.facebook.com/FagetSportArena/, https://www.clubulcopiilor.ro/locatie/faget-sport-arena/

### Match Ball Tennis Club (`matchball`)

- **Sports:** tennis
- **Address:** Str. Alexandru Vaida Voevod 51
- **Booking:** mixed. "Online or by phone" / "Online sau la telefon"
- **Booking page:** https://club.matchball.ro/ro/booking
- **Phones:** 0746 023 140
- **Location:** 46.773814, 23.622888 from OpenStreetMap `way/1066739505`: a court or pitch at the address
- **Confidence:** high
- **Notes:** 5 clay courts, 2 covered. Phone also takes SMS and WhatsApp. Location: the middle of 5 unnamed tennis courts behind no. 51.
- **Sources:** https://matchball.ro/, https://club.matchball.ro/ro/booking, https://teniscluj.ro/cluburi/matchball

### Hoia Tenis Club (`hoia`)

- **Sports:** tennis
- **Address:** Str. Oradiei 21
- **Booking:** mixed. "Online or by phone" / "Online sau la telefon"
- **Booking page:** https://hoiatenisclub.ro/rezervari/
- **Phones:** 0744 886 699; 0742 008 301 (bookings)
- **Location:** 46.781294, 23.560115 from OpenStreetMap `way/118053163`: the street only
- **Confidence:** high
- **Notes:** Moved from Clujana to its own 4 clay courts on 1 September 2026. LOCATION IS THE STREET ONLY: OpenStreetMap has no house number 21 and no courts there yet.
- **Sources:** https://hoiatenisclub.ro/contact/, https://hoiatenisclub.ro/rezervari/

### Winners Sports Club (`winners`)

- **Sports:** tennis, football, padel
- **Address:** Parcul Rozelor
- **Booking:** mixed. "Online or by phone" / "Online sau la telefon"
- **Booking page:** https://winners-sports.com/contact/#rezervari
- **Phones:** 0755 740 407; 0755 046 390 (reception)
- **Location:** 46.764456, 23.553849 from OpenStreetMap `way/680286868`: the venue itself, by name
- **Confidence:** high
- **Notes:** 8 clay tennis courts, 3 padel courts (1 April to 31 October), 1 football pitch. The online form is a request the club confirms. Own site gives only Parcul Rozelor; teniscluj.ro says Strada Plopilor 68. One third-party page says members only; the club's price list has a pay per hour rate.
- **Sources:** https://winners-sports.com/contact/, https://winners-sports.com/tenis/, https://winners-sports.com/abonamente-tarife/

### Club Sportiv Marc Tenis (`marctenis`)

- **Sports:** tennis
- **Address:** Str. Vasile Conta 2
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0744 478 769; 0264 447 267 (landline on the hotel's page only)
- **Location:** 46.751701, 23.605601 from OpenStreetMap `way/692326242`: a court or pitch at the address
- **Confidence:** high
- **Notes:** 3 clay courts opposite Grand Hotel Italia. Location: unnamed tennis court 135 m from the hotel.
- **Sources:** https://www.marctenis.ro/contact-2/, https://www.marctenis.ro/tarife-2/, https://grandhotelitaliacluj.ro/teren-tenis/

### TCI Social Club (`tci`)

- **Sports:** tennis
- **Address:** Str. Borhanciului 76F
- **Booking:** online. "Online, on the club's site" / "Online, pe site-ul clubului"
- **Booking page:** https://tcisocialclub.ro/rezervari/tenis/
- **Phones:** 0736 640 303
- **Location:** 46.752171, 23.631995 from OpenStreetMap `way/897978229`: the venue itself, by name
- **Confidence:** high
- **Notes:** 2 tennis courts, under a balloon in winter. This is the Borhanci tennis venue. Members only is not confirmed either way: public prices are listed.
- **Sources:** https://tcisocialclub.ro/contact/, https://tcisocialclub.ro/rezervari/tenis/, https://tcisocialclub.ro/tarife/

### Best Tenis Club (`besttenis`)

- **Sports:** tennis
- **Address:** Str. Platanilor
- **Booking:** mixed. "Online via Sportya, or by phone" / "Online prin Sportya sau la telefon"
- **Booking page:** https://www.sportya.net/en/clubs/62597c10894c2b0048989f30
- **Phones:** 0727 976 789
- **Location:** none yet
- **Confidence:** medium
- **Notes:** 6 clay courts per teniscluj.ro. No street number found. Its own site did not load on 14 December 2026.
- **Sources:** https://www.sportya.net/en/clubs/62597c10894c2b0048989f30, https://teniscluj.ro/cluburi/best

### Tenis Club Innovia Pro (`innovia`)

- **Sports:** tennis
- **Address:** Bd. 1 Decembrie 1918 nr. 142
- **Booking:** mixed. "Online via Booksport, or by phone" / "Online prin Booksport sau la telefon"
- **Booking page:** https://booksport.ro/cluburi/Innovia
- **Phones:** 0728 957 719
- **Location:** 46.757372, 23.539863 from OpenStreetMap `way/693785642`: the venue itself, by name
- **Confidence:** high for booking and address, medium for the phone
- **Notes:** 3 clay courts, under a balloon in winter. No own website. The phone is on the iTennis Club Facebook page and two directories, not on Booksport.
- **Sources:** https://booksport.ro/cluburi/Innovia, https://teniscluj.ro/cluburi/innovia, https://www.clubulcopiilor.ro/locatie/innovia-tenis/

### Napoca Tenis Club (`napocatenis`)

- **Sports:** tennis
- **Address:** Str. Pandurilor 7
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0749 248 516; 0740 162 151 (coach named on the club's site)
- **Location:** 46.764967, 23.562188 from OpenStreetMap `way/606848255`: a court or pitch at the address
- **Confidence:** medium
- **Notes:** In Parcul Sportiv Iuliu Hațieganu. 3 clay courts per teniscluj.ro. The site shows enrolment only: whether courts are rented to the public is NOT CONFIRMED. Both phones are named coaches' mobiles.
- **Sources:** https://napocatenis.ro/

### Parcul Sportiv Universitar „Iuliu Hațieganu” (`ubb`)

- **Sports:** tennis, football, volleyball, basketball
- **Address:** Str. Pandurilor 7
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0744 302 566; 0264 429 788 (park office); 0264 429 787 (park office); 0264 584 315 (park office)
- **Location:** 46.765549, 23.561846 from OpenStreetMap `way/245027877`: a court or pitch at the address
- **Confidence:** high for tennis, medium for the other sports
- **Notes:** Babeș-Bolyai University's sports park. 10 clay tennis courts (4 under a balloon in winter), synthetic and grass football pitches, 2 beach volleyball courts, a multi-sport court. The phone is for clay tennis bookings, 08:00-20:00; how the public books the other courts was not found. Park entry is 8 lei a day. Location: a tennis court in the park.
- **Sources:** https://www.ubbcluj.ro/ro/structura/unitati/complexul_sportiv, https://www.ubbcluj.ro/ro/taxe/tarife_acces_intrare

### Baza Sportivă Napoca (`bazanapoca`)

- **Sports:** tennis
- **Address:** Aleea Detunata
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0722 571 200
- **Location:** 46.764191, 23.630305 from OpenStreetMap `way/240508828`: the venue itself, by name
- **Confidence:** low
- **Notes:** 1 clay court. One directory is the only readable source; a Facebook snippet also mentions football pitches. OpenStreetMap marks the base as private access.
- **Sources:** https://teniscluj.ro/cluburi/baza-napoca

### Casa de Padel Orăștiei (`casapadelorastiei`)

- **Sports:** padel
- **Address:** Str. Orăștiei 10
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/cdp3-orastiei
- **Phones:** 0743 626 463
- **Location:** 46.779051, 23.656584 from OpenStreetMap `node/11673271534`: the venue itself, by name
- **Confidence:** high
- **Notes:** CDP3, 3 indoor courts. The phone is WhatsApp only, shared with the Calea Turzii club.
- **Sources:** https://casadepadel.ro/cdp3, https://playtomic.com/clubs/cdp3-orastiei

### Smash Sports Center (`smash`)

- **Sports:** padel
- **Address:** Str. Orăștiei 10, TRC Park, hala D39
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/smash-sports-center
- **Phones:** 0749 631 188
- **Location:** 46.781055, 23.659825 from OpenStreetMap `node/13353899033`: the street number
- **Confidence:** high
- **Notes:** 7 indoor courts. A separate club from Casa de Padel at the same street address. The phone is WhatsApp. Location: the address point for Str. Orăștiei 10; the park has several halls.
- **Sources:** https://smashsportscenter.ro/contact/, https://smashsportscenter.ro/online-booking/, https://playtomic.com/clubs/smash-sports-center

### Club Transilvania (`transilvania`)

- **Sports:** tennis, football, volleyball, padel, basketball
- **Address:** Bd. 1 Decembrie 1918 nr. 41
- **Booking:** online. "Online, on the club's booking site" / "Online, pe platforma clubului"
- **Booking page:** https://clubtransilvania.ro/rezervari/
- **Phones:** 0730 690 896
- **Location:** 46.762396, 23.546682 from OpenStreetMap `way/1005303105`: the venue itself, by name
- **Confidence:** high
- **Notes:** 7 clay tennis courts (March to November, plus balloon tennis), 4 synthetic football pitches and a grass one, 4 padel courts (also on Playtomic), and an indoor hall for basketball, volleyball and football. Booking needs an account. The phone is published for information, not as a booking line.
- **Sources:** https://clubtransilvania.ro/contact/, https://clubtransilvania.ro/rezervari/, https://clubtransilvania.ro/teren-de-tenis/, https://clubtransilvania.ro/teren-de-padel/

### Baza Sportivă Gheorgheni (`gheorgheni`)

- **Sports:** tennis, football, basketball
- **Address:** Str. Mareșal Constantin Prezan
- **Booking:** mixed. "Online with a free account, or by phone" / "Online cu un cont gratuit sau la telefon"
- **Booking page:** https://sportinclujnapoca.ro/reservations
- **Phones:** 0729 039 322
- **Location:** 46.769526, 23.633967 from OpenStreetMap `way/388413385`: the venue itself, by name
- **Confidence:** high
- **Notes:** City hall base, free of charge. 3 tennis courts, 3 mini-football pitches, 2 basketball courts. An ID card is shown on the first visit; one booking a week per sport, at most 14 days ahead. The sand volleyball courts are free access and cannot be booked.
- **Sources:** https://sportinclujnapoca.ro/contact, https://sportinclujnapoca.ro/gheorgheni-base, https://sportinclujnapoca.ro/regulations

### Baza Sportivă „La Terenuri” (`laterenuri`)

- **Sports:** tennis, football, volleyball, basketball
- **Address:** Str. Parâng
- **Booking:** mixed. "Online with a free account, or by phone" / "Online cu un cont gratuit sau la telefon"
- **Booking page:** https://sportinclujnapoca.ro/reservations
- **Phones:** 0747 720 019
- **Location:** 46.749705, 23.554518 from OpenStreetMap `way/281755903`: the venue itself, by name
- **Confidence:** high
- **Notes:** City hall base in Mănăștur, free of charge, same rules as Gheorgheni. 2 tennis, 2 mini-football, 2 basketball and 2 volleyball courts. teniscluj.ro gives the address as Str. Mărișel.
- **Sources:** https://sportinclujnapoca.ro/contact, https://sportinclujnapoca.ro/la-terenuri-base, https://sportinclujnapoca.ro/regulations

### Teren sintetic Calea Turzii, Panoramic Club (`panoramic`)

- **Sports:** football
- **Address:** Str. Făgetului 5
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0755 055 057; 0758 596 055 (on Cylex)
- **Location:** 46.733246, 23.587717 from OpenStreetMap `node/13352667782`: the street number
- **Confidence:** low
- **Notes:** Two floodlit mini-football pitches. Football only, no tennis. Third-party listings and Facebook snippets only, no dated activity seen. OpenStreetMap has two points for Str. Făgetului 5; this is the one in Cluj-Napoca.
- **Sources:** https://cluj-napoca.cylex.ro/firma/teren+sintetic+calea+turzii+-+panoramic+club-1305261.html, https://www.facebook.com/teren.panoramic/

### Paragon Padel (`paragon`)

- **Sports:** padel
- **Address:** Str. Luncii 5A
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/paragon-padel-cluj-napoca
- **Phones:** none found
- **Location:** 46.791756, 23.620287 from OpenStreetMap `way/276181782`: the street number
- **Confidence:** high
- **Notes:** 7 indoor courts. No phone and no own website found.
- **Sources:** https://playtomic.com/clubs/paragon-padel-cluj-napoca

### Colina Padel (`colina`)

- **Sports:** padel
- **Address:** Drumul Sfântul Ioan
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/colina-padel
- **Phones:** none found
- **Location:** none yet
- **Confidence:** high
- **Notes:** 5 outdoor courts. No street number, phone or website found, so no location yet.
- **Sources:** https://playtomic.com/clubs/colina-padel

### Tenis Club Iulian Pătrașcu (`iulianpatrascu`)

- **Sports:** tennis
- **Address:** Str. Serpentina Roșiori, Parcul Aluniș
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0745 034 217; 0740 961 077 (coach); 0765 500 536 (coach)
- **Location:** none yet
- **Confidence:** medium
- **Notes:** One third-party listing. Number of courts not found. OpenStreetMap did not find the street, so no location yet.
- **Sources:** https://www.club-de-sport.ro/tenis-de-camp/cluj-napoca

### Tenis Cluj Titulescu (`titulescu`)

- **Sports:** tennis
- **Address:** Aleea Herculane 7
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0749 268 619; 0726 912 317 (second number in the same guides)
- **Location:** 46.770853, 23.621799 from OpenStreetMap `way/240964948`: a court or pitch at the address
- **Confidence:** low
- **Notes:** 3 floodlit courts per a 2021 guide; its own site could not be opened. Location: the tennis court next to Școala Nicolae Titulescu.
- **Sources:** https://www.clujlife.com/2021/05/07/ghidul-sportivului-in-aer-liber-in-cluj/, https://www.campuscluj.ro/stiri/1744-unde-jucam-tenis-in-cluj.html

### Clujana, terenuri de fotbal (`clujanafotbal`)

- **Sports:** football
- **Address:** Str. Tăbăcarilor 15B
- **Booking:** phone. "By phone or WhatsApp" / "La telefon sau pe WhatsApp"
- **Booking page:** none found
- **Phones:** 0744 187 111; 0751 505 223 (on a Facebook page, not verified)
- **Location:** 46.790852, 23.612449 from OpenStreetMap `way/283751552`: a court or pitch at the address
- **Confidence:** high
- **Notes:** The football pitches of the same complex as clujana: two small synthetic pitches, one large synthetic and a grass pitch for clubs. Kept as its own venue because it is booked differently from the tennis courts.
- **Sources:** https://complexclujana.ro/terenuri-fotbal/, https://complexclujana.ro/contact/

### Teren sintetic „Brâncuși” (`brancusi`)

- **Sports:** football
- **Address:** Str. Horticultorilor 1
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0749 268 696; 0742 912 245 (on a second Facebook page)
- **Location:** 46.760949, 23.616142 from OpenStreetMap `way/241118371`: a court or pitch at the address
- **Confidence:** low
- **Notes:** In the yard of the Constantin Brâncuși school. No source newer than 2021 and its own site is down: it may no longer take bookings.
- **Sources:** https://www.fasport.ro/fotbal/Cluj-Napoca/Teren-sintetic-de-fotbal-Brancusi.html, https://www.facebook.com/p/Teren-sintetic-Brancusi-100076408172705/

### Teren fotbal Borhanci (`borhancifotbal`)

- **Sports:** football
- **Address:** Str. Romul Ladea 17
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0744 649 067; 0736 199 996 (on Cylex, not verified)
- **Location:** 46.756102, 23.621393 from OpenStreetMap `way/283371699`: a court or pitch at the address
- **Confidence:** low
- **Notes:** Synthetic 5 a side pitch. Third-party pages only; one of them now shows Str. Soporului 5 instead. Last Facebook post seen is from 2016.
- **Sources:** https://www.soimiisportului.ro/profile-15105-teren-fotbal-borhanci, https://www.facebook.com/p/Inchiriere-teren-fotbal-sintetic-100069995447651/

### Arena, teren sintetic (`arenazorilor`)

- **Sports:** football
- **Address:** Str. Zorilor 27
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0741 262 222
- **Location:** 46.756146, 23.579413 from OpenStreetMap `way/1121200436`: a court or pitch at the address
- **Confidence:** low
- **Notes:** One synthetic pitch, 46 x 24 m. A single undated directory entry.
- **Sources:** https://www.fasport.ro/fotbal/Cluj-Napoca/ARENA.html

### Teren sintetic Școala „Liviu Rebreanu” (`rebreanu`)

- **Sports:** football
- **Address:** Str. Mehedinți 13
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0740 287 061; 0742 864 572 (second number in the same guide)
- **Location:** 46.750301, 23.557105 from OpenStreetMap `way/23908991`: the street only
- **Confidence:** low
- **Notes:** A 2021 guide is the only source. LOCATION IS THE STREET ONLY.
- **Sources:** https://www.clujlife.com/2021/05/07/ghidul-sportivului-in-aer-liber-in-cluj/

### Teren de fotbal Mogoșoaia (`mogosoaia`)

- **Sports:** football
- **Address:** Str. Mogoșoaia 6
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0748 976 830
- **Location:** 46.758078, 23.561243 from OpenStreetMap `way/169720763`: a court or pitch at the address
- **Confidence:** low
- **Notes:** At Liceul Eugen Pora. One pitch, 44 x 24 m. A 2021 guide is the only source.
- **Sources:** https://www.clujlife.com/2021/05/07/ghidul-sportivului-in-aer-liber-in-cluj/

### OH Sports Complex (`ohsport`)

- **Sports:** football, volleyball, basketball
- **Address:** Str. Mărișel 17
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0755 344 585; 0742 044 169 (second number on the price page)
- **Location:** 46.747517, 23.556416 from OpenStreetMap `way/277782462`: the venue itself, by name
- **Confidence:** medium
- **Notes:** Indoor hall in Mănăștur. The hire rate on its site is from October 2022, and a 2026 news snippet said the hall was put up for sale: status not verified.
- **Sources:** https://www.ohsport.ro/contact, https://www.ohsport.ro/tarife, https://www.clubulcopiilor.ro/locatie/oh-sports-complex/

### Complexul de Natație UTCN (`utcnnatatie`)

- **Sports:** volleyball, basketball
- **Address:** Splaiul Independenței 8
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0264 202 496; 0264 202 494 (head of service)
- **Location:** 46.765514, 23.563623 from OpenStreetMap `way/310052936`: the venue itself, by name
- **Confidence:** medium
- **Notes:** Outdoor multi-use court (basketball, volleyball) and a beach volleyball court at the Technical University's swimming complex. The page lists hire, with no public price or booking steps.
- **Sources:** https://utcluj.ro/despre/structura-universitatii/structuri-executive/structura-administrare-si-suport/serviciul-complexul-de-natatie

### MAT Padel (`matpadel`)

- **Sports:** padel
- **Address:** DN1 km 489, Florești
- **Booking:** online. "Online, via Playtomic" / "Online, prin Playtomic"
- **Booking page:** https://playtomic.com/clubs/mat
- **Phones:** 0745 502 090
- **Location:** none yet
- **Confidence:** high
- **Notes:** 5 indoor courts. The phone comes from a third-party page only. OpenStreetMap does not have it, so no location yet.
- **Sources:** https://matpadel.ro/, https://playtomic.com/clubs/mat, https://www.aceplay.app/padel-floresti

### Parcul Sportiv Florești (`parculfloresti`)

- **Sports:** tennis, football, volleyball, padel, basketball
- **Address:** Str. Sub Cetate, Florești
- **Booking:** online. "Online, with an Acces la Sport account" / "Online, cu cont pe Acces la Sport"
- **Booking page:** https://acceslasport.ro/primaria-floresti/reservations
- **Phones:** 0745 268 758
- **Location:** 46.738791, 23.500972 from OpenStreetMap `way/1280962324`: the venue itself, by name
- **Confidence:** high
- **Notes:** Florești town hall's sports park. 2 padel courts; other counts not found. Volleyball is beach volleyball. The phone comes from a third-party page only.
- **Sources:** https://parculsportivfloresti.ro/, https://floresticluj.ro/comunitate/sport/baze-sportive/, https://padelplay.ro/club/parcul-sportiv-floresti/

### Stadionul Unirea Florești (`unireafloresti`)

- **Sports:** football
- **Address:** Str. Someșului, Florești
- **Booking:** phone. "By request to Florești town hall" / "Cu cerere la Primăria Florești"
- **Booking page:** none found
- **Phones:** 0264 265 101
- **Location:** 46.747766, 23.499164 from OpenStreetMap `way/56818201`: a probable match, see the note
- **Confidence:** medium
- **Notes:** One 100 x 60 m pitch and a 50 x 33 m synthetic one. Booked with a request emailed to the town hall (primaria@floresticluj.ro); the phone is the town hall's. Location: Stadionul Comunal in OpenStreetMap, 160 m from Str. Someșului.
- **Sources:** https://floresticluj.ro/comunitate/sport/baze-sportive/

### Teren sintetic ANL Florești (`anlfloresti`)

- **Sports:** football
- **Address:** Bd. Cetatea Fetei 5, Florești
- **Booking:** phone. "By request to Florești town hall" / "Cu cerere la Primăria Florești"
- **Booking page:** none found
- **Phones:** 0264 265 101
- **Location:** 46.729177, 23.483532 from OpenStreetMap `way/700058593`: a court or pitch at the address
- **Confidence:** medium
- **Notes:** Synthetic pitch, 18 x 36 m, next to the Cetatea Fetei sports hall. Same request route and phone as the stadium.
- **Sources:** https://floresticluj.ro/comunitate/sport/baze-sportive/

### Teren sintetic Luna de Sus (`lunadesus`)

- **Sports:** football
- **Address:** Str. Principală 369, Luna de Sus
- **Booking:** phone. "By request to Florești town hall" / "Cu cerere la Primăria Florești"
- **Booking page:** none found
- **Phones:** 0264 265 101
- **Location:** 46.738905, 23.42663 from OpenStreetMap `way/169371061`: the street only
- **Confidence:** medium
- **Notes:** Synthetic pitch, 16 x 30 m. Same request route and phone as the stadium. LOCATION IS THE STREET ONLY.
- **Sources:** https://floresticluj.ro/comunitate/sport/baze-sportive/

### Sport Time Arena (`sporttime`)

- **Sports:** football
- **Address:** Str. Avram Iancu 338, Florești
- **Booking:** phone. "By phone" / "La telefon"
- **Booking page:** none found
- **Phones:** 0741 207 849
- **Location:** 46.747011, 23.50339 from OpenStreetMap `node/13016083757`: the street number
- **Confidence:** low
- **Notes:** One floodlit synthetic pitch, 25 x 45 m. Undated directory entries only.
- **Sources:** https://www.fasport.ro/fotbal/Cluj-Napoca/Sport-Time-Arena.html, https://www.ghidul.ro/sport-time-arena/

### Denis Arena (`denisarena`)

- **Sports:** football
- **Address:** Sub Coastă, Apahida
- **Booking:** online. "Online, on the venue's site" / "Online, pe site-ul bazei"
- **Booking page:** https://denisarena.ro/rezervari-online/
- **Phones:** 0772 237 437
- **Location:** 46.800082, 23.7195 from OpenStreetMap `node/460369991`: the village only
- **Confidence:** high
- **Notes:** Three 5 a side pitches and one 8 a side, synthetic, paid in advance online. No street published. LOCATION IS THE VILLAGE ONLY.
- **Sources:** https://denisarena.ro/contact/, https://denisarena.ro/rezervari-online/, https://denisarena.ro/termeni-si-conditii/

### Teren mini-fotbal Apahida (`apahida`)

- **Sports:** football
- **Address:** Str. Stadionului 31, Apahida
- **Booking:** phone. "By phone, at Apahida town hall" / "La telefon, la Primăria Apahida"
- **Booking page:** none found
- **Phones:** 0722 398 042
- **Location:** 46.797464, 23.754685 from OpenStreetMap `way/302138407`: a court or pitch at the address
- **Confidence:** high
- **Notes:** Synthetic pitch, 44 x 22 m, 72 lei an hour. The grass pitch Vasile Moga is at the same address. One town hall number for all of the commune's pitches.
- **Sources:** https://primaria-apahida.ro/terenuri-de-sport/

### Teren mini-fotbal Sânnicoară (`sannicoara`)

- **Sports:** football
- **Address:** Str. Școlii 61, Sânnicoară
- **Booking:** phone. "By phone, at Apahida town hall" / "La telefon, la Primăria Apahida"
- **Booking page:** none found
- **Phones:** 0722 398 042
- **Location:** 46.789814, 23.718541 from OpenStreetMap `way/168832250`: the street only
- **Confidence:** high
- **Notes:** Synthetic pitch, 44 x 22 m. A grass pitch is at Str. Nicolae Bălcescu 3. LOCATION IS THE STREET ONLY.
- **Sources:** https://primaria-apahida.ro/terenuri-de-sport/

### Teren mini-fotbal Dezmir (`dezmir`)

- **Sports:** football
- **Address:** Str. Școlii, Dezmir
- **Booking:** phone. "By phone, at Apahida town hall" / "La telefon, la Primăria Apahida"
- **Booking page:** none found
- **Phones:** 0722 398 042
- **Location:** 46.764269, 23.717188 from OpenStreetMap `way/925046149`: a court or pitch at the address
- **Confidence:** high
- **Notes:** Synthetic pitch, 44 x 22 m. Location: the football pitch on Str. Școlii.
- **Sources:** https://primaria-apahida.ro/terenuri-de-sport/

### Teren mini-fotbal Pata (`pata`)

- **Sports:** football
- **Address:** DJ 105S nr. 102, Pata
- **Booking:** phone. "By phone, at Apahida town hall" / "La telefon, la Primăria Apahida"
- **Booking page:** none found
- **Phones:** 0722 398 042
- **Location:** 46.725977, 23.752474 from OpenStreetMap `way/169047368`: a probable match, see the note
- **Confidence:** high
- **Notes:** Synthetic pitch, 44 x 22 m; a grass pitch is listed at Str. Viilor 45. Location: the only football pitch OpenStreetMap has in Pata, so it may be the grass one.
- **Sources:** https://primaria-apahida.ro/terenuri-de-sport/

### Teren de fotbal Corpadea (`corpadea`)

- **Sports:** football
- **Address:** DC42 nr. 61, Corpadea
- **Booking:** phone. "By phone, at Apahida town hall" / "La telefon, la Primăria Apahida"
- **Booking page:** none found
- **Phones:** 0722 398 042
- **Location:** 46.791952, 23.8281 from OpenStreetMap `node/460369966`: the village only
- **Confidence:** high
- **Notes:** Full-size grass pitch, 52 x 102 m. LOCATION IS THE VILLAGE ONLY.
- **Sources:** https://primaria-apahida.ro/terenuri-de-sport/

## Found but not added

- **Aceline Tennis Club.** It runs the tennis courts at Baza Sportivă Unirea, so it is the unirea venue, not a second one.
- **Offside Consulting, covered football pitch (Bd. 1 Decembrie 1918 nr. 142).** Probably closed: one old directory entry and its site no longer exists. Phones found: 0749 300 900, 0745 003 680.
- **Hattrick (Str. Avram Iancu 492-500, Florești).** Probably closed: one old directory entry and its site no longer exists. Phone found: 0751 213 127.
- **Teren Sintetic de Fotbal Florești (Str. Cetății 300).** Only a search snippet of a site that no longer exists; no phone or booking.
- **Arena Padel (Str. Oradiei 15-17).** One listing that marks its own data as unverified; its Playtomic link returns 404. Phone found: 0752 277 970.
- **Sky Padel (Str. Pădurii 70, Florești).** One listing that says it could not verify the club; its Playtomic link returns 404.
- **USAMV sports base.** No address, phone or booking page could be read; hire is by an application the university approves.
- **UTCN sports halls and synthetic pitch (Bd. Muncii 103-105).** Only the university's general number and no booking steps; the pitch's address was not found.
- **Florești sports halls (Cetatea Fetei 5, Andrei Mureșanu 1).** The town hall's page does not say which sports they take.
- **Sala de sport Apahida (Str. Libertății 114).** The town hall's page does not say which sports can be booked. 88 lei an hour, phone 0722 398 042.
- **Apahida commune's grass pitches (Vasile Moga, Sânnicoară, Pata).** Listed in the notes of the mini-football pitch in the same village instead of as separate venues.
- **Cotton.** Not searched again on 14 December. The 11 December research found nothing under that name.
