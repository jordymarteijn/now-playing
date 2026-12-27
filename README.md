# Now Playing

Je platencollectie en verlanglijst als app, zonder account en offline op je eigen apparaat.

Open https://jordymarteijn.github.io/now-playing/ en kies op iPhone of iPad **Deel > Zet op beginscherm**, of op de Mac in Safari **Archief > Voeg toe aan Dock**.

Statische site zonder bouwstap. Wijzig je een bestand, verhoog dan `V` in `sw.js`.

Synchronisatie is optioneel en gebruikt Supabase; voer daarvoor eenmalig `supabase-now-playing.sql` uit.

Gegevens komen van MusicBrainz, Cover Art Archive, Wikipedia, de openbare catalogus van Apple Music en optioneel Discogs (hoesfoto's via wsrv.nl). Barcodes worden gelezen met zxing-wasm (MIT). Lettertypen EB Garamond, Anybody en Hanken Grotesk (SIL OFL).
